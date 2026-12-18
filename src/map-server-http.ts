/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Request, Response, NextFunction } from 'express';
import express from 'express';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { StatusCodes } from 'http-status-codes';

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { ErrorCode } from '@modelcontextprotocol/sdk/types.js';

import { logger } from './utils/logger.js';
import { isEntryPoint } from './utils/entry-point.js';
import { config } from './config/env.js';
import { VERSION, NAME } from './version.js';
import { createTools } from './tools/index.js';

// Constants
const CONSTANTS = {
  HTTP: {
    MAX_REQUEST_SIZE: 1024 * 1024, // 1MB
    JSON_LIMIT: '1mb',
    KEEP_ALIVE_TIMEOUT: 5,
    KEEP_ALIVE_MAX: 100,
    PREFLIGHT_CACHE: 86400, // 24 hours
  },
  METRICS: {
    MAX_SAMPLES: 1000, // Keep last 1000 measurements
  },
  SHUTDOWN_TIMEOUT_MS: 10_000,
};

const REQUIRED_HEADER = 'magiclane-api-key';

/**
 * Augmented Express Request with MCP-specific fields attached by middleware.
 */
interface MlRequest extends Request {
  mcpRequestId?: string;
  mcpApiKey?: string;
}

// Metrics Types
interface Metrics {
  requestDuration: number[];
  toolExecutionTime: Map<string, number[]>;
}

// In-memory metrics collector (process-global, not per-request)
const metrics: Metrics = {
  requestDuration: [],
  toolExecutionTime: new Map(),
};

// Calculate percentile from array of values
function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const index = Math.ceil((sorted.length - 1) * p);
  return sorted[index] ?? 0;
}

// Record tool execution time
function recordToolExecution(toolName: string, durationMs: number): void {
  if (!metrics.toolExecutionTime.has(toolName)) {
    metrics.toolExecutionTime.set(toolName, []);
  }
  const toolMetrics = metrics.toolExecutionTime.get(toolName)!;
  toolMetrics.push(durationMs);

  // Limit array size
  if (toolMetrics.length > CONSTANTS.METRICS.MAX_SAMPLES) {
    toolMetrics.shift();
  }
}

/** Names of the tools this server offers; per-tool metrics are kept for these only. */
const KNOWN_TOOLS: ReadonlySet<unknown> = new Set(createTools().map((tool) => tool.name));

// Server Configuration
interface ServerConfig {
  port: number;
  host: string;
  /** Browser origins allowed to call the server; empty = none (only non-browser clients) */
  allowedOrigins: string[];
  rateLimitMax: number;
  rateLimitWindow: number;
  trustProxy: number | string[] | undefined;
}

/**
 * Parses `TRUST_PROXY`: which proxies in front of the server may set `X-Forwarded-For`, so
 * that the client address (and with it the rate limit) is the caller's, not the proxy's.
 *
 * - unset or empty: no proxy is trusted (the address is the socket's)
 * - a whole number: that many proxies in front of the server are trusted (e.g. `1`)
 * - otherwise: a comma-separated list of proxy addresses, subnets or Express names
 *   (`loopback`, `linklocal`, `uniquelocal`), e.g. `loopback, 10.0.0.0/8`
 *
 * `true` (trust everyone) is refused: any caller could then pick its own address and get a
 * fresh rate-limit budget on every request.
 *
 * @throws {Error} When the value is `true`
 */
export function parseTrustProxy(value: string | undefined): number | string[] | undefined {
  const text = (value ?? '').trim();
  if (text === '' || /^(false|0)$/i.test(text)) return undefined;
  if (/^true$/i.test(text)) {
    throw new Error(
      'TRUST_PROXY=true would trust any client to set its own address. ' +
        'Set the number of proxies in front of the server (e.g. 1) or their addresses instead.'
    );
  }
  if (/^\d+$/.test(text)) return Number(text);
  return text
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

/**
 * Reads a whole-number setting from the environment, within [min, max].
 *
 * @param name - Variable name (used in the error message)
 * @param raw - Its value; unset or empty means `fallback`
 * @throws {Error} When the value is not a whole number in range, so a typo fails at start-up
 *   instead of silently turning a limit off (`parseInt('15m')` is 15, `parseInt('x')` is NaN)
 */
export function readIntSetting(
  name: string,
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  const text = (raw ?? '').trim();
  if (text === '') return fallback;
  const value = Number(text);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}; got "${text}"`);
  }
  return value;
}

/** Parses `ALLOWED_ORIGINS`: a comma-separated list of browser origins, e.g. `https://a.example, https://b.example`. */
export function parseAllowedOrigins(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0 && origin !== '*');
}

// HTTP Stateless MCP server
export class MapHTTPServer {
  private app = express();
  private httpServer: ReturnType<typeof this.app.listen> | null = null;

  private config: ServerConfig;

  constructor(port: number = 3000, host: string = '127.0.0.1') {
    // Parse configuration from environment (invalid values throw: see readIntSetting)
    this.config = {
      port,
      host,
      allowedOrigins: parseAllowedOrigins(process.env.ALLOWED_ORIGINS),
      rateLimitMax: readIntSetting('RATE_LIMIT_MAX', process.env.RATE_LIMIT_MAX, 1000, 1, 1_000_000_000),
      // 15 min by default; at most 24 h
      rateLimitWindow: readIntSetting('RATE_LIMIT_WINDOW', process.env.RATE_LIMIT_WINDOW, 900_000, 1000, 86_400_000),
      trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
    };

    this.setupApp();
  }

  /**
   * Creates a fresh MCP server instance with all tools registered.
   * Called once per request in stateless mode.
   */
  private createMcpServer(): McpServer {
    const server = new McpServer(
      {
        name: NAME,
        version: VERSION,
      },
      {
        capabilities: {
          tools: {},
          logging: {},
        },
      }
    );

    for (const tool of createTools()) {
      tool.installTo(server);
    }

    return server;
  }

  /**
   * Validates and logs security-relevant configuration at startup.
   * A bind to a non-local interface is reported whatever `VERBOSE` says (logger.notice).
   */
  private validateSecurityConfig(): void {
    logger.info(`HTTP timeout: ${config.HTTP_TIMEOUT_SECONDS} seconds`);

    if (this.config.allowedOrigins.length === 0) {
      logger.info('Browser origins: none allowed (set ALLOWED_ORIGINS to allow browser clients)');
    } else {
      logger.info(`Browser origins allowed: ${this.config.allowedOrigins.join(', ')}`);
    }

    if (this.config.host !== '127.0.0.1' && this.config.host !== 'localhost' && this.config.host !== '::1') {
      logger.notice(
        `Server listening on "${this.config.host}", reachable from other machines: anyone who can reach it ` +
          'and holds the key can use the Magic Lane API on your account. Put it behind TLS.'
      );
    } else {
      logger.info(`Server binding to local interface: ${this.config.host}`);
    }

    logger.info(`Rate limit: ${this.config.rateLimitMax} requests per ${this.config.rateLimitWindow}ms`);
    logger.info(
      this.config.trustProxy === undefined
        ? 'Trusted proxies: none (client address = socket address)'
        : `Trusted proxies: ${JSON.stringify(this.config.trustProxy)}`
    );
  }

  /**
   * Extracts the API key from the request.
   *
   * Accepts the key in either of two headers, in priority order:
   *   1. `magiclane-api-key: <key>` - the canonical header.
   *   2. `Authorization: Bearer <key>` (or a raw `Authorization: <key>`) -
   *      the standard scheme many MCP clients (e.g. the MCP Inspector UI) send
   *      by default, so the key works there without custom-header configuration.
   *
   * Returns null when no usable key is present.
   */
  private extractApiKey(req: Request): string | null {
    const primary = req.header(REQUIRED_HEADER);
    if (!Array.isArray(primary) && primary && primary.trim()) {
      return primary.trim();
    }

    const authHeader = req.header('authorization');
    if (!Array.isArray(authHeader) && authHeader && authHeader.trim()) {
      const value = authHeader.trim();
      // Strip an optional "Bearer " scheme prefix (case-insensitive).
      const bearerMatch = /^Bearer\s+(.+)$/i.exec(value);
      return bearerMatch ? bearerMatch[1].trim() : value;
    }

    return null;
  }

  /**
   * Constant-time comparison of the presented API key against the configured
   * `MAGICLANE_API_KEY`. Length is compared first (unavoidably non-constant, but
   * it reveals nothing useful) and the byte comparison uses `timingSafeEqual`.
   */
  private isAuthorizedKey(presented: string): boolean {
    const expected = config.MAGICLANE_API_KEY;
    if (!expected) return false;
    const presentedBuf = Buffer.from(presented, 'utf8');
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (presentedBuf.length !== expectedBuf.length) return false;
    return timingSafeEqual(presentedBuf, expectedBuf);
  }

  /**
   * Describes a JSON-RPC request body for the log without its arguments: the method, the tool
   * name for `tools/call`, and the id, for each message of a batch. Tool arguments carry place
   * names, addresses and coordinates, which do not belong in logs.
   */
  private describeRequest(body: unknown): string {
    const messages = Array.isArray(body) ? body : [body];
    return messages
      .map((message) => {
        if (!message || typeof message !== 'object') return typeof message;
        const { method, id, params } = message as { method?: unknown; id?: unknown; params?: { name?: unknown } };
        const tool = method === 'tools/call' && typeof params?.name === 'string' ? ` ${params.name}` : '';
        return `${String(method)}${tool} (id ${JSON.stringify(id ?? null)})`;
      })
      .join(', ');
  }

  /**
   * Core MCP request handler.
   *
   * Creates a fresh {@link McpServer} and {@link StreamableHTTPServerTransport} per
   * request (stateless mode), connects them, delegates to the transport, and
   * guarantees cleanup via a `res.once('close')` listener.
   */
  private async handleMcpRequest(req: Request, res: Response): Promise<void> {
    const startTime = Date.now();
    const requestId = (req as MlRequest).mcpRequestId || randomUUID();

    // Connection optimization hints
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Keep-Alive', `timeout=${CONSTANTS.HTTP.KEEP_ALIVE_TIMEOUT}, max=${CONSTANTS.HTTP.KEEP_ALIVE_MAX}`);

    // Create fresh server and stateless transport
    const server = this.createMcpServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // Stateless mode
    });

    // Attach cleanup before handling to guarantee it runs
    const onClose = async (): Promise<void> => {
      const duration = Date.now() - startTime;
      metrics.requestDuration.push(duration);

      if (metrics.requestDuration.length > CONSTANTS.METRICS.MAX_SAMPLES) {
        metrics.requestDuration.shift();
      }

      // Record per-tool execution time for tools/call requests so /metrics can
      // report per-tool latency (supports single and batched JSON-RPC bodies).
      try {
        const bodies = Array.isArray(req.body) ? req.body : [req.body];
        for (const body of bodies) {
          // Only the server's own tool names: a name is client input, and each new one would
          // add a metrics series (and memory) for as long as the process runs.
          if (body && body.method === 'tools/call' && KNOWN_TOOLS.has(body.params?.name)) {
            recordToolExecution(body.params.name, duration);
          }
        }
      } catch {
        /* metrics are best-effort; never fail a request over them */
      }

      try {
        await transport.close();
        await server.close();
        logger.debug(`[${requestId}] Cleaned up server/transport (${duration}ms)`);
      } catch (err) {
        logger.error(`[${requestId}] Cleanup error: ${err}`);
      }
    };

    res.once('close', onClose);

    try {
      logger.debug(`[${requestId}] Created fresh MCP server instance`);

      // Connect and handle request
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);

      logger.info(`[${requestId}] Request handled successfully`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error instanceof Error ? error.stack : undefined;

      logger.error(`[${requestId}] Unhandled error in MCP request handler: ${message}${stack ? `\n${stack}` : ''}`);

      // Return generic error, never leak internal details
      if (!res.headersSent) {
        res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
          jsonrpc: '2.0',
          error: {
            code: ErrorCode.InternalError,
            message: 'An internal server error occurred.',
          },
          id: req.body?.id ?? null,
        });
      }
    }
  }

  /**
   * Configures the Express application with all middleware and route handlers.
   * Called once from the constructor.
   */
  private setupApp(): void {
    this.validateSecurityConfig();

    // Do not advertise the framework (and its version range) to every caller.
    this.app.disable('x-powered-by');

    // Behind a reverse proxy, take the client address from X-Forwarded-For, but only as set by
    // the configured proxies (TRUST_PROXY); the rate limiter keys on that address.
    if (this.config.trustProxy !== undefined) {
      this.app.set('trust proxy', this.config.trustProxy);
    }

    // CORS Preflight
    this.app.options('*', (req: Request, res: Response) => {
      // Name the caller's origin only when it is allowed; otherwise the browser blocks the call.
      const origin = req.headers.origin;
      if (origin && this.config.allowedOrigins.includes(origin)) {
        res.header('Access-Control-Allow-Origin', origin);
        res.header('Vary', 'Origin');
      }
      res.header('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.header('Access-Control-Allow-Headers', `Content-Type, Authorization, ${REQUIRED_HEADER}`);
      res.header('Access-Control-Max-Age', String(CONSTANTS.HTTP.PREFLIGHT_CACHE));
      res.sendStatus(StatusCodes.NO_CONTENT);
    });

    // Origin Validation (DNS rebinding protection)
    this.app.use((req: Request, res: Response, next: NextFunction) => {
      const origin = req.headers.origin;

      // Allow non-browser clients
      if (!origin) return next();

      // Reject browser requests from any origin not listed in ALLOWED_ORIGINS (none by default)
      if (!this.config.allowedOrigins.includes(origin)) {
        logger.warn(`Rejected request from origin "${origin}" - not in ALLOWED_ORIGINS`);
        return res.status(StatusCodes.FORBIDDEN).json({
          jsonrpc: '2.0',
          error: {
            code: ErrorCode.InvalidRequest,
            message: 'Forbidden: Origin not allowed',
          },
          id: null,
        });
      }

      return next();
    });

    // CORS
    this.app.use(
      cors({
        // Disallowed origins never get this far (rejected above).
        origin: this.config.allowedOrigins,
        methods: ['POST', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', REQUIRED_HEADER],
        maxAge: CONSTANTS.HTTP.PREFLIGHT_CACHE,
      })
    );

    // Rate Limiting
    const limiterOptions = {
      windowMs: this.config.rateLimitWindow,
      max: this.config.rateLimitMax,
      message: {
        jsonrpc: '2.0',
        error: {
          code: ErrorCode.InternalError,
          message: 'Too many requests. Please try again later.',
        },
        id: null,
      },
      standardHeaders: true,
      legacyHeaders: false,
    };
    this.app.use('/mcp', rateLimit(limiterOptions));
    // /metrics takes the same key as /mcp, so wrong keys must be limited there too, or the key
    // could be guessed without end. Only refused requests are counted (its own counter): a
    // Prometheus scrape with the right key, every few seconds, never uses up the budget.
    this.app.use('/metrics', rateLimit({ ...limiterOptions, skipSuccessfulRequests: true }));

    // Request Size Validation
    this.app.use((req: Request, res: Response, next: NextFunction) => {
      const contentLength = parseInt(req.headers['content-length'] ?? '0', 10);

      if (contentLength > CONSTANTS.HTTP.MAX_REQUEST_SIZE) {
        res.status(StatusCodes.REQUEST_TOO_LONG).json({
          jsonrpc: '2.0',
          error: {
            code: ErrorCode.InvalidRequest,
            message: `Request too large. Maximum size: ${CONSTANTS.HTTP.MAX_REQUEST_SIZE} bytes`,
          },
          id: null,
        });
        return;
      }

      next();
    });

    // Request Logging
    this.app.use((req: Request, _res: Response, next: NextFunction) => {
      const requestId = randomUUID();
      (req as MlRequest).mcpRequestId = requestId;

      logger.debug(`[${requestId}] ${req.method} ${req.path} - UA: ${req.headers['user-agent']} IP: ${req.ip}`);

      next();
    });

    // Authentication
    this.app.use((req: Request, res: Response, next: NextFunction) => {
      // The health check is unauthenticated (it reveals only the version and uptime);
      // /metrics needs the key like /mcp: Prometheus sends it as a bearer token.
      if (req.path === '/health') {
        return next();
      }

      const apiKey = this.extractApiKey(req);

      // The presented key must MATCH the configured key - a presence check alone would
      // let any caller bill the operator's MagicLane quota. timingSafeEqual avoids
      // leaking the key length/content through response-time differences.
      if (!apiKey || !this.isAuthorizedKey(apiKey)) {
        logger.warn(`[${(req as MlRequest).mcpRequestId}] Unauthorized: ${apiKey ? 'invalid' : 'missing'} API key`);
        res.status(StatusCodes.UNAUTHORIZED).json({
          jsonrpc: '2.0',
          error: {
            code: ErrorCode.InvalidRequest,
            message: `Unauthorized: provide a valid API key via the '${REQUIRED_HEADER}' header or 'Authorization: Bearer <key>'`,
          },
          id: null,
        });
        return;
      }

      (req as MlRequest).mcpApiKey = apiKey;
      next();
    });

    // Body Parsing - after authentication, so a caller without a valid key never makes the
    // server read or parse a body (up to 1 MB each). The middleware above runs before the
    // body is read, so their error responses carry `id: null`.
    this.app.use(express.json({ limit: CONSTANTS.HTTP.JSON_LIMIT }));

    // MCP Endpoint - POST only
    this.app.post('/mcp', async (req: Request, res: Response) => {
      const requestId = (req as MlRequest).mcpRequestId;
      logger.info(`[${requestId}] /mcp POST ${this.describeRequest(req.body)}`);

      if (!req.is('application/json')) {
        res.status(StatusCodes.BAD_REQUEST).json({
          jsonrpc: '2.0',
          error: {
            code: ErrorCode.InvalidRequest,
            message: 'Invalid Request: Content-Type must be application/json',
          },
          id: req.body?.id ?? null,
        });
        return;
      }

      await this.handleMcpRequest(req, res);
    });

    // Reject other methods on /mcp
    this.app.all('/mcp', (_req: Request, res: Response) => {
      res
        .status(StatusCodes.METHOD_NOT_ALLOWED)
        .set('Allow', 'POST')
        .json({
          jsonrpc: '2.0',
          error: {
            code: ErrorCode.MethodNotFound,
            message: 'Method not allowed. Use POST.',
          },
          id: null,
        });
    });

    // Health Endpoint
    this.app.get('/health', (_req: Request, res: Response) => {
      res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        pattern: 'stateless',
        uptime: process.uptime(),
        version: VERSION,
      });
    });

    // Metrics Endpoint (Prometheus text format). Durations are summaries (quantiles + count), so
    // they are typed `summary`; each family's HELP/TYPE appears once.
    this.app.get('/metrics', (_req: Request, res: Response) => {
      const summary = (name: string, help: string, series: [labels: string, values: number[]][]): string => {
        const lines = [`# HELP ${name} ${help}`, `# TYPE ${name} summary`];
        for (const [labels, values] of series) {
          const sep = labels ? ',' : '';
          for (const q of [0.5, 0.95, 0.99]) {
            lines.push(`${name}{${labels}${sep}quantile="${q}"} ${percentile(values, q)}`);
          }
          lines.push(`${name}_count${labels ? `{${labels}}` : ''} ${values.length}`);
        }
        return lines.join('\n');
      };
      const memory = process.memoryUsage();

      res.set('Content-Type', 'text/plain; version=0.0.4');
      res.send(
        [
          '# HELP nodejs_memory_usage_bytes Node.js memory usage by type',
          '# TYPE nodejs_memory_usage_bytes gauge',
          `nodejs_memory_usage_bytes{type="rss"} ${memory.rss}`,
          `nodejs_memory_usage_bytes{type="heapTotal"} ${memory.heapTotal}`,
          `nodejs_memory_usage_bytes{type="heapUsed"} ${memory.heapUsed}`,
          '# HELP nodejs_uptime_seconds Node.js process uptime in seconds',
          '# TYPE nodejs_uptime_seconds gauge',
          `nodejs_uptime_seconds ${process.uptime()}`,
          '# HELP mcp_pattern MCP server architecture pattern identifier',
          '# TYPE mcp_pattern gauge',
          'mcp_pattern{type="stateless"} 1',
          summary('mcp_request_duration_milliseconds', 'Duration of /mcp HTTP requests (last 1000)', [
            ['', metrics.requestDuration],
          ]),
          summary(
            'mcp_tool_duration_milliseconds',
            'Duration of /mcp HTTP requests that call each tool (last 1000 per tool)',
            [...metrics.toolExecutionTime].map(([tool, values]) => [`tool="${tool.replace(/["\\\n]/g, '_')}"`, values])
          ),
        ].join('\n') + '\n'
      );
    });

    // 404 fallback
    this.app.use((_req: Request, res: Response) => {
      res.status(StatusCodes.NOT_FOUND).json({
        jsonrpc: '2.0',
        error: { code: ErrorCode.MethodNotFound, message: 'Endpoint not found' },
        id: null,
      });
    });

    // Error handler - replaces Express's default HTML error page, which shows the error's
    // stack trace and the server's file paths. Answers in JSON-RPC with no internal detail.
    this.app.use(this.handleError);
  }

  /**
   * Express error handler: maps body-parser errors to their JSON-RPC equivalents and
   * everything else to a generic internal error. The real message is logged, never sent.
   * The four-argument signature is what marks it as an error handler for Express.
   */
  private handleError = (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    const type = (err as { type?: unknown } | null)?.type;
    const requestId = (req as MlRequest).mcpRequestId;
    logger.error(`[${requestId}] Request failed: ${err instanceof Error ? err.message : String(err)}`);

    if (res.headersSent) {
      res.end();
      return;
    }

    const [status, code, message] =
      type === 'entity.parse.failed'
        ? [StatusCodes.BAD_REQUEST, ErrorCode.ParseError, 'Parse error: the request body is not valid JSON']
        : type === 'entity.too.large'
          ? [
              StatusCodes.REQUEST_TOO_LONG,
              ErrorCode.InvalidRequest,
              `Request too large. Maximum size: ${CONSTANTS.HTTP.MAX_REQUEST_SIZE} bytes`,
            ]
          : [StatusCodes.INTERNAL_SERVER_ERROR, ErrorCode.InternalError, 'An internal server error occurred.'];

    res.status(status).json({ jsonrpc: '2.0', error: { code, message }, id: null });
  };

  /**
   * Starts the HTTP server and begins accepting connections.
   * Logs all registered tool names and the listen address on startup.
   */
  async start(): Promise<void> {
    for (const tool of createTools()) {
      logger.info(`Tool available: ${tool.name}`);
    }

    return new Promise<void>((resolve, reject) => {
      this.httpServer = this.app.listen(this.config.port, this.config.host, () => {
        logger.info(`${NAME} v${VERSION} started on ${this.config.host}:${this.config.port} (PID: ${process.pid})`);
        logger.info(`Endpoints: POST /mcp, GET /health, GET /metrics`);

        resolve();
      });

      this.httpServer.on('error', (error: unknown) => {
        logger.error(`HTTP server error: ${error}`);
        reject(error);
      });
    });
  }

  /**
   * Gracefully shuts down the HTTP server.
   *
   * Stops accepting new connections and waits for in-flight requests to finish,
   * up to {@link CONSTANTS.SHUTDOWN_TIMEOUT_MS}. Calls `process.exit(1)` on timeout
   * or error.
   *
   * @param {number} exitCode - Process exit code on successful shutdown. Pass a
   *   non-zero code when shutting down after a crash so supervisors restart us.
   */
  async shutdown(exitCode = 0): Promise<void> {
    logger.info('Graceful shutdown initiated');

    const timeout = setTimeout(() => {
      logger.warn('Forcing shutdown after timeout');
      process.exit(1);
    }, CONSTANTS.SHUTDOWN_TIMEOUT_MS);

    try {
      if (this.httpServer) {
        await new Promise<void>((resolve, reject) => {
          this.httpServer!.close((err) => {
            if (err) return reject(err);
            resolve();
          });
        });
      }

      clearTimeout(timeout);
      logger.info(`HTTP server closed successfully (uptime: ${process.uptime().toFixed(1)}s)`);
      process.exit(exitCode);
    } catch (error) {
      clearTimeout(timeout);
      logger.error(`Error during shutdown: ${error}`);
      process.exit(1);
    }
  }

  /**
   * Returns the underlying Express application instance.
   * Intended for testing and advanced middleware injection.
   */
  getApp(): express.Application {
    return this.app;
  }

  /**
   * Returns the underlying `http.Server` instance, or null before `start()` is called.
   * Intended for testing scenarios that need direct socket access.
   */
  getHTTPServer(): ReturnType<typeof this.app.listen> | null {
    return this.httpServer;
  }
}

// Exports for testing
export { metrics, recordToolExecution, percentile };

// Main Entry Point

/**
 * Logs startup configuration details before the server begins accepting requests.
 */
function logStartupConfig(): void {
  logger.info('Authentication: magiclane-api-key header required');
  logger.info(`HTTP timeout: ${config.HTTP_TIMEOUT_SECONDS} seconds`);
}

// Main server startup
export async function main(): Promise<void> {
  logStartupConfig();

  const port = readIntSetting('MCP_PORT', process.env.MCP_PORT || process.env.MCP_HTTP_PORT, 3000, 0, 65535);
  const host = process.env.MCP_HOST || '127.0.0.1';

  const httpServer = new MapHTTPServer(port, host);

  // Graceful shutdown handlers
  process.on('SIGINT', async () => {
    logger.info('Received SIGINT signal');
    await httpServer.shutdown();
  });

  process.on('SIGTERM', async () => {
    logger.info('Received SIGTERM signal');
    await httpServer.shutdown();
  });

  // Crash paths exit non-zero so supervisors (systemd, Docker, MCP hosts) restart us.
  process.on('uncaughtException', (error) => {
    logger.error(`Uncaught exception: ${error}`);
    void httpServer.shutdown(1);
  });

  process.on('unhandledRejection', (reason, promise) => {
    logger.error(`Unhandled rejection at ${promise}, reason: ${reason}`);
    void httpServer.shutdown(1);
  });

  await httpServer.start();
}

// Start only when this file is run, not when the package is imported.
if (isEntryPoint(import.meta.url)) {
  main().catch((error) => {
    logger.error(`Fatal error in main(): ${error}`);
    process.exit(1);
  });
}
