#!/usr/bin/env node
/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 *
 * Cross-platform launcher for the MCP Inspector against the HTTP transport.
 *
 * Reads MAGICLANE_API_KEY from the environment and passes it as the required
 * `magiclane-api-key` header. Doing the expansion in Node (instead of the npm
 * script) avoids shell-specific quoting / ${VAR} vs %VAR% differences between
 * cmd, PowerShell, and bash.
 *
 * Modes:
 *   (default) UI mode  - opens the browser UI. NOTE: the Inspector proxy does
 *                        NOT apply --header in UI mode, so you must set the
 *                        auth header once in the sidebar (see the printed hint).
 *   --cli              - CLI mode. Here --header IS honored, so the request is
 *                        fully authenticated with no manual step. Append e.g.
 *                        `--method tools/list` or `--method tools/call ...`.
 *
 * Optional env overrides:
 *   MCP_HTTP_URL   full MCP endpoint URL (default http://127.0.0.1:3000/mcp)
 */
import 'dotenv/config';
import { spawn } from 'node:child_process';

const apiKey = process.env.MAGICLANE_API_KEY;
if (!apiKey) {
  console.error(
    '[inspect:http] MAGICLANE_API_KEY is not set. Add it to a .env file in the project root ' +
      '(MAGICLANE_API_KEY=your_key) or export it in your shell before launching.'
  );
  process.exit(1);
}

const url = process.env.MCP_HTTP_URL ?? 'http://127.0.0.1:3000/mcp';
const extra = process.argv.slice(2);
const isCli = extra.includes('--cli');

// Double quotes around the header value group it correctly on both cmd and
// bash. API keys are JWTs (base64url + dots), so they contain no spaces or
// quotes that would need further escaping.
const headerArg = `--header "magiclane-api-key: ${apiKey}"`;

let command;
if (isCli) {
  // CLI mode: URL is positional and --header is applied to the connection.
  const rest = extra.filter((a) => a !== '--cli');
  command = ['npx -y @modelcontextprotocol/inspector --cli', url, '--transport http', headerArg, ...rest].join(' ');
} else {
  // UI mode: --header is ignored by the proxy; auth must be set in the sidebar.
  console.log('[inspect:http] UI mode — set Authentication in the sidebar before connecting:');
  console.log('[inspect:http]   Header Name : magiclane-api-key');
  console.log('[inspect:http]   Value       : <your MAGICLANE_API_KEY>');
  console.log('[inspect:http] (For a no-click check, use the :cli scripts instead.)');
  command = ['npx -y @modelcontextprotocol/inspector --transport http --server-url', url, ...extra].join(' ');
}

const child = spawn(command, { stdio: 'inherit', shell: true });
child.on('exit', (code) => process.exit(code ?? 0));
child.on('error', (err) => {
  console.error(`[inspect:http] Failed to launch inspector: ${err.message}`);
  process.exit(1);
});
