/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import 'dotenv/config';

export default function setup(): void {
  const apiKey = process.env.MAGICLANE_API_KEY;

  if (!apiKey || apiKey === 'YOUR_MAGICLANE_API_KEY' || apiKey.startsWith('YOUR_')) {
    console.error('\n\x1b[31m========================================\x1b[0m');
    console.error('\x1b[31m  ERROR: MAGICLANE_API_KEY is not set\x1b[0m');
    console.error('\x1b[31m========================================\x1b[0m\n');
    console.error('Copy .env.example to .env and set your API key:');
    console.error('  cp .env.example .env');
    console.error('  # Edit .env with your actual API key\n');
    console.error('Or run tests with:');
    console.error('  MAGICLANE_API_KEY=your_key npm test\n');
    process.exit(1);
  }
}
