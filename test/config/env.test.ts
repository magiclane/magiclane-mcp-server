/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { decodeJwtPayload, validateApiKeyExpiration } from '../../src/config/env.js';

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
