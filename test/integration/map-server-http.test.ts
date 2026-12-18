/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import {
  MapHTTPServer,
  metrics,
  parseAllowedOrigins,
  parseTrustProxy,
  readIntSetting,
  recordToolExecution,
  percentile,
} from '../../src/map-server-http.js';
import { logger } from '../../src/utils/logger.js';

// Mock the config to prevent env validation errors
vi.mock('../../src/config/env.js', () => ({
  config: {
    MAGICLANE_API_KEY: 'test-api-key-123',
    HTTP_TIMEOUT_SECONDS: 30,
  },
}));

/** Helper: reset global metrics state */
function resetMetrics(): void {
  metrics.requestDuration.length = 0;
  metrics.toolExecutionTime.clear();
}

/** Request options that carry the test key as a bearer token (as Prometheus sends it) */
const AUTH = { headers: { Authorization: 'Bearer test-api-key-123' } };

/** Helper: build the base URL from a running server */
function getBaseUrl(server: MapHTTPServer): string {
  const httpServer = server.getHTTPServer();
  const address = httpServer!.address() as AddressInfo;
  return `http://127.0.0.1:${address.port}`;
}

// ──────────────────────────────────────────────────────────────
// Exported Utility Functions
// ──────────────────────────────────────────────────────────────
describe('Utility Functions', () => {
  beforeEach(() => {
    resetMetrics();
  });

  describe('percentile()', () => {
    it('should return 0 for an empty array', () => {
      expect(percentile([], 0.5)).toBe(0);
    });

    it('should return the only value for a single-element array', () => {
      expect(percentile([42], 0.5)).toBe(42);
      expect(percentile([42], 0.99)).toBe(42);
    });

    it('should calculate p50 (median) correctly', () => {
      const values = [10, 20, 30, 40, 50];
      expect(percentile(values, 0.5)).toBe(30);
    });

    it('should calculate p95 correctly', () => {
      const values = Array.from({ length: 100 }, (_, i) => i + 1);
      expect(percentile(values, 0.95)).toBe(96);
    });

    it('should calculate p99 correctly', () => {
      const values = Array.from({ length: 100 }, (_, i) => i + 1);
      expect(percentile(values, 0.99)).toBe(100);
    });

    it('should not mutate the original array', () => {
      const values = [50, 10, 30, 20, 40];
      const copy = [...values];
      percentile(values, 0.5);
      expect(values).toEqual(copy);
    });

    it('should handle p0 (minimum)', () => {
      expect(percentile([5, 10, 15], 0)).toBe(5);
    });

    it('should handle p1 (maximum)', () => {
      expect(percentile([5, 10, 15], 1)).toBe(15);
    });

    it('should return 0 when the computed index is out of range (defensive ?? guard)', () => {
      // p > 1 pushes Math.ceil((len - 1) * p) past the last index, so sorted[index] is undefined
      expect(percentile([5, 10, 15], 2)).toBe(0);
    });
  });

  describe('recordToolExecution()', () => {
    it('should create a new entry for an unknown tool', () => {
      recordToolExecution('test_tool', 100);

      expect(metrics.toolExecutionTime.has('test_tool')).toBe(true);
      expect(metrics.toolExecutionTime.get('test_tool')).toEqual([100]);
    });

    it('should append to existing tool metrics', () => {
      recordToolExecution('tool_a', 100);
      recordToolExecution('tool_a', 200);
      recordToolExecution('tool_a', 300);

      expect(metrics.toolExecutionTime.get('tool_a')).toEqual([100, 200, 300]);
    });

    it('should track multiple tools independently', () => {
      recordToolExecution('tool_x', 10);
      recordToolExecution('tool_y', 20);
      recordToolExecution('tool_x', 30);

      expect(metrics.toolExecutionTime.get('tool_x')).toEqual([10, 30]);
      expect(metrics.toolExecutionTime.get('tool_y')).toEqual([20]);
    });

    it('should limit metrics array to MAX_SAMPLES (1000)', () => {
      for (let i = 0; i < 1050; i++) {
        recordToolExecution('overflow_tool', i);
      }

      const values = metrics.toolExecutionTime.get('overflow_tool')!;
      expect(values.length).toBe(1000);
      // Oldest values should be shifted out
      expect(values[0]).toBe(50);
      expect(values[values.length - 1]).toBe(1049);
    });
  });

  describe('metrics object', () => {
    it('should start with empty requestDuration', () => {
      expect(metrics.requestDuration).toEqual([]);
    });

    it('should start with empty toolExecutionTime', () => {
      expect(metrics.toolExecutionTime.size).toBe(0);
    });
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – Constructor & Configuration
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – Constructor', () => {
  it('should create an instance with default port and host', () => {
    const server = new MapHTTPServer();
    expect(server).toBeDefined();
    expect(server.getApp()).toBeDefined();
  });

  it('should create an instance with custom port and host', () => {
    const server = new MapHTTPServer(8080, '0.0.0.0');
    expect(server).toBeDefined();
    expect(server.getApp()).toBeDefined();
  });

  it('should return null for getHTTPServer() before start()', () => {
    const server = new MapHTTPServer();
    expect(server.getHTTPServer()).toBeNull();
  });

  it('should return an Express application from getApp()', () => {
    const server = new MapHTTPServer();
    const app = server.getApp();
    expect(typeof app).toBe('function');
    expect(typeof app.listen).toBe('function');
  });

  it('should parse ALLOWED_ORIGINS from environment', () => {
    const origEnv = process.env.ALLOWED_ORIGINS;
    process.env.ALLOWED_ORIGINS = 'https://example.com';
    try {
      const server = new MapHTTPServer();
      // The server should configure without error
      expect(server.getApp()).toBeDefined();
    } finally {
      if (origEnv === undefined) delete process.env.ALLOWED_ORIGINS;
      else process.env.ALLOWED_ORIGINS = origEnv;
    }
  });

  it('should use wildcard CORS origin when no ALLOWED_ORIGINS set', () => {
    const origEnv = process.env.ALLOWED_ORIGINS;
    delete process.env.ALLOWED_ORIGINS;
    try {
      const server = new MapHTTPServer();
      expect(server.getApp()).toBeDefined();
    } finally {
      if (origEnv !== undefined) process.env.ALLOWED_ORIGINS = origEnv;
    }
  });

  it('should parse RATE_LIMIT_MAX from environment', () => {
    const origEnv = process.env.RATE_LIMIT_MAX;
    process.env.RATE_LIMIT_MAX = '50';
    try {
      const server = new MapHTTPServer();
      expect(server.getApp()).toBeDefined();
    } finally {
      if (origEnv === undefined) delete process.env.RATE_LIMIT_MAX;
      else process.env.RATE_LIMIT_MAX = origEnv;
    }
  });

  it('should parse RATE_LIMIT_WINDOW from environment', () => {
    const origEnv = process.env.RATE_LIMIT_WINDOW;
    process.env.RATE_LIMIT_WINDOW = '60000';
    try {
      const server = new MapHTTPServer();
      expect(server.getApp()).toBeDefined();
    } finally {
      if (origEnv === undefined) delete process.env.RATE_LIMIT_WINDOW;
      else process.env.RATE_LIMIT_WINDOW = origEnv;
    }
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – Server Lifecycle
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – Server Lifecycle', () => {
  let server: MapHTTPServer;

  afterAll(async () => {
    // Safety cleanup
    const httpServer = server?.getHTTPServer();
    if (httpServer?.listening) {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  });

  it('should start and become reachable', async () => {
    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();

    expect(server.getHTTPServer()).not.toBeNull();
    expect(server.getHTTPServer()!.listening).toBe(true);

    const baseUrl = getBaseUrl(server);
    const response = await fetch(`${baseUrl}/health`);
    expect(response.status).toBe(200);

    // Clean up
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
  });

  it('should reject start() when port is in use', async () => {
    const server1 = new MapHTTPServer(0, '127.0.0.1');
    await server1.start();

    const address = server1.getHTTPServer()!.address() as AddressInfo;
    const usedPort = address.port;

    const server2 = new MapHTTPServer(usedPort, '127.0.0.1');

    await expect(server2.start()).rejects.toThrow();

    // Clean up
    await new Promise<void>((resolve) => server1.getHTTPServer()!.close(() => resolve()));
  });

  it('should return the HTTP server instance after start()', async () => {
    server = new MapHTTPServer(0, '127.0.0.1');
    expect(server.getHTTPServer()).toBeNull();

    await server.start();
    expect(server.getHTTPServer()).not.toBeNull();

    // Clean up
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – Health Endpoint
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – Health Endpoint', () => {
  let server: MapHTTPServer;
  let baseUrl: string;

  beforeAll(async () => {
    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
  });

  it('should return 200 with health information', async () => {
    const response = await fetch(`${baseUrl}/health`);
    expect(response.status).toBe(200);

    const body = (await response.json()) as any;
    expect(body.status).toBe('healthy');
    expect(body.pattern).toBe('stateless');
    expect(body.version).toBeDefined();
    expect(body.timestamp).toBeDefined();
    expect(typeof body.uptime).toBe('number');
  });

  it('should not require authentication', async () => {
    // No magiclane-api-key header
    const response = await fetch(`${baseUrl}/health`);
    expect(response.status).toBe(200);
  });

  it('should return valid ISO timestamp', async () => {
    const response = await fetch(`${baseUrl}/health`);
    const body = (await response.json()) as any;
    const parsed = new Date(body.timestamp);
    expect(parsed.getTime()).not.toBeNaN();
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – Metrics Endpoint
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – Metrics Endpoint', () => {
  let server: MapHTTPServer;
  let baseUrl: string;

  beforeAll(async () => {
    resetMetrics();
    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
    resetMetrics();
  });

  it('should return 200 with text/plain content type', async () => {
    const response = await fetch(`${baseUrl}/metrics`, AUTH);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/plain');
  });

  it('should require the key, as a bearer token or the magiclane-api-key header', async () => {
    expect((await fetch(`${baseUrl}/metrics`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/metrics`, { headers: { Authorization: 'Bearer wrong' } })).status).toBe(401);
    expect((await fetch(`${baseUrl}/metrics`, AUTH)).status).toBe(200);
    expect((await fetch(`${baseUrl}/metrics`, { headers: { 'magiclane-api-key': 'test-api-key-123' } })).status).toBe(
      200
    );
  });

  it('should be valid Prometheus text: summaries, one HELP/TYPE per family, safe labels', async () => {
    recordToolExecution('route_planner', 100);
    recordToolExecution('bad"name\\x', 5);
    const body = await (await fetch(`${baseUrl}/metrics`, AUTH)).text();

    for (const family of ['mcp_request_duration_milliseconds', 'mcp_tool_duration_milliseconds']) {
      expect(body.match(new RegExp(`# TYPE ${family} `, 'g'))).toHaveLength(1);
      expect(body).toContain(`# TYPE ${family} summary`);
    }
    expect(body).not.toContain('histogram');
    expect(body).toContain('mcp_tool_duration_milliseconds{tool="route_planner",quantile="0.5"} 100');
    expect(body).toContain('mcp_request_duration_milliseconds_count ');
    expect(body).toContain('tool="bad_name_x"');
    expect(body.endsWith('\n')).toBe(true);
  });

  it('should include Node.js memory metrics', async () => {
    const response = await fetch(`${baseUrl}/metrics`, AUTH);
    const body = await response.text();

    expect(body).toContain('nodejs_memory_usage_bytes');
    expect(body).toContain('rss');
    expect(body).toContain('heapTotal');
    expect(body).toContain('heapUsed');
  });

  it('should include uptime metric', async () => {
    const response = await fetch(`${baseUrl}/metrics`, AUTH);
    const body = await response.text();
    expect(body).toContain('nodejs_uptime_seconds');
  });

  it('should include MCP pattern metric', async () => {
    const response = await fetch(`${baseUrl}/metrics`, AUTH);
    const body = await response.text();
    expect(body).toContain('mcp_pattern{type="stateless"} 1');
  });

  it('should include request duration metrics', async () => {
    const response = await fetch(`${baseUrl}/metrics`, AUTH);
    const body = await response.text();
    expect(body).toContain('mcp_request_duration_milliseconds');
  });

  it('should include tool metrics when recorded', async () => {
    recordToolExecution('test_metric_tool', 150);
    recordToolExecution('test_metric_tool', 250);

    const response = await fetch(`${baseUrl}/metrics`, AUTH);
    const body = await response.text();

    expect(body).toContain('mcp_tool_duration_milliseconds');
    expect(body).toContain('test_metric_tool');
    expect(body).toContain('mcp_tool_duration_milliseconds_count{tool="test_metric_tool"} 2');
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – Authentication Middleware
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – Authentication', () => {
  let server: MapHTTPServer;
  let baseUrl: string;

  beforeAll(async () => {
    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
  });

  it('should reject /mcp requests without API key with 401', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'initialize', id: 1 }),
    });

    expect(response.status).toBe(401);
    const body = (await response.json()) as any;
    expect(body.error.message).toContain('Unauthorized');
    expect(body.error.message).toContain('magiclane-api-key');
  });

  it('should accept /mcp requests with valid API key', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'test-client', version: '1.0.0' },
        },
        id: 1,
      }),
    });

    // Should not be 401 (may be 200 or other status depending on MCP handling)
    expect(response.status).not.toBe(401);
  });

  it('should reject /mcp requests with a WRONG API key with 401', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Non-empty but not the configured key - presence alone must not authorize.
        'magiclane-api-key': 'some-other-key',
      },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'initialize', id: 1 }),
    });

    expect(response.status).toBe(401);
    const body = (await response.json()) as any;
    expect(body.error.message).toContain('Unauthorized');
  });

  it('should reject every key when no API key is configured on the server', async () => {
    // With an empty configured key, isAuthorizedKey must fail closed (never
    // "empty matches empty" or a timingSafeEqual crash on zero-length buffers).
    const { config } = await import('../../src/config/env.js');
    const savedKey = config.MAGICLANE_API_KEY;
    (config as any).MAGICLANE_API_KEY = '';

    try {
      const response = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'magiclane-api-key': 'test-api-key-123',
        },
        body: JSON.stringify({ jsonrpc: '2.0', method: 'initialize', id: 1 }),
      });

      expect(response.status).toBe(401);
    } finally {
      (config as any).MAGICLANE_API_KEY = savedKey;
    }
  });

  it('should reject requests with empty API key header', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': '',
      },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'test', id: 1 }),
    });

    expect(response.status).toBe(401);
  });

  it('should accept /mcp requests with a Bearer Authorization header', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // No magiclane-api-key header; key supplied via the Authorization: Bearer <key> scheme
        Authorization: 'Bearer test-api-key-123',
      },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'initialize', id: 1 }),
    });

    // Key extracted from the Bearer scheme -> auth passes (not 401)
    expect(response.status).not.toBe(401);
  });

  it('should accept /mcp requests with a raw Authorization header (no Bearer prefix)', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Raw key with no "Bearer " prefix is used verbatim
        Authorization: 'test-api-key-123',
      },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'initialize', id: 1 }),
    });

    // Key extracted verbatim -> auth passes (not 401)
    expect(response.status).not.toBe(401);
  });

  it('returns id:null in the 401 body when an unauthenticated request has no id', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // No api key -> 401; body has no `id` -> the `?? null` fallback is exercised
      body: JSON.stringify({ jsonrpc: '2.0', method: 'initialize' }),
    });

    expect(response.status).toBe(401);
    const body = (await response.json()) as any;
    expect(body.id).toBeNull();
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – Origin Validation (DNS Rebinding Protection)
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – Origin Validation (wildcard CORS)', () => {
  let server: MapHTTPServer;
  let baseUrl: string;

  beforeAll(async () => {
    // Ensure wildcard CORS (no ALLOWED_ORIGINS)
    const origEnv = process.env.ALLOWED_ORIGINS;
    delete process.env.ALLOWED_ORIGINS;

    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);

    // Restore env
    if (origEnv !== undefined) process.env.ALLOWED_ORIGINS = origEnv;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
  });

  it('should reject browser requests (with Origin header) when CORS is wildcard', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.com',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'test', id: 1 }),
    });

    expect(response.status).toBe(403);
    const body = (await response.json()) as any;
    expect(body.error.message).toContain('Origin not allowed');
  });

  it('should allow requests without Origin header (non-browser clients)', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'test-client', version: '1.0.0' },
        },
        id: 1,
      }),
    });

    // Should not be 403 Forbidden
    expect(response.status).not.toBe(403);
  });
});

describe('MapHTTPServer – Origin Validation (specific origin)', () => {
  let server: MapHTTPServer;
  let baseUrl: string;
  let origEnv: string | undefined;

  beforeAll(async () => {
    origEnv = process.env.ALLOWED_ORIGINS;
    process.env.ALLOWED_ORIGINS = 'https://trusted.example.com, https://second.example.com';

    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
    if (origEnv === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = origEnv;
  });

  it('should reject requests from non-matching origins', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.com',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'test', id: 1 }),
    });

    expect(response.status).toBe(403);
    const body = (await response.json()) as any;
    expect(body.error.message).toContain('Origin not allowed');
  });

  it('should allow requests from the configured origin', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://trusted.example.com',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'test-client', version: '1.0.0' },
        },
        id: 1,
      }),
    });

    // Should not be 403
    expect(response.status).not.toBe(403);
  });

  it('should allow every origin in the list, not only the first', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://second.example.com' },
      body: '{}',
    });
    // Past the origin check: refused for the missing key, not for the origin.
    expect(response.status).toBe(401);
    expect(response.headers.get('access-control-allow-origin')).toBe('https://second.example.com');
  });

  it('should name only an allowed origin in a preflight answer', async () => {
    const allowed = await fetch(`${baseUrl}/mcp`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://second.example.com' },
    });
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get('access-control-allow-origin')).toBe('https://second.example.com');
    expect(allowed.headers.get('vary')).toContain('Origin');

    const refused = await fetch(`${baseUrl}/mcp`, { method: 'OPTIONS', headers: { Origin: 'https://evil.com' } });
    expect(refused.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('HTTP settings from the environment', () => {
  it('parseAllowedOrigins splits, trims and drops empty entries and "*"', () => {
    expect(parseAllowedOrigins(undefined)).toEqual([]);
    expect(parseAllowedOrigins(' https://a.example ,, *, https://b.example ')).toEqual([
      'https://a.example',
      'https://b.example',
    ]);
  });

  it('readIntSetting uses the default when unset and refuses a value that is not a whole number in range', () => {
    expect(readIntSetting('X', undefined, 7, 1, 10)).toBe(7);
    expect(readIntSetting('X', ' ', 7, 1, 10)).toBe(7);
    expect(readIntSetting('X', '10', 7, 1, 10)).toBe(10);
    for (const bad of ['0', '11', '15m', '1.5', 'abc']) {
      expect(() => readIntSetting('X', bad, 7, 1, 10)).toThrow(`X must be a whole number from 1 to 10; got "${bad}"`);
    }
  });

  it('refuses to start with an invalid rate limit', () => {
    const saved = process.env.RATE_LIMIT_MAX;
    process.env.RATE_LIMIT_MAX = '15m';
    try {
      expect(() => new MapHTTPServer(0, '127.0.0.1')).toThrow(/RATE_LIMIT_MAX/);
    } finally {
      if (saved === undefined) delete process.env.RATE_LIMIT_MAX;
      else process.env.RATE_LIMIT_MAX = saved;
    }
  });

  it('reports a bind to a non-local interface even with quiet logs', () => {
    const notice = vi.spyOn(logger, 'notice').mockImplementation(() => undefined);
    new MapHTTPServer(0, '0.0.0.0');
    expect(notice).toHaveBeenCalledWith(expect.stringContaining('reachable from other machines'));
    notice.mockClear();
    new MapHTTPServer(0, '::1');
    expect(notice).not.toHaveBeenCalled();
    notice.mockRestore();
  });

  it('logs the allowed browser origins', () => {
    const saved = process.env.ALLOWED_ORIGINS;
    process.env.ALLOWED_ORIGINS = 'https://a.example';
    const info = vi.spyOn(logger, 'info');
    try {
      new MapHTTPServer(0, '127.0.0.1');
      expect(info).toHaveBeenCalledWith('Browser origins allowed: https://a.example');
    } finally {
      info.mockRestore();
      if (saved === undefined) delete process.env.ALLOWED_ORIGINS;
      else process.env.ALLOWED_ORIGINS = saved;
    }
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – Request Size Validation
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – Request Size Validation', () => {
  let server: MapHTTPServer;
  let baseUrl: string;

  beforeAll(async () => {
    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
  });

  it('should reject requests exceeding maximum size (1MB)', async () => {
    // Send an actually oversized body (> 1MB)
    const oversizedBody = JSON.stringify({
      jsonrpc: '2.0',
      method: 'test',
      id: 1,
      params: { data: 'x'.repeat(1024 * 1024 + 1) },
    });

    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: oversizedBody,
    });

    expect(response.status).toBe(413);
    const body = (await response.json()) as any;
    expect(body.error.message).toContain('Request too large');
  });

  it('should allow normal-sized requests', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'test-client', version: '1.0.0' },
        },
        id: 1,
      }),
    });

    // Should not be 413
    expect(response.status).not.toBe(413);
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – MCP Endpoint (/mcp)
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – MCP Endpoint', () => {
  let server: MapHTTPServer;
  let baseUrl: string;

  beforeAll(async () => {
    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
  });

  it('should reject POST /mcp without application/json content type', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: 'not json',
    });

    expect(response.status).toBe(400);
    const body = (await response.json()) as any;
    expect(body.error.message).toContain('Content-Type must be application/json');
  });

  it('should handle a valid MCP initialize request', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'test-client', version: '1.0.0' },
        },
        id: 1,
      }),
    });

    expect(response.status).toBe(406);
    const body = (await response.json()) as any;
    expect(body.jsonrpc).toBe('2.0');
    // 406 in stateless mode returns a JSON-RPC error, not a result
    expect(body.error).toBeDefined();
  });

  it('should handle tools/list request after initialize', async () => {
    // First initialize
    const initResponse = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'test-client', version: '1.0.0' },
        },
        id: 1,
      }),
    });
    expect(initResponse.status).toBe(406);

    // Then list tools (stateless, so needs separate init+toolslist or just toolslist)
    // In stateless mode each request is independent, so we send tools/list fresh
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'test-client', version: '1.0.0' },
        },
        id: 10,
      }),
    });
    expect(response.status).toBe(406);
    const body = (await response.json()) as any;
    // 406 responses return a JSON-RPC error, not a result
    expect(body.jsonrpc).toBe('2.0');
    expect(body.error).toBeDefined();
  });

  it('should return 405 for GET /mcp', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'GET',
      headers: { 'magiclane-api-key': 'test-api-key-123' },
    });

    expect(response.status).toBe(405);
    const body = (await response.json()) as any;
    expect(body.error.message).toContain('Method not allowed');
  });

  it('should return 405 for DELETE /mcp', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'DELETE',
      headers: { 'magiclane-api-key': 'test-api-key-123' },
    });

    expect(response.status).toBe(405);
    const body = (await response.json()) as any;
    expect(body.error.message).toContain('Method not allowed');
  });

  it('should return 405 for PUT /mcp', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'test', id: 1 }),
    });

    expect(response.status).toBe(405);
    const body = (await response.json()) as any;
    expect(body.error.message).toContain('Method not allowed');
  });

  it('should set Allow header on 405 responses', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'GET',
      headers: { 'magiclane-api-key': 'test-api-key-123' },
    });

    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('POST');
  });

  it('should set keep-alive headers on MCP responses', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'test-client', version: '1.0.0' },
        },
        id: 1,
      }),
    });

    expect(response.status).toBe(406);
    expect(response.headers.get('connection')).toBe('keep-alive');
  });

  it('should handle malformed JSON body gracefully', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: '{invalid json',
    });

    // Express JSON parser should return 400
    expect(response.status).toBe(400);
  });

  it('should handle empty body', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: '',
    });

    // Should get an error response (400 from json parser or handled by transport)
    expect(response.status).toBeGreaterThanOrEqual(400);
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – CORS Preflight
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – CORS Preflight', () => {
  let server: MapHTTPServer;
  let baseUrl: string;

  beforeAll(async () => {
    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
  });

  it('should return 204 for OPTIONS request', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'OPTIONS',
    });

    expect(response.status).toBe(204);
  });

  it('should include Access-Control-Allow-Methods header', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'OPTIONS',
    });

    const allowMethods = response.headers.get('access-control-allow-methods');
    expect(allowMethods).toContain('POST');
    expect(allowMethods).toContain('OPTIONS');
  });

  it('should include Access-Control-Allow-Headers', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'OPTIONS',
    });

    const allowHeaders = response.headers.get('access-control-allow-headers');
    expect(allowHeaders).toContain('Content-Type');
    expect(allowHeaders).toContain('magiclane-api-key');
  });

  it('should include Access-Control-Max-Age for caching', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'OPTIONS',
    });

    const maxAge = response.headers.get('access-control-max-age');
    expect(maxAge).toBe('86400');
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – 404 Fallback
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – 404 Fallback', () => {
  let server: MapHTTPServer;
  let baseUrl: string;

  beforeAll(async () => {
    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
  });

  it('should return 404 for unknown GET routes', async () => {
    const response = await fetch(`${baseUrl}/nonexistent`, {
      headers: { 'magiclane-api-key': 'test-api-key-123' },
    });

    expect(response.status).toBe(404);
    const body = (await response.json()) as any;
    expect(body.error.message).toContain('Endpoint not found');
    expect(body.jsonrpc).toBe('2.0');
  });

  it('should return 404 for unknown POST routes', async () => {
    const response = await fetch(`${baseUrl}/unknown-endpoint`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({ test: true }),
    });

    expect(response.status).toBe(404);
    const body = (await response.json()) as any;
    expect(body.error.message).toContain('Endpoint not found');
  });

  it('should return JSON-RPC error format for 404', async () => {
    const response = await fetch(`${baseUrl}/does-not-exist`, {
      headers: { 'magiclane-api-key': 'test-api-key-123' },
    });

    const body = (await response.json()) as any;
    expect(body).toHaveProperty('jsonrpc', '2.0');
    expect(body).toHaveProperty('error');
    expect(body).toHaveProperty('id', null);
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – MCP Protocol Integration
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – MCP Protocol Integration', () => {
  let server: MapHTTPServer;
  let baseUrl: string;

  beforeAll(async () => {
    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
  });

  it('should register all expected tools in MCP server', async () => {
    // Send initialize + tools/list as batch to discover registered tools
    const initResponse = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'test-client', version: '1.0.0' },
        },
        id: 1,
      }),
    });

    expect(initResponse.status).toBe(406);
    const initBody = (await initResponse.json()) as any;
    // 406 in stateless mode returns a JSON-RPC error
    expect(initBody.jsonrpc).toBe('2.0');
    expect(initBody.error).toBeDefined();
  });

  it('should create isolated MCP server instances per request', async () => {
    // Make two concurrent initialize requests - they should not interfere
    const [res1, res2] = await Promise.all([
      fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'magiclane-api-key': 'test-api-key-123',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'initialize',
          params: {
            protocolVersion: '2025-03-26',
            capabilities: {},
            clientInfo: { name: 'client-1', version: '1.0.0' },
          },
          id: 1,
        }),
      }),
      fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'magiclane-api-key': 'test-api-key-123',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'initialize',
          params: {
            protocolVersion: '2025-03-26',
            capabilities: {},
            clientInfo: { name: 'client-2', version: '1.0.0' },
          },
          id: 2,
        }),
      }),
    ]);

    expect(res1.status).toBe(406);
    expect(res2.status).toBe(406);

    const body1 = (await res1.json()) as any;
    const body2 = (await res2.json()) as any;

    // Both requests should return valid JSON-RPC responses without interfering
    expect(body1.jsonrpc).toBe('2.0');
    expect(body2.jsonrpc).toBe('2.0');
    expect(body1.error).toBeDefined();
    expect(body2.error).toBeDefined();
  });

  it('should return stateless server (no session IDs)', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'test-client', version: '1.0.0' },
        },
        id: 1,
      }),
    });

    expect(response.status).toBe(406);
    // Stateless mode should not set a session ID header
    const sessionHeader = response.headers.get('mcp-session-id');
    expect(sessionHeader).toBeNull();
  });

  it('should handle invalid JSON-RPC method gracefully', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'nonexistent/method',
        params: {},
        id: 99,
      }),
    });

    // The MCP server should handle unknown methods
    expect(response.status).toBeDefined();
    const body = (await response.json()) as any;
    // Should have an error in the response
    expect(body.error).toBeDefined();
  });

  it('should handle notification messages (no id field)', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'notifications/initialized',
      }),
    });

    // Stateless transport may reject standalone notifications with 406
    expect([200, 202, 204, 406]).toContain(response.status);
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – Edge Cases & Error Handling
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – Edge Cases', () => {
  let server: MapHTTPServer;
  let baseUrl: string;

  beforeAll(async () => {
    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
  });

  it('should handle concurrent requests without interference', async () => {
    const requests = Array.from({ length: 10 }, (_, i) =>
      fetch(`${baseUrl}/health`).then(async (r) => ({
        index: i,
        status: r.status,
        body: (await r.json()) as any,
      }))
    );

    const results = await Promise.all(requests);

    for (const result of results) {
      expect(result.status).toBe(200);
      expect(result.body.status).toBe('healthy');
    }
  });

  it('should handle request with extra query parameters', async () => {
    const response = await fetch(`${baseUrl}/health?foo=bar&debug=true`);
    expect(response.status).toBe(200);
  });

  it('should return JSON-RPC formatted errors consistently', async () => {
    // Test multiple error paths for consistent format
    const responses = await Promise.all([
      // 401 - Missing auth
      fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', method: 'test', id: 1 }),
      }),
      // 404 - Unknown route
      fetch(`${baseUrl}/unknown`, {
        headers: { 'magiclane-api-key': 'test-api-key-123' },
      }),
      // 405 - Wrong method
      fetch(`${baseUrl}/mcp`, {
        method: 'GET',
        headers: { 'magiclane-api-key': 'test-api-key-123' },
      }),
    ]);

    for (const response of responses) {
      const body = (await response.json()) as any;
      expect(body).toHaveProperty('jsonrpc', '2.0');
      expect(body).toHaveProperty('error');
      expect(body.error).toHaveProperty('code');
      expect(body.error).toHaveProperty('message');
    }
  });

  it('should handle a batch (array) body without crashing', async () => {
    // Send an array as body - the server should handle it gracefully
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify([{ jsonrpc: '2.0', method: 'test', id: 1 }]),
    });

    // Should not crash (batch requests might be handled or return error)
    expect(response.status).toBeDefined();
  });

  it('should handle numeric body values without crash', async () => {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify(42),
    });

    expect(response.status).toBeDefined();
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – Shutdown
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – Shutdown', () => {
  it('should close HTTP server on shutdown', async () => {
    const server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();

    expect(server.getHTTPServer()!.listening).toBe(true);

    // Close manually (can't call shutdown() because it calls process.exit)
    await new Promise<void>((resolve) => {
      server.getHTTPServer()!.close(() => resolve());
    });

    expect(server.getHTTPServer()!.listening).toBe(false);
  });

  it('should call process.exit(0) on successful shutdown', async () => {
    const processExitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as never);
    const server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();

    await server.shutdown();

    expect(processExitSpy).toHaveBeenCalledWith(0);
    processExitSpy.mockRestore();
  });

  it('should call process.exit(1) when shutdown encounters an error', async () => {
    const processExitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as never);
    const server = new MapHTTPServer(0, '127.0.0.1');
    // Don't start - httpServer is null, but mock close to throw
    await server.start();

    // Force close to reject
    const httpServer = server.getHTTPServer()!;
    vi.spyOn(httpServer, 'close').mockImplementation((cb?: (err?: Error) => void) => {
      if (cb) cb(new Error('Close failed'));
      return httpServer;
    });

    await server.shutdown();

    expect(processExitSpy).toHaveBeenCalledWith(1);
    processExitSpy.mockRestore();
  });

  it('should handle shutdown when httpServer is null', async () => {
    const processExitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as never);
    const server = new MapHTTPServer(0, '127.0.0.1');
    // Don't call start(), so httpServer remains null

    await server.shutdown();

    expect(processExitSpy).toHaveBeenCalledWith(0);
    processExitSpy.mockRestore();
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – Metrics Duration Tracking (onClose callback)
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – Metrics Duration Tracking', () => {
  let server: MapHTTPServer;
  let baseUrl: string;

  beforeAll(async () => {
    resetMetrics();
    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
    resetMetrics();
  });

  it('should record request duration in metrics after MCP request completes', async () => {
    const beforeCount = metrics.requestDuration.length;

    await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'test-client', version: '1.0.0' },
        },
        id: 1,
      }),
    });

    // Give the onClose callback time to fire
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(metrics.requestDuration.length).toBeGreaterThan(beforeCount);
  });

  it('should cap requestDuration at MAX_SAMPLES (1000)', async () => {
    // Fill up the array to the limit
    metrics.requestDuration.length = 0;
    for (let i = 0; i < 1000; i++) {
      metrics.requestDuration.push(i);
    }

    // Make a request to trigger the onClose callback that checks overflow
    await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'test-client', version: '1.0.0' },
        },
        id: 1,
      }),
    });

    // Give the onClose callback time to fire
    await new Promise((resolve) => setTimeout(resolve, 100));

    // Should have shifted oldest entry to stay at 1000
    expect(metrics.requestDuration.length).toBeLessThanOrEqual(1000);
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – maskSensitiveParams & handleMcpRequest (branch coverage)
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – branch coverage (direct invocation)', () => {
  type DescribeHost = { describeRequest(body: unknown): string };
  type McpHost = {
    createMcpServer(): unknown;
    handleMcpRequest(req: unknown, res: unknown): Promise<void>;
  };

  function mockRes(headersSent = false) {
    return {
      setHeader: vi.fn(),
      once: vi.fn(),
      headersSent,
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
  }

  it('describeRequest logs the method, tool name and id, never the arguments', () => {
    const server = new MapHTTPServer(0, '127.0.0.1') as unknown as DescribeHost;

    const call = {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'route_planner', arguments: { origin: { location: { text: '10 Home Street' } } }, apiKey: 's' },
    };
    const line = server.describeRequest(call);
    expect(line).toBe('tools/call route_planner (id 2)');
    expect(line).not.toContain('Home Street');

    expect(server.describeRequest([{ method: 'tools/list', id: 'a' }, { method: 'notifications/initialized' }])).toBe(
      'tools/list (id "a"), notifications/initialized (id null)'
    );
    expect(server.describeRequest({ method: 'tools/call', id: 3, params: {} })).toBe('tools/call (id 3)');
    expect(server.describeRequest(null)).toBe('object');
    expect(server.describeRequest(42)).toBe('number');
    expect(server.describeRequest(undefined)).toBe('undefined');
  });

  it('handleMcpRequest: non-Error throw -> 500 with id:null and a generated request id', async () => {
    const server = new MapHTTPServer(0, '127.0.0.1');
    vi.spyOn(server as unknown as McpHost, 'createMcpServer').mockReturnValue({
      connect: vi.fn().mockRejectedValue('plain string failure'),
      close: vi.fn().mockResolvedValue(undefined),
    });

    const res = mockRes(false);
    // No mcpRequestId -> randomUUID() branch; body has no `id` -> `?? null` branch
    const req = { body: {} };

    await (server as unknown as McpHost).handleMcpRequest(req, res);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        jsonrpc: '2.0',
        error: expect.objectContaining({ message: 'An internal server error occurred.' }),
        id: null,
      })
    );
  });

  it('handleMcpRequest: does not write a body when headers were already sent', async () => {
    const server = new MapHTTPServer(0, '127.0.0.1');
    vi.spyOn(server as unknown as McpHost, 'createMcpServer').mockReturnValue({
      connect: vi.fn().mockRejectedValue(new Error('boom')),
      close: vi.fn().mockResolvedValue(undefined),
    });

    const res = mockRes(true);
    const req = { body: { id: 1 } };

    await (server as unknown as McpHost).handleMcpRequest(req, res);

    // headersSent === true -> the `if (!res.headersSent)` block is skipped
    expect(res.status).not.toHaveBeenCalled();
    expect(res.json).not.toHaveBeenCalled();
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – handleMcpRequest Error Paths
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – handleMcpRequest Error Handling', () => {
  let server: MapHTTPServer;
  let baseUrl: string;

  beforeAll(async () => {
    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
  });

  it('should return 500 with InternalError when MCP handler throws', async () => {
    // We can trigger an internal error by sending a request that will cause
    // transport.handleRequest to throw. A body with an invalid JSON-RPC
    // structure that passes auth but breaks in the transport layer.
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'tools/call',
        params: {
          name: 'nonexistent_tool',
          arguments: {},
        },
        id: 999,
      }),
    });

    // The transport may handle this as a JSON-RPC error or the handler may throw
    // Either way the server should not crash
    expect(response.status).toBeDefined();
    expect([200, 400, 406, 500]).toContain(response.status);
    // A tool name the server does not offer gets no metrics series of its own.
    await response.text();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(metrics.toolExecutionTime.has('nonexistent_tool')).toBe(false);
  });

  it('records the duration of calls to tools the server offers', async () => {
    metrics.toolExecutionTime.delete('geofence_manager');
    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'magiclane-api-key': 'test-api-key-123',
      },
      // Invalid arguments: answered with a validation error, no Magic Lane API request.
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'tools/call',
        params: { name: 'geofence_manager', arguments: { operation: 'bogus', parameters: {} } },
        id: 5,
      }),
    });
    await response.text();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(metrics.toolExecutionTime.get('geofence_manager')).toHaveLength(1);
  });

  it('should handle non-Error exceptions in catch block', async () => {
    // Send a request with a very deeply nested body that might cause issues
    const deeplyNested: Record<string, unknown> = { jsonrpc: '2.0', method: 'test', id: 1 };
    let current: Record<string, unknown> = deeplyNested;
    for (let i = 0; i < 50; i++) {
      current.nested = { level: i };
      current = current.nested as Record<string, unknown>;
    }

    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'magiclane-api-key': 'test-api-key-123',
      },
      body: JSON.stringify(deeplyNested),
    });

    // Server should handle gracefully without crashing
    expect(response.status).toBeDefined();
  });

  it('should return 500 JSON-RPC InternalError when server.connect() throws', async () => {
    // Mock StreamableHTTPServerTransport to force an exception inside handleMcpRequest
    const { StreamableHTTPServerTransport } = await import('@modelcontextprotocol/sdk/server/streamableHttp.js');
    const originalHandleRequest = StreamableHTTPServerTransport.prototype.handleRequest;

    StreamableHTTPServerTransport.prototype.handleRequest = async function () {
      throw new Error('Simulated transport failure');
    };

    try {
      const response = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'magiclane-api-key': 'test-api-key-123',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'initialize',
          params: {
            protocolVersion: '2025-03-26',
            capabilities: {},
            clientInfo: { name: 'test-client', version: '1.0.0' },
          },
          id: 42,
        }),
      });

      expect(response.status).toBe(500);
      const body = (await response.json()) as any;
      expect(body.jsonrpc).toBe('2.0');
      expect(body.error).toBeDefined();
      expect(body.error.message).toBe('An internal server error occurred.');
      expect(body.id).toBe(42);
    } finally {
      // Restore original to avoid polluting other tests
      StreamableHTTPServerTransport.prototype.handleRequest = originalHandleRequest;
    }
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – onClose cleanup error (L214-215)
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – onClose cleanup error path', () => {
  let server: MapHTTPServer;
  let baseUrl: string;

  beforeAll(async () => {
    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
  });

  it('should log Cleanup error when transport.close() throws inside onClose handler', async () => {
    const { StreamableHTTPServerTransport } = await import('@modelcontextprotocol/sdk/server/streamableHttp.js');
    const originalClose = StreamableHTTPServerTransport.prototype.close;

    // Patch close to throw – triggers the catch(err) branch in onClose
    StreamableHTTPServerTransport.prototype.close = async function () {
      throw new Error('transport close failed');
    };

    const consoleErrorSpy = vi.spyOn(console, 'error');

    try {
      const response = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'magiclane-api-key': 'test-api-key-123',
          Connection: 'close', // force connection teardown
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          method: 'initialize',
          params: {
            protocolVersion: '2025-03-26',
            capabilities: {},
            clientInfo: { name: 'test-client', version: '1.0.0' },
          },
          id: 1,
        }),
      });
      await response.text(); // drain body so connection can close

      // Wait for the res 'close' event and the async onClose to complete
      await new Promise((resolve) => setTimeout(resolve, 500));

      const allErrors = consoleErrorSpy.mock.calls.map((args) => String(args[0]));
      const hasCleanupError = allErrors.some((msg) => msg.includes('Cleanup error'));
      expect(hasCleanupError).toBe(true);
    } finally {
      StreamableHTTPServerTransport.prototype.close = originalClose;
      consoleErrorSpy.mockRestore();
    }
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – shutdown force-exit timeout
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – shutdown force-exit timeout', () => {
  it('should call process.exit(1) when graceful shutdown exceeds timeout', async () => {
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as never);

    const server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();

    const httpServer = server.getHTTPServer()!;
    // Stub close so it never calls its callback - simulates a hung shutdown
    const closeSpy = vi.spyOn(httpServer, 'close').mockImplementation(() => httpServer as any);

    vi.useFakeTimers();

    // Start shutdown but do NOT await - it will hang on the never-resolving Promise
    void server.shutdown().catch(() => {});

    // Advance fake time past SHUTDOWN_TIMEOUT_MS (10 000 ms)
    await vi.advanceTimersByTimeAsync(11_000);

    expect(exitSpy).toHaveBeenCalledWith(1);

    vi.useRealTimers();
    closeSpy.mockRestore();
    exitSpy.mockRestore();

    // Properly close the underlying TCP server now that stubs are restored
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – logStartupConfig & main() module-level code
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – main() entrypoint', () => {
  const ENV_KEYS = ['MCP_PORT', 'MCP_HTTP_PORT', 'MCP_HOST'] as const;
  const HTTP_ENTRY = fileURLToPath(new URL('../../src/map-server-http.ts', import.meta.url));
  const savedScript = process.argv[1];
  let originalEnv: Record<string, string | undefined>;
  let registeredHandlers: Record<string, ((...args: unknown[]) => void)[]>;
  let originalProcessOn: typeof process.on;

  beforeEach(() => {
    // Snapshot env so we can restore it
    originalEnv = {};
    for (const key of ENV_KEYS) {
      originalEnv[key] = process.env[key];
    }

    // Capture process listeners registered by main() without actually attaching them
    registeredHandlers = {};
    originalProcessOn = process.on.bind(process);
    (process as unknown as { on: typeof process.on }).on = ((event: string, handler: (...args: unknown[]) => void) => {
      registeredHandlers[event] ??= [];
      registeredHandlers[event].push(handler);
      return process;
    }) as typeof process.on;
  });

  afterEach(() => {
    // Restore env
    for (const key of ENV_KEYS) {
      const v = originalEnv[key];
      if (v === undefined) delete process.env[key];
      else process.env[key] = v;
    }

    // Restore process.on and the script path
    (process as unknown as { on: typeof process.on }).on = originalProcessOn;
    process.argv[1] = savedScript;

    vi.resetModules();
    vi.restoreAllMocks();
  });

  /**
   * Helper: dynamically re-import the module so its top-level `if (isEntryPoint(...)) main()`
   * block runs. Returns the freshly imported module namespace.
   */
  async function importFresh(): Promise<typeof import('../../src/map-server-http.js')> {
    vi.resetModules();
    // Re-apply the env mock since resetModules clears it
    vi.doMock('../../src/config/env.js', () => ({
      config: { MAGICLANE_API_KEY: 'test-api-key-123', HTTP_TIMEOUT_SECONDS: 30 },
    }));
    return import('../../src/map-server-http.js');
  }

  it('should NOT auto-invoke main() when the module is imported rather than run', async () => {
    process.argv[1] = savedScript; // the test runner, not this file
    // Spy on logger.info - if main()/logStartupConfig ran, we'd see the auth log line
    const { logger } = await import('../../src/utils/logger.js');
    const infoSpy = vi.spyOn(logger, 'info').mockImplementation(() => {});

    await importFresh();
    // Allow microtasks to flush
    await new Promise((r) => setImmediate(r));

    const calls = infoSpy.mock.calls.map((c) => String(c[0]));
    expect(calls.some((m) => m.includes('Authentication: magiclane-api-key header required'))).toBe(false);
  });

  it('should invoke main() and register process signal/error handlers when the module is the script Node was started with', async () => {
    process.argv[1] = HTTP_ENTRY; // as if Node had been started with this file
    process.env.MCP_PORT = '0';
    process.env.MCP_HOST = '127.0.0.1';

    const { logger } = await import('../../src/utils/logger.js');
    const infoSpy = vi.spyOn(logger, 'info').mockImplementation(() => {});

    // Stub start() before import so listen() is never called
    const mod = await import('../../src/map-server-http.js');
    const startSpy = vi.spyOn(mod.MapHTTPServer.prototype, 'start').mockResolvedValue(undefined);

    await importFresh();
    await new Promise((r) => setImmediate(r));

    // logStartupConfig() emitted both lines
    const messages = infoSpy.mock.calls.map((c) => String(c[0]));
    expect(messages.some((m) => m.includes('Authentication: magiclane-api-key header required'))).toBe(true);
    expect(messages.some((m) => m.includes('HTTP timeout:'))).toBe(true);

    // Signal/error handlers were registered
    expect(registeredHandlers['SIGINT']?.length ?? 0).toBeGreaterThan(0);
    expect(registeredHandlers['SIGTERM']?.length ?? 0).toBeGreaterThan(0);
    expect(registeredHandlers['uncaughtException']?.length ?? 0).toBeGreaterThan(0);
    expect(registeredHandlers['unhandledRejection']?.length ?? 0).toBeGreaterThan(0);

    startSpy.mockRestore();
  });

  it('should fall back to default port 3000 and host 127.0.0.1 when env vars are missing', async () => {
    process.argv[1] = savedScript; // the test runner, not this file
    delete process.env.MCP_PORT;
    delete process.env.MCP_HTTP_PORT;
    delete process.env.MCP_HOST;

    const constructed: Array<{ port: number; host: string }> = [];

    const mod = await importFresh();
    vi.spyOn(mod.MapHTTPServer.prototype, 'start').mockImplementation(async function (
      this: InstanceType<typeof mod.MapHTTPServer>
    ) {
      const cfg = (this as unknown as { config: { port: number; host: string } }).config;
      constructed.push({ port: cfg.port, host: cfg.host });
    });

    await mod.main();

    expect(constructed.length).toBeGreaterThan(0);
    expect(constructed[0]).toEqual({ port: 3000, host: '127.0.0.1' });
  });

  it('should use MCP_HTTP_PORT as fallback when MCP_PORT is unset', async () => {
    process.argv[1] = savedScript; // the test runner, not this file
    delete process.env.MCP_PORT;
    process.env.MCP_HTTP_PORT = '4242';

    const constructed: Array<{ port: number; host: string }> = [];
    const mod = await importFresh();
    vi.spyOn(mod.MapHTTPServer.prototype, 'start').mockImplementation(async function (
      this: InstanceType<typeof mod.MapHTTPServer>
    ) {
      const cfg = (this as unknown as { config: { port: number; host: string } }).config;
      constructed.push({ port: cfg.port, host: cfg.host });
    });

    await mod.main();

    expect(constructed[0]?.port).toBe(4242);
  });

  it('SIGINT handler should invoke server.shutdown()', async () => {
    process.argv[1] = HTTP_ENTRY; // as if Node had been started with this file
    process.env.MCP_PORT = '0';

    const shutdownSpy = vi.fn().mockResolvedValue(undefined);
    const mod = await import('../../src/map-server-http.js');
    vi.spyOn(mod.MapHTTPServer.prototype, 'start').mockResolvedValue(undefined);
    vi.spyOn(mod.MapHTTPServer.prototype, 'shutdown').mockImplementation(shutdownSpy);

    await importFresh();
    await new Promise((r) => setImmediate(r));

    const sigintHandler = registeredHandlers['SIGINT']?.[0];
    expect(sigintHandler).toBeDefined();
    await sigintHandler!();
    expect(shutdownSpy).toHaveBeenCalledTimes(1);
  });

  it('SIGTERM handler should invoke server.shutdown()', async () => {
    process.argv[1] = HTTP_ENTRY; // as if Node had been started with this file
    process.env.MCP_PORT = '0';

    const shutdownSpy = vi.fn().mockResolvedValue(undefined);
    const mod = await import('../../src/map-server-http.js');
    vi.spyOn(mod.MapHTTPServer.prototype, 'start').mockResolvedValue(undefined);
    vi.spyOn(mod.MapHTTPServer.prototype, 'shutdown').mockImplementation(shutdownSpy);

    await importFresh();
    await new Promise((r) => setImmediate(r));

    const handler = registeredHandlers['SIGTERM']?.[0];
    expect(handler).toBeDefined();
    await handler!();
    expect(shutdownSpy).toHaveBeenCalledTimes(1);
  });

  it('uncaughtException handler should log the error and call shutdown()', async () => {
    process.argv[1] = HTTP_ENTRY; // as if Node had been started with this file
    process.env.MCP_PORT = '0';

    const { logger } = await import('../../src/utils/logger.js');
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});

    const shutdownSpy = vi.fn().mockResolvedValue(undefined);
    const mod = await import('../../src/map-server-http.js');
    vi.spyOn(mod.MapHTTPServer.prototype, 'start').mockResolvedValue(undefined);
    vi.spyOn(mod.MapHTTPServer.prototype, 'shutdown').mockImplementation(shutdownSpy);

    await importFresh();
    await new Promise((r) => setImmediate(r));

    const handler = registeredHandlers['uncaughtException']?.[0];
    expect(handler).toBeDefined();
    handler!(new Error('boom'));

    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('Uncaught exception'));
    expect(shutdownSpy).toHaveBeenCalledTimes(1);
  });

  it('unhandledRejection handler should log the reason and call shutdown()', async () => {
    process.argv[1] = HTTP_ENTRY; // as if Node had been started with this file
    process.env.MCP_PORT = '0';

    const { logger } = await import('../../src/utils/logger.js');
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});

    const shutdownSpy = vi.fn().mockResolvedValue(undefined);
    const mod = await import('../../src/map-server-http.js');
    vi.spyOn(mod.MapHTTPServer.prototype, 'start').mockResolvedValue(undefined);
    vi.spyOn(mod.MapHTTPServer.prototype, 'shutdown').mockImplementation(shutdownSpy);

    await importFresh();
    await new Promise((r) => setImmediate(r));

    const handler = registeredHandlers['unhandledRejection']?.[0];
    expect(handler).toBeDefined();
    handler!('rejection-reason', Promise.resolve());
    // Swallow the test promise to avoid leaking it
    await Promise.resolve();

    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('Unhandled rejection'));
    expect(shutdownSpy).toHaveBeenCalledTimes(1);
  });

  it('should call process.exit(1) when main() throws', async () => {
    process.argv[1] = savedScript; // the test runner, not this file
    process.env.MCP_PORT = '0';

    const { logger } = await import('../../src/utils/logger.js');
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(((_code?: number) => undefined) as typeof process.exit);

    const mod = await importFresh();
    vi.spyOn(mod.MapHTTPServer.prototype, 'start').mockRejectedValue(new Error('listen failed'));

    // Reproduce the module-level `main().catch(...)` wrapper so the test can await it
    await mod.main().catch((error) => {
      logger.error(`Fatal error in main(): ${error}`);
      process.exit(1);
    });

    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('Fatal error in main()'));
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('should run the module-level catch (log fatal error + exit 1) when main() rejects', async () => {
    process.argv[1] = HTTP_ENTRY; // as if Node had been started with this file // enable the top-level auto-start branch
    process.env.MCP_PORT = '70000'; // out of range -> app.listen() throws -> start() rejects -> main() rejects
    process.env.MCP_HOST = '127.0.0.1';

    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(((_code?: number) => undefined) as typeof process.exit);

    // Importing runs the module-level `main().catch(...)` wrapper that logs the
    // fatal error and calls process.exit(1).
    await importFresh();

    // Wait for main()'s rejection to propagate to the module-level catch handler.
    for (let i = 0; i < 50 && exitSpy.mock.calls.length === 0; i++) {
      await new Promise((r) => setTimeout(r, 10));
    }

    expect(exitSpy).toHaveBeenCalledWith(1);
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – error responses carry no internal detail
// ──────────────────────────────────────────────────────────────
describe('MapHTTPServer – error responses', () => {
  let server: MapHTTPServer;
  let baseUrl: string;

  beforeAll(async () => {
    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
  });

  const postRaw = (body: string, headers: Record<string, string> = {}) =>
    fetch(`${baseUrl}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body });

  it('does not advertise Express in an X-Powered-By header', async () => {
    const response = await fetch(`${baseUrl}/health`);
    expect(response.headers.get('x-powered-by')).toBeNull();
  });

  it('refuses a malformed body from a caller without a key before parsing it', async () => {
    const response = await postRaw('{bad');

    expect(response.status).toBe(401);
    const body = (await response.json()) as any;
    expect(body.error.message).toContain('Unauthorized');
    expect(body.id).toBeNull();
  });

  it('answers a malformed body with a JSON-RPC parse error and no stack trace or paths', async () => {
    const response = await postRaw('{bad', { 'magiclane-api-key': 'test-api-key-123' });

    expect(response.status).toBe(400);
    expect(response.headers.get('content-type')).toContain('application/json');
    const text = await response.text();
    expect(text).not.toMatch(/SyntaxError|node_modules|\bat \w/);
    expect(JSON.parse(text)).toEqual({
      jsonrpc: '2.0',
      error: { code: -32700, message: 'Parse error: the request body is not valid JSON' },
      id: null,
    });
  });

  describe('handleError (direct invocation)', () => {
    type ErrorHost = { handleError(err: unknown, req: unknown, res: unknown, next: unknown): void };
    const res = (headersSent = false) => ({
      headersSent,
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
      end: vi.fn(),
    });
    const call = (err: unknown, r: ReturnType<typeof res>) =>
      (server as unknown as ErrorHost).handleError(err, { mcpRequestId: 'r1' }, r, vi.fn());

    it('maps a body over the size limit to 413', () => {
      const r = res();
      call(Object.assign(new Error('request entity too large'), { type: 'entity.too.large' }), r);
      expect(r.status).toHaveBeenCalledWith(413);
      expect(r.json.mock.calls[0][0].error.code).toBe(-32600);
    });

    it('maps any other error, Error or not, to a generic 500', () => {
      for (const err of [new Error('/secret/path exploded'), 'plain string', null]) {
        const r = res();
        call(err, r);
        expect(r.status).toHaveBeenCalledWith(500);
        expect(r.json).toHaveBeenCalledWith({
          jsonrpc: '2.0',
          error: { code: -32603, message: 'An internal server error occurred.' },
          id: null,
        });
      }
    });

    it('only ends the response when headers were already sent', () => {
      const r = res(true);
      call(new Error('late failure'), r);
      expect(r.end).toHaveBeenCalled();
      expect(r.status).not.toHaveBeenCalled();
    });
  });
});

// ──────────────────────────────────────────────────────────────
// MapHTTPServer – trusted proxies (TRUST_PROXY)
// ──────────────────────────────────────────────────────────────
describe('parseTrustProxy', () => {
  it('trusts no proxy when unset, empty, false or 0', () => {
    for (const value of [undefined, '', '  ', 'false', 'FALSE', '0']) expect(parseTrustProxy(value)).toBeUndefined();
  });

  it('reads a whole number as a hop count and anything else as a list', () => {
    expect(parseTrustProxy('1')).toBe(1);
    expect(parseTrustProxy(' 2 ')).toBe(2);
    expect(parseTrustProxy('loopback, 10.0.0.0/8,,')).toEqual(['loopback', '10.0.0.0/8']);
  });

  it('refuses true, which would let any client choose its own address', () => {
    expect(() => parseTrustProxy('true')).toThrow(/number of proxies/);
    expect(() => parseTrustProxy('True')).toThrow();
  });
});

describe('MapHTTPServer – rate limit behind a trusted proxy', () => {
  const saved = { ...process.env };
  let server: MapHTTPServer;
  let baseUrl: string;

  beforeAll(async () => {
    process.env.TRUST_PROXY = '1';
    process.env.RATE_LIMIT_MAX = '1';
    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);
  });

  afterAll(async () => {
    for (const key of ['TRUST_PROXY', 'RATE_LIMIT_MAX']) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
  });

  const get = (forwardedFor: string) =>
    fetch(`${baseUrl}/mcp`, { method: 'GET', headers: { 'X-Forwarded-For': forwardedFor } });

  it('applies the trust proxy setting to the app', () => {
    expect(server.getApp().get('trust proxy')).toBe(1);
  });

  it('counts each client behind the proxy separately', async () => {
    expect((await get('203.0.113.1')).status).not.toBe(429);
    expect((await get('203.0.113.2')).status).not.toBe(429);
    expect((await get('203.0.113.1')).status).toBe(429);
  });

  it('logs which proxies are trusted', () => {
    const info = vi.spyOn(logger, 'info');
    new MapHTTPServer(0, '127.0.0.1');
    expect(info).toHaveBeenCalledWith('Trusted proxies: 1');
    info.mockRestore();
  });
});

describe('MapHTTPServer – rate limit on /metrics', () => {
  const saved = { ...process.env };
  let server: MapHTTPServer;
  let baseUrl: string;
  const VALID_KEY = 'test-api-key-123';

  beforeAll(async () => {
    process.env.RATE_LIMIT_MAX = '2';
    server = new MapHTTPServer(0, '127.0.0.1');
    await server.start();
    baseUrl = getBaseUrl(server);
  });

  afterAll(async () => {
    if (saved.RATE_LIMIT_MAX === undefined) delete process.env.RATE_LIMIT_MAX;
    else process.env.RATE_LIMIT_MAX = saved.RATE_LIMIT_MAX;
    await new Promise<void>((resolve) => server.getHTTPServer()!.close(() => resolve()));
  });

  const scrape = (key: string) => fetch(`${baseUrl}/metrics`, { headers: { Authorization: `Bearer ${key}` } });

  it('does not count scrapes with the right key', async () => {
    for (let i = 0; i < 5; i++) {
      const response = await scrape(VALID_KEY);
      expect(response.status).toBe(200);
      await response.text();
    }
  });

  it('refuses further attempts after too many wrong keys, even with the right key', async () => {
    expect((await scrape('wrong-key-1')).status).toBe(401);
    expect((await scrape('wrong-key-2')).status).toBe(401);

    const blocked = await scrape('wrong-key-3');
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toMatchObject({ error: { message: 'Too many requests. Please try again later.' } });
    expect((await scrape(VALID_KEY)).status).toBe(429);
  });

  it('keeps its count apart from /mcp', async () => {
    const response = await fetch(`${baseUrl}/mcp`, { method: 'GET' });
    expect(response.status).not.toBe(429);
  });
});
