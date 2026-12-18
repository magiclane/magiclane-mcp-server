/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 *
 * Starts the built bundles as a client would and checks that they answer: the stdio server
 * `initialize` and `tools/list`, the HTTP server `GET /health`. Run after a production install
 * (`npm ci --omit=dev`), so a bundle that needs a package only a dev install has, or that fails
 * at start-up for any other reason, is caught before it is packed. The servers get a fake API
 * key and none of the caller's keys or settings, start in an empty folder of their own (they
 * read a `.env` from the folder they start in, and this checkout's must not decide what is
 * checked), and make no request to the Magic Lane API.
 * Usage: node scripts/smoke.mjs
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Not a JWT, so the server's expiry check passes it; no call here reaches the API. */
const FAKE_KEY = 'smoke-test-key';

/** The two bundles, as the `bin` of package.json names them. */
export const BUNDLES = { stdio: 'dist/map-server.esm.js', http: 'dist/map-server-http.esm.js' };

/** The only variables a server is started with: what Node and the system need, and the fake key. */
const PASSED = [
  'PATH',
  'Path',
  'HOME',
  'USERPROFILE',
  'SystemRoot',
  'TEMP',
  'TMP',
  'TMPDIR',
  'APPDATA',
  'LOCALAPPDATA',
];

/**
 * The environment a server is started with.
 *
 * @param {Record<string, string>} extra - Variables to add
 * @param {NodeJS.ProcessEnv} from - The environment to take the system's variables from
 * @returns {NodeJS.ProcessEnv}
 */
export function smokeEnv(extra = {}, from = process.env) {
  /** @type {NodeJS.ProcessEnv} */
  const env = {};
  for (const name of PASSED) if (from[name] !== undefined) env[name] = from[name];
  return { ...env, MAGICLANE_API_KEY: FAKE_KEY, ...extra };
}

/**
 * How a server is started: a command, its arguments, the variables it gets beside
 * {@link smokeEnv}'s, and the folder it starts in.
 *
 * @typedef {{ command: string, args: string[], env?: Record<string, string>, cwd?: string }} Launch
 */

/**
 * How the built bundles are started: with this Node.js, by their full paths, in `folder`.
 *
 * @param {string} folder - An empty folder for the servers to start in
 * @param {string} root - The project's top folder, which holds dist/ and node_modules/
 */
export function bundleLaunches(folder, root = process.cwd()) {
  return {
    /** @type {Launch} */
    stdio: { command: process.execPath, args: [resolve(root, BUNDLES.stdio)], cwd: folder },
    /** @type {(port: number) => Launch} */
    http: (port) => ({
      command: process.execPath,
      args: [resolve(root, BUNDLES.http)],
      env: { MCP_HOST: '127.0.0.1', MCP_PORT: String(port) },
      cwd: folder,
    }),
  };
}

/**
 * Starts the stdio server and asks it for its tools.
 *
 * @param {string} entry - The bundle to start, or what the messages call the server
 * @param {number} timeoutMs - How long it may take to answer
 * @param {Launch} launch - How it is started; by default the bundle, with this Node.js
 * @returns {Promise<number>} How many tools it offers
 */
export function smokeStdio(entry, timeoutMs = 20_000, launch = { command: process.execPath, args: [entry] }) {
  return new Promise((resolve, reject) => {
    const child = spawn(launch.command, launch.args, {
      cwd: launch.cwd,
      env: smokeEnv(launch.env),
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let out = '';
    let err = '';
    let done = false;
    const finish = (fn) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.kill();
      fn();
    };
    const timer = setTimeout(
      () => finish(() => reject(new Error(`${entry} gave no tool list within ${timeoutMs} ms. ${err.trim()}`))),
      timeoutMs
    );
    child.stderr.on('data', (chunk) => (err += chunk));
    child.stdout.on('data', (chunk) => {
      out += chunk;
      for (const line of out.split('\n')) {
        let message;
        try {
          message = JSON.parse(line);
        } catch {
          continue;
        }
        if (message.id !== 2) continue;
        const tools = message.result?.tools;
        if (Array.isArray(tools) && tools.length > 0) finish(() => resolve(tools.length));
        else finish(() => reject(new Error(`${entry} answered tools/list without tools: ${line}`)));
      }
    });
    child.on('error', (error) => finish(() => reject(error)));
    child.on('exit', (code) =>
      finish(() => reject(new Error(`${entry} ended (exit ${code}) before it listed its tools. ${err.trim()}`)))
    );
    const send = (message) => child.stdin.write(`${JSON.stringify(message)}\n`);
    send({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke', version: '0' } },
    });
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  });
}

/** A free port on 127.0.0.1. */
function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
      server.close(() => resolve(port));
    });
  });
}

/**
 * Starts the HTTP server on a free loopback port and asks it for `GET /health`.
 *
 * @param {string} entry - The bundle to start, or what the messages call the server
 * @param {number} timeoutMs - How long it may take to answer
 * @param {(port: number) => Launch} launch - How it is started on that port; by default the
 *   bundle, with this Node.js
 * @returns {Promise<string>} The status it reports
 */
export async function smokeHttp(
  entry,
  timeoutMs = 20_000,
  launch = (port) => ({
    command: process.execPath,
    args: [entry],
    env: { MCP_HOST: '127.0.0.1', MCP_PORT: String(port) },
  })
) {
  const port = await freePort();
  const how = launch(port);
  const child = spawn(how.command, how.args, {
    cwd: how.cwd,
    env: smokeEnv(how.env),
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let err = '';
  let exited = false;
  child.stderr.on('data', (chunk) => (err += chunk));
  child.on('exit', () => (exited = true));
  try {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end && !exited) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(2_000) });
        const body = await res.json();
        if (res.status === 200 && body.status === 'healthy') return body.status;
        throw new Error(`${entry} answered /health with ${res.status} ${JSON.stringify(body)}`);
      } catch (error) {
        if (error instanceof Error && error.message.startsWith(entry)) throw error;
        await new Promise((r) => setTimeout(r, 200));
      }
    }
    throw new Error(`${entry} ${exited ? 'ended' : 'did not answer /health'} within ${timeoutMs} ms. ${err.trim()}`);
  } finally {
    child.kill();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  // Made by mkdtemp, so it is new and only this user can write in it: nobody can put a .env there.
  const folder = mkdtempSync(join(tmpdir(), 'magiclane-smoke-'));
  try {
    const launches = bundleLaunches(folder);
    const tools = await smokeStdio(BUNDLES.stdio, 20_000, launches.stdio);
    console.log(`[smoke] the stdio server started and lists ${tools} tools`);
    const health = await smokeHttp(BUNDLES.http, 20_000, launches.http);
    console.log(`[smoke] the HTTP server started and reports ${health}`);
  } catch (error) {
    console.error(`[smoke] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  } finally {
    // The servers were told to end; on Windows one may still hold the folder for a moment.
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}
