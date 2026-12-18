#!/usr/bin/env node
/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 *
 * Cross-platform launcher for the MCP Inspector (v2) against the HTTP transport.
 *
 * Reads the server's API key from the environment or .env and gives it to the Inspector as the
 * required `magiclane-api-key` header (the HTTP server accepts the same MAGICLANE_API_KEY it was
 * started with, in that header or as `Authorization: Bearer`). The key is not put on the command
 * line as a --header, where other users of the computer could read it (`ps`): the address and
 * the header go into a session config file only this user can read, passed with --config and
 * deleted when the Inspector ends.
 *
 * Usage:
 *   node scripts/inspect-http.mjs                     # browser UI
 *   node scripts/inspect-http.mjs --cli --method tools/list
 *
 * Optional env overrides:
 *   MCP_HTTP_URL   full MCP endpoint URL (default http://127.0.0.1:3000/mcp)
 */
import 'dotenv/config';
import { HTTP_SERVER_NAME, requireNode, runInspector, splitMode, writePrivateHttpConfig } from './inspector.mjs';

const TAG = 'inspect:http';
requireNode(TAG);

const source = 'MAGICLANE_API_KEY';
const key = process.env[source];
if (!key) {
  console.error(
    `[${TAG}] MAGICLANE_API_KEY is not set. Add it to a .env file in the project root ` +
      '(MAGICLANE_API_KEY=...) or set it in your shell before launching.'
  );
  process.exit(1);
}

const url = process.env.MCP_HTTP_URL ?? 'http://127.0.0.1:3000/mcp';
const { mode, rest } = splitMode(process.argv.slice(2));

const config = writePrivateHttpConfig(url, key);
// Quoted: the temporary folder's path may have spaces.
// The web UI lists every server of the file and says that --server has no effect there.
const pick = mode === '--web' ? [] : [`--server ${HTTP_SERVER_NAME}`];
const args = [`--config "${config.path}"`, ...pick, ...rest];

if (mode !== '--cli') {
  console.log(`[${TAG}] If the UI does not connect, check Authentication in the sidebar:`);
  console.log(`[${TAG}]   Header Name : magiclane-api-key`);
  console.log(`[${TAG}]   Value       : <your ${source}>`);
}
runInspector(TAG, mode, args, config.remove);
