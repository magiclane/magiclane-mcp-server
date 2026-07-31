/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import 'dotenv/config';

/**
 * Returns true when a usable (non-placeholder) MagicLane API key is configured.
 * Live integration tests use this to skip themselves when no key is available.
 */
export function hasLiveApiKey(): boolean {
  const apiKey = process.env.MAGICLANE_API_KEY;
  return Boolean(apiKey) && !apiKey!.startsWith('YOUR_');
}

export default function setup(): void {
  // Unit tests mock the env/config module and run fully offline, so a missing key must
  // NOT abort the whole run. We only warn; live integration tests self-skip (see
  // hasLiveApiKey) when no real key is present.
  if (!hasLiveApiKey()) {
    console.warn(
      '\x1b[33m[tests] MAGICLANE_API_KEY not set - live API integration tests will be skipped.\x1b[0m\n' +
        '        To run them: cp .env.example .env and set your key, or MAGICLANE_API_KEY=your_key npm test'
    );
  }
}
