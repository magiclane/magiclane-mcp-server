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
import { config } from './config/env.js';
import { VERSION, NAME } from './version.js';
import { IsochroneTool } from './tools/isochrone-tool.js';
import { LocationSearchTool } from './tools/location-search-tool.js';
import { MapRenderTool } from './tools/map-render-tool.js';
import { ReverseGeocodeTool } from './tools/reverse-geocode-tool.js';
import { RoundTripTool } from './tools/round-trip-tool.js';
import { RoutePlannerTool } from './tools/route-planner-tool.js';
import { GeofenceTool } from './tools/geofence-tool.js';
import { InteractiveMapTool } from './tools/interactive-map-tool.js';
import type { BaseTool } from './tools/base-tool.js';
import type { ZodTypeAny } from 'zod';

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

// Server Configuration
interface ServerConfig {
  port: number;
  host: string;
  corsOrigin: string;
  rateLimitMax: number;
  rateLimitWindow: number;
}

// HTTP Stateless MCP server
export class MapHTTPServer {
  private app = express();
  private httpServer: ReturnType<typeof this.app.listen> | null = null;

  private config: ServerConfig;

  /**
   * Builds a fresh set of tool instances. Tools may hold per-call state (e.g. the
   * interactive-map tool stores its generated UI resource on the instance), so each
   * per-request MCP server must get its own instances to stay correct under
   * concurrent requests in stateless HTTP mode.
   */
  private createTools(): BaseTool<ZodTypeAny>[] {
    return [
      new MapRenderTool(),
      new RoutePlannerTool(),
      new RoundTripTool(),
      new IsochroneTool(),
      new LocationSearchTool(),
      new ReverseGeocodeTool(),
      new GeofenceTool(),
      new InteractiveMapTool(),
    ];
  }

  constructor(port: number = 3000, host: string = '127.0.0.1') {
    // Parse configuration from environment
    const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((o) => o.trim())
      .filter((o) => o.length > 0);

    this.config = {
      port,
      host,
      corsOrigin: allowedOrigins.length > 0 ? allowedOrigins[0] : '*',
      rateLimitMax: parseInt(process.env.RATE_LIMIT_MAX || '1000', 10),
      rateLimitWindow: parseInt(process.env.RATE_LIMIT_WINDOW || '900000', 10), // 15 min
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

    for (const tool of this.createTools()) {
      tool.installTo(server);
    }

    return server;
  }

  /**
   * Validates and logs security-relevant configuration at startup.
   * Warns when CORS is set to wildcard or the server is bound to a non-local interface.
   */
  private validateSecurityConfig(): void {
    logger.info(`HTTP timeout: ${config.HTTP_TIMEOUT_SECONDS} seconds`);

    if (this.config.corsOrigin === '*') {
      logger.warn('CORS origin is set to wildcard (*). Restrict this in production.');
    } else {
      logger.info(`CORS origin: ${this.config.corsOrigin}`);
    }

    if (this.config.host !== '127.0.0.1' && this.config.host !== 'localhost') {
      logger.warn(`Server binding to "${this.config.host}" - ensure this is intentional.`);
    } else {
      logger.info(`Server binding to local interface: ${this.config.host}`);
    }

    logger.info(`Rate limit: ${this.config.rateLimitMax} requests per ${this.config.rateLimitWindow}ms`);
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
   * Returns a deep copy of the request body with sensitive fields replaced
   * by `***MASKED***` so they are safe to write to logs.
   */
  private maskSensitiveParams(body: unknown): unknown {
    if (!body || typeof body !== 'object') return body;
    const copy = JSON.parse(JSON.stringify(body));
    if (copy.params && typeof copy.params === 'object') {
      if (copy.params.apiKey) copy.params.apiKey = '***MASKED***';
      if (copy.params.token) copy.params.token = '***MASKED***';
    }
    return copy;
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
          if (body && body.method === 'tools/call' && typeof body.params?.name === 'string') {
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

    // CORS Preflight
    this.app.options('*', (_req: Request, res: Response) => {
      res.header('Access-Control-Allow-Origin', this.config.corsOrigin);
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

      // Reject browser requests when CORS is wildcard
      if (this.config.corsOrigin === '*') {
        logger.warn(`Rejected request from origin "${origin}" - wildcard CORS in use`);
        return res.status(StatusCodes.FORBIDDEN).json({
          jsonrpc: '2.0',
          error: {
            code: ErrorCode.InvalidRequest,
            message: 'Forbidden: Origin not allowed',
          },
          id: req.body?.id ?? null,
        });
      }

      // Reject if origin doesn't match configured origin
      if (origin !== this.config.corsOrigin) {
        logger.warn(`Rejected request from origin "${origin}" - expected ${this.config.corsOrigin}`);
        return res.status(StatusCodes.FORBIDDEN).json({
          jsonrpc: '2.0',
          error: {
            code: ErrorCode.InvalidRequest,
            message: 'Forbidden: Origin not allowed',
          },
          id: req.body?.id ?? null,
        });
      }

      return next();
    });

    // CORS
    this.app.use(
      cors({
        origin: this.config.corsOrigin,
        methods: ['POST', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', REQUIRED_HEADER],
        maxAge: CONSTANTS.HTTP.PREFLIGHT_CACHE,
      })
    );

    // Rate Limiting
    const limiter = rateLimit({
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
    });
    this.app.use('/mcp', limiter);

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

    // Body Parsing
    this.app.use(express.json({ limit: CONSTANTS.HTTP.JSON_LIMIT }));

    // Request Logging
    this.app.use((req: Request, _res: Response, next: NextFunction) => {
      const requestId = randomUUID();
      (req as MlRequest).mcpRequestId = requestId;

      logger.debug(`[${requestId}] ${req.method} ${req.path} - UA: ${req.headers['user-agent']} IP: ${req.ip}`);

      next();
    });

    // Authentication
    this.app.use((req: Request, res: Response, next: NextFunction) => {
      // Health and metrics endpoints are unauthenticated
      if (req.path === '/health' || req.path === '/metrics') {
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
          id: req.body?.id ?? null,
        });
        return;
      }

      (req as MlRequest).mcpApiKey = apiKey;
      next();
    });

    // MCP Endpoint - POST only
    this.app.post('/mcp', async (req: Request, res: Response) => {
      const requestId = (req as MlRequest).mcpRequestId;
      const bodyMasked = this.maskSensitiveParams(req.body);
      logger.info(`[${requestId}] /mcp POST ${JSON.stringify(bodyMasked)}`);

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

    // Metrics Endpoint (Prometheus format)
    this.app.get('/metrics', (_req: Request, res: Response) => {
      const reqP50 = percentile(metrics.requestDuration, 0.5);
      const reqP95 = percentile(metrics.requestDuration, 0.95);
      const reqP99 = percentile(metrics.requestDuration, 0.99);

      let toolMetricsText = '';
      for (const [toolName, durations] of metrics.toolExecutionTime) {
        const p50 = percentile(durations, 0.5);
        const p95 = percentile(durations, 0.95);
        const p99 = percentile(durations, 0.99);

        toolMetricsText += `
# HELP mcp_tool_duration_milliseconds Tool execution duration histogram
# TYPE mcp_tool_duration_milliseconds histogram
mcp_tool_duration_milliseconds{tool="${toolName}",quantile="0.5"} ${p50}
mcp_tool_duration_milliseconds{tool="${toolName}",quantile="0.95"} ${p95}
mcp_tool_duration_milliseconds{tool="${toolName}",quantile="0.99"} ${p99}
mcp_tool_duration_milliseconds_count{tool="${toolName}"} ${durations.length}
`;
      }

      res.set('Content-Type', 'text/plain');
      res.send(`# HELP nodejs_memory_usage_bytes Node.js memory usage by type
# TYPE nodejs_memory_usage_bytes gauge
nodejs_memory_usage_bytes{type="rss"} ${process.memoryUsage().rss}
nodejs_memory_usage_bytes{type="heapTotal"} ${process.memoryUsage().heapTotal}
nodejs_memory_usage_bytes{type="heapUsed"} ${process.memoryUsage().heapUsed}

# HELP nodejs_uptime_seconds Node.js process uptime in seconds
# TYPE nodejs_uptime_seconds counter
nodejs_uptime_seconds ${process.uptime()}

# HELP mcp_pattern MCP server architecture pattern identifier
# TYPE mcp_pattern gauge
mcp_pattern{type="stateless"} 1

# HELP mcp_request_duration_milliseconds HTTP request duration histogram
# TYPE mcp_request_duration_milliseconds histogram
mcp_request_duration_milliseconds{quantile="0.5"} ${reqP50}
mcp_request_duration_milliseconds{quantile="0.95"} ${reqP95}
mcp_request_duration_milliseconds{quantile="0.99"} ${reqP99}
mcp_request_duration_milliseconds_count ${metrics.requestDuration.length}
${toolMetricsText}`);
    });

    // 404 fallback
    this.app.use((_req: Request, res: Response) => {
      res.status(StatusCodes.NOT_FOUND).json({
        jsonrpc: '2.0',
        error: { code: ErrorCode.MethodNotFound, message: 'Endpoint not found' },
        id: null,
      });
    });
  }

  /**
   * Starts the HTTP server and begins accepting connections.
   * Logs all registered tool names and the listen address on startup.
   */
  async start(): Promise<void> {
    for (const tool of this.createTools()) {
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

  const port = parseInt(process.env.MCP_PORT || process.env.MCP_HTTP_PORT || '3000', 10);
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

// Only auto-start if not in test environment
if (!process.env['NODE_ENV'] || process.env['NODE_ENV'] !== 'test') {
  main().catch((error) => {
    logger.error(`Fatal error in main(): ${error}`);
    process.exit(1);
  });
}
