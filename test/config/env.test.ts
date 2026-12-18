/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterEach, afterAll } from 'vitest';
import { decodeJwtPayload, validateApiKeyExpiration } from '../../src/config/env.js';

// src/config/env.ts validates the environment as it loads, and the tests run without a .env (npm run
// release does): a stand-in key lets this file load it. vi.hoisted runs before the import above.
const saved = vi.hoisted(() => {
  const values = { apiKey: process.env.MAGICLANE_API_KEY, verbose: process.env.VERBOSE };
  process.env.MAGICLANE_API_KEY ||= 'test-key';
  return values;
});

/** Puts a variable back as it was: an unset one is deleted, not set to the text "undefined". */
const restore = (name: string, value: string | undefined): void => {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
};

afterAll(() => restore('MAGICLANE_API_KEY', saved.apiKey));

/**
 * Build a minimal JWT with a given payload (no signature verification).
 */
function buildJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.signature`;
}

describe('decodeJwtPayload', () => {
  it('should decode a valid JWT payload', () => {
    const payload = { sub: 'user-1', exp: 1700000000 };
    const token = buildJwt(payload);

    const result = decodeJwtPayload(token);

    expect(result).toEqual(payload);
  });

  it('should return null for a non-JWT string', () => {
    expect(decodeJwtPayload('not-a-jwt')).toBeNull();
    expect(decodeJwtPayload('only.two')).toBeNull();
  });

  it('should return null for invalid base64 payload', () => {
    expect(decodeJwtPayload('a.!!!.c')).toBeNull();
  });

  it('should handle base64url characters (- and _)', () => {
    const payload = { key: 'value with special chars: +/=' };
    const token = buildJwt(payload);

    const result = decodeJwtPayload(token);

    expect(result).toEqual(payload);
  });
});

describe('validateApiKeyExpiration', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it('should throw if the API key JWT has expired', () => {
    const expiredToken = buildJwt({ exp: Math.floor(Date.now() / 1000) - 3600 });

    expect(() => validateApiKeyExpiration(expiredToken)).toThrow('MAGICLANE_API_KEY has expired');
  });

  it('should warn if the API key expires within 7 days', () => {
    const soonToken = buildJwt({ exp: Math.floor(Date.now() / 1000) + 3 * 86400 });

    validateApiKeyExpiration(soonToken);

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('expires in 3 days'));
  });

  it('should use singular "day" when exactly 1 day remains', () => {
    const oneDayToken = buildJwt({ exp: Math.floor(Date.now() / 1000) + 1 * 86400 });

    validateApiKeyExpiration(oneDayToken);

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('expires in 1 day '));
  });

  it('should not warn or throw if the API key expires in more than 7 days', () => {
    const validToken = buildJwt({ exp: Math.floor(Date.now() / 1000) + 30 * 86400 });

    expect(() => validateApiKeyExpiration(validToken)).not.toThrow();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('should silently accept a non-JWT API key', () => {
    expect(() => validateApiKeyExpiration('plain-api-key')).not.toThrow();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('should silently accept a JWT without an exp claim', () => {
    const noExpToken = buildJwt({ sub: 'user-1' });

    expect(() => validateApiKeyExpiration(noExpToken)).not.toThrow();
    expect(warnSpy).not.toHaveBeenCalled();
  });
});

describe('config VERBOSE parsing', () => {
  afterEach(() => {
    restore('MAGICLANE_API_KEY', saved.apiKey);
    restore('VERBOSE', saved.verbose);
    vi.resetModules();
  });

  /**
   * Re-imports the env module with a given VERBOSE value so the schema's
   * VERBOSE transform runs and produces a fresh `config`. A non-JWT API key is
   * used so the expiration check is a no-op.
   */
  const loadConfig = async (verbose: string | undefined) => {
    process.env.MAGICLANE_API_KEY = 'test-key';
    if (verbose === undefined) {
      delete process.env.VERBOSE;
    } else {
      process.env.VERBOSE = verbose;
    }
    vi.resetModules();
    const mod = await import('../../src/config/env.js');
    return mod.config;
  };

  it.each(['true', 'TRUE', 'True', '1', 'yes', 'on'])('parses VERBOSE=%s as true', async (value) => {
    const config = await loadConfig(value);
    expect(config.VERBOSE).toBe(true);
  });

  it.each(['false', '0', 'no', 'off', 'nope', ''])('parses VERBOSE=%s as false', async (value) => {
    const config = await loadConfig(value);
    expect(config.VERBOSE).toBe(false);
  });
});
