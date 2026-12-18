/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 *
 * The start check of the built bundles (scripts/smoke.mjs), which the release runs after a
 * production install. Stand-in servers play the bundles here: one that answers, one that ends at
 * start-up as a bundle with a missing package does, one that is silent.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { BUNDLES, bundleLaunches, smokeEnv, smokeHttp, smokeStdio } from '../../scripts/smoke.mjs';

const dir = mkdtempSync(join(tmpdir(), 'smoke-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Writes a stand-in server and returns its path. */
const server = (name: string, code: string): string => {
  const path = join(dir, name);
  writeFileSync(path, code);
  return path;
};

const STDIO_OK = server(
  'stdio-ok.mjs',
  `import { createInterface } from 'node:readline';
for await (const line of createInterface({ input: process.stdin })) {
  const m = JSON.parse(line);
  if (m.id === 1) console.log(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } }));
  if (m.id === 2) console.log(JSON.stringify({ jsonrpc: '2.0', id: 2, result: { tools: [{ name: 'a' }, { name: 'b' }] } }));
}`
);
const STDIO_EMPTY = server(
  'stdio-empty.mjs',
  `import { createInterface } from 'node:readline';
for await (const line of createInterface({ input: process.stdin })) {
  if (JSON.parse(line).id === 2) console.log(JSON.stringify({ jsonrpc: '2.0', id: 2, result: { tools: [] } }));
}`
);
// Lists its tools only when it started in a folder without a .env, as the bundles must be checked.
const STDIO_NO_ENV_FILE = server(
  'stdio-no-env-file.mjs',
  `import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
if (existsSync('.env')) process.exit(3);
for await (const line of createInterface({ input: process.stdin })) {
  if (JSON.parse(line).id === 2) console.log(JSON.stringify({ jsonrpc: '2.0', id: 2, result: { tools: [{ name: 'a' }] } }));
}`
);
const CRASH = server('crash.mjs', `console.error("Cannot find package 'express'"); process.exit(1);`);
const SILENT = server('silent.mjs', 'setInterval(() => {}, 1000);');
const HTTP_OK = server(
  'http-ok.mjs',
  `import { createServer } from 'node:http';
if (process.env.MAGICLANE_API_KEY === undefined || process.env.LEAKED !== undefined) process.exit(2);
createServer((req, res) => {
  res.writeHead(req.url === '/health' ? 200 : 404, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ status: 'healthy' }));
}).listen(Number(process.env.MCP_PORT), process.env.MCP_HOST);`
);
const HTTP_SICK = server(
  'http-sick.mjs',
  `import { createServer } from 'node:http';
createServer((req, res) => {
  res.writeHead(503, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ status: 'down' }));
}).listen(Number(process.env.MCP_PORT), process.env.MCP_HOST);`
);

describe('smokeStdio', () => {
  it('counts the tools a server that starts lists', async () => {
    expect(await smokeStdio(STDIO_OK)).toBe(2);
  });

  it('fails when the server lists no tools, ends at start-up, or does not answer', async () => {
    await expect(smokeStdio(STDIO_EMPTY)).rejects.toThrow('answered tools/list without tools');
    await expect(smokeStdio(CRASH)).rejects.toThrow(
      /ended \(exit 1\) before it listed its tools\. Cannot find package 'express'/
    );
    await expect(smokeStdio(SILENT, 500)).rejects.toThrow('gave no tool list within 500 ms');
  });

  it('starts the server in the folder it is given', async () => {
    const withEnvFile = join(dir, 'with-env-file');
    const empty = join(dir, 'empty');
    mkdirSync(withEnvFile);
    mkdirSync(empty);
    writeFileSync(join(withEnvFile, '.env'), 'MAGICLANE_API_KEY=real\n');
    const launch = (cwd: string) => ({ command: process.execPath, args: [STDIO_NO_ENV_FILE], cwd });
    expect(await smokeStdio('the bundle', 20_000, launch(empty))).toBe(1);
    await expect(smokeStdio('the bundle', 20_000, launch(withEnvFile))).rejects.toThrow(/^the bundle ended \(exit 3\)/);
  });
});

describe('smokeHttp', () => {
  it('reads the health of a server that starts', async () => {
    expect(await smokeHttp(HTTP_OK)).toBe('healthy');
  });

  it('fails when the server answers otherwise, ends at start-up, or does not answer', async () => {
    await expect(smokeHttp(HTTP_SICK)).rejects.toThrow('answered /health with 503 {"status":"down"}');
    await expect(smokeHttp(CRASH, 5_000)).rejects.toThrow(/ended within 5000 ms\. Cannot find package 'express'/);
    await expect(smokeHttp(SILENT, 500)).rejects.toThrow('did not answer /health within 500 ms');
  });

  it('starts the server as it is told, on the port it is given', async () => {
    const http = (port: number) => ({
      command: process.execPath,
      args: [HTTP_OK],
      env: { MCP_HOST: '127.0.0.1', MCP_PORT: String(port) },
      cwd: dir,
    });
    expect(await smokeHttp('the bundle', 20_000, http)).toBe('healthy');
  });
});

describe('smokeEnv', () => {
  it("passes the system variables and a fake key, and none of the caller's keys or settings", () => {
    const env = smokeEnv(
      { MCP_PORT: '1' },
      { PATH: '/bin', HOME: '/home/me', MAGICLANE_API_KEY: 'real', NODE_ENV: 'test', VERBOSE: 'true' }
    );
    expect(env).toEqual({ PATH: '/bin', HOME: '/home/me', MAGICLANE_API_KEY: 'smoke-test-key', MCP_PORT: '1' });
    // Not a JWT: the server reads a JWT's expiry, and would refuse an expired one.
    expect(smokeEnv().MAGICLANE_API_KEY?.split('.')).toHaveLength(1);
  });
});

describe('bundleLaunches', () => {
  it('starts the bundles of package.json with this Node.js, by their full paths, in the folder given', () => {
    const { stdio, http } = bundleLaunches('/tmp/empty', '/project');
    expect(stdio).toEqual({ command: process.execPath, args: [resolve('/project', BUNDLES.stdio)], cwd: '/tmp/empty' });
    expect(http(4321)).toEqual({
      command: process.execPath,
      args: [resolve('/project', BUNDLES.http)],
      env: { MCP_HOST: '127.0.0.1', MCP_PORT: '4321' },
      cwd: '/tmp/empty',
    });
    const pkg = JSON.parse(readFileSync(fileURLToPath(new URL('../../package.json', import.meta.url)), 'utf8')) as {
      bin: Record<string, string>;
    };
    expect(Object.values(pkg.bin).sort()).toEqual([BUNDLES.http, BUNDLES.stdio]);
  });
});
