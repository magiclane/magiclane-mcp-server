/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Whether a module is the script Node was started with, so a server starts only when its file is
 * run (`node dist/map-server.esm.js`, `npx @magiclane/mcp-server`, the `.mcpb` bundle) and not
 * when another program imports the package.
 *
 * Both paths are resolved through links first: npm runs a package's `bin` through a link in
 * `node_modules/.bin`. Windows paths are compared without regard to case.
 *
 * @param moduleUrl - The module's `import.meta.url`
 * @param scriptPath - The path Node was started with (default: `process.argv[1]`)
 */
export function isEntryPoint(moduleUrl: string, scriptPath: string | undefined = process.argv[1]): boolean {
  if (!scriptPath) return false;
  try {
    const canonical = (path: string): string => {
      const real = realpathSync(path);
      return process.platform === 'win32' ? real.toLowerCase() : real;
    };
    return canonical(fileURLToPath(moduleUrl)) === canonical(scriptPath);
  } catch {
    return false; // a path that does not exist (e.g. `node -e`) is not this module
  }
}
