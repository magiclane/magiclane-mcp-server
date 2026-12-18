/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isEntryPoint } from '../../src/utils/entry-point.js';

describe('isEntryPoint', () => {
  const root = mkdtempSync(join(tmpdir(), 'ml-entry-test-'));
  const file = join(root, 'server.js');
  writeFileSync(file, '');
  const url = pathToFileURL(file).href;

  afterEach(() => vi.restoreAllMocks());

  it('is true for the file Node was started with', () => {
    expect(isEntryPoint(url, file)).toBe(true);
  });

  it('is false for another script, no script, or a path that does not exist', () => {
    expect(isEntryPoint(url, join(root, 'other.js'))).toBe(false);
    expect(isEntryPoint(url, '')).toBe(false);
    expect(isEntryPoint(url, undefined)).toBe(false);
    expect(isEntryPoint(url)).toBe(false); // process.argv[1] is the test runner
  });

  it.skipIf(process.platform === 'win32')('follows links, as npm runs a bin through node_modules/.bin', () => {
    const link = join(root, 'magiclane-mcp');
    symlinkSync(file, link);
    expect(isEntryPoint(url, link)).toBe(true);
  });

  it('compares Windows paths without regard to case, and other paths exactly', () => {
    // Both branches on every system the tests run on, whatever the real platform is.
    vi.spyOn(process, 'platform', 'get').mockReturnValue('win32');
    expect(isEntryPoint(url, file)).toBe(true);
    vi.spyOn(process, 'platform', 'get').mockReturnValue('linux');
    expect(isEntryPoint(url, file)).toBe(true);
  });

  it('cleans up', () => {
    rmSync(root, { recursive: true, force: true });
  });
});
