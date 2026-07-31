/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  fetchApiResponse,
  fetchGetApiResponse,
  fetchImageBuffer,
  fetchGetImageBuffer,
  createErrorResponse,
  wrapError,
  handleFetchError,
} from '../../src/utils/requests.js';

const mockFetch = vi.fn();

/** Builds a minimal fetch Response-like object returning JSON (read via text()). */
function jsonResponse(data: unknown, init: { ok?: boolean; status?: number; statusText?: string } = {}) {
  return {
    ok: init.ok ?? true,
    status: init.status ?? 200,
    statusText: init.statusText ?? 'OK',
    text: async () => (data === undefined || data === null ? '' : JSON.stringify(data)),
  };
}

/** Builds a minimal fetch Response-like object returning binary data. */
function binaryResponse(bytes: Uint8Array, init: { ok?: boolean; status?: number; statusText?: string } = {}) {
  return {
    ok: init.ok ?? true,
    status: init.status ?? 200,
    statusText: init.statusText ?? 'OK',
    arrayBuffer: async () => bytes.buffer,
  };
}

describe('HTTP Request Utilities (fetch)', () => {
  beforeEach(() => {
    process.env.MAGICLANE_API_KEY = 'test-api-key';
    // Pin the default timeout to the 30 s fallback so the fake-timer tests below are
    // deterministic even when a local .env sets HTTP_TIMEOUT_SECONDS.
    delete process.env.HTTP_TIMEOUT_SECONDS;
    mockFetch.mockReset();
    vi.stubGlobal('fetch', mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('fetchApiResponse', () => {
    it('should make a successful POST request', async () => {
      const data = { results: [{ id: 1, name: 'Test' }] };
      mockFetch.mockResolvedValue(jsonResponse(data));

      const result = await fetchApiResponse('https://api.magiclane.net/test', { query: 'test' });

      expect(result).toEqual(data);
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.magiclane.net/test',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'test-api-key',
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify({ query: 'test' }),
        })
      );
    });

    it('should strip a leading BOM before parsing the JSON body', async () => {
      const data = { ok: true, value: 42 };
      // Body begins with a UTF-8 BOM (U+FEFF), which must be stripped before JSON.parse.
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () => String.fromCharCode(0xfeff) + JSON.stringify(data),
      });

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toEqual(data);
    });

    it('should treat an empty response body as an empty object', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () => '   ',
      });

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toEqual({});
    });

    it('should return an error when the API key is not set', async () => {
      delete process.env.MAGICLANE_API_KEY;

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toEqual({ error: 'MAGICLANE_API_KEY not set', status_code: 500 });
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should handle non-ok HTTP responses', async () => {
      mockFetch.mockResolvedValue(jsonResponse(null, { ok: false, status: 500, statusText: 'Internal Server Error' }));

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('HTTP error: 500');
      expect((result as any).status_code).toBe(500);
    });

    it('should handle timeout (AbortError)', async () => {
      const abort = new Error('The operation was aborted');
      abort.name = 'AbortError';
      mockFetch.mockRejectedValue(abort);

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect((result as any).status_code).toBe(408);
      expect((result as any).error).toContain('timed out');
    });

    it('should handle connection failures', async () => {
      mockFetch.mockRejectedValue(new TypeError('fetch failed'));

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect((result as any).status_code).toBe(503);
      expect((result as any).error).toContain('Connection to the server failed');
    });

    it('should handle generic errors', async () => {
      mockFetch.mockRejectedValue(new Error('boom'));

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect((result as any).status_code).toBe(500);
      expect((result as any).error).toContain('Unexpected error: boom');
    });
  });

  describe('fetchGetApiResponse', () => {
    it('should make a successful GET request', async () => {
      const data = { id: 123, status: 'completed' };
      mockFetch.mockResolvedValue(jsonResponse(data));

      const result = await fetchGetApiResponse('https://api.magiclane.net/test/status/123');

      expect(result).toEqual(data);
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.magiclane.net/test/status/123',
        expect.objectContaining({
          method: 'GET',
          headers: expect.objectContaining({ Authorization: 'test-api-key' }),
        })
      );
    });

    it('should return an error when the API key is not set', async () => {
      delete process.env.MAGICLANE_API_KEY;

      const result = await fetchGetApiResponse('https://api.magiclane.net/test');

      expect(result).toEqual({ error: 'MAGICLANE_API_KEY not set', status_code: 500 });
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should handle 404 responses', async () => {
      mockFetch.mockResolvedValue(jsonResponse(null, { ok: false, status: 404, statusText: 'Not Found' }));

      const result = await fetchGetApiResponse('https://api.magiclane.net/test/missing');

      expect((result as any).status_code).toBe(404);
      expect((result as any).error).toContain('404');
    });

    it('should handle connection failures', async () => {
      mockFetch.mockRejectedValue(new TypeError('fetch failed'));

      const result = await fetchGetApiResponse('https://api.magiclane.net/test');

      expect((result as any).status_code).toBe(503);
    });
  });

  describe('fetchImageBuffer', () => {
    it('should return image data as a Uint8Array', async () => {
      const bytes = new TextEncoder().encode('image-data');
      mockFetch.mockResolvedValue(binaryResponse(bytes));

      const result = await fetchImageBuffer('https://render.test.com', { width: 800, height: 600 });

      expect(result).toBeInstanceOf(Uint8Array);
      expect(result).toEqual(new Uint8Array(bytes));
      expect(mockFetch).toHaveBeenCalledWith(
        'https://render.test.com',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ width: 800, height: 600 }),
        })
      );
    });

    it('should return an error when the API key is not set', async () => {
      delete process.env.MAGICLANE_API_KEY;

      const result = await fetchImageBuffer('https://render.test.com', {});

      expect(result).toEqual({ error: 'MAGICLANE_API_KEY not set', status_code: 500 });
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should handle non-ok responses', async () => {
      mockFetch.mockResolvedValue(
        binaryResponse(new Uint8Array(0), { ok: false, status: 400, statusText: 'Bad Request' })
      );

      const result = await fetchImageBuffer('https://render.test.com', {});

      expect((result as any).status_code).toBe(400);
      expect((result as any).error).toContain('400');
    });

    it('should handle connection failures', async () => {
      mockFetch.mockRejectedValue(new TypeError('fetch failed'));

      const result = await fetchImageBuffer('https://render.test.com', {});

      expect((result as any).status_code).toBe(503);
    });
  });

  describe('fetchGetImageBuffer', () => {
    it('should return binary data as a Uint8Array', async () => {
      const bytes = new Uint8Array([0x1f, 0x8b, 0x00, 0x04]);
      mockFetch.mockResolvedValue(binaryResponse(bytes));

      const result = await fetchGetImageBuffer('https://api.magiclane.net/tiles/1/1/0.mvt?authToken=k');

      expect(result).toBeInstanceOf(Uint8Array);
      expect(result).toEqual(bytes);
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.magiclane.net/tiles/1/1/0.mvt?authToken=k',
        expect.objectContaining({ method: 'GET' })
      );
    });

    it('should handle non-ok responses', async () => {
      mockFetch.mockResolvedValue(
        binaryResponse(new Uint8Array(0), { ok: false, status: 403, statusText: 'Forbidden' })
      );

      const result = await fetchGetImageBuffer('https://api.magiclane.net/tiles/10/551/336.mvt');

      expect((result as any).status_code).toBe(403);
      expect((result as any).error).toContain('403');
    });

    it('should handle connection failures via the catch branch', async () => {
      mockFetch.mockRejectedValue(new TypeError('fetch failed'));

      const result = await fetchGetImageBuffer('https://api.magiclane.net/tiles/1/1/0.mvt?authToken=k');

      expect((result as any).status_code).toBe(503);
      expect((result as any).error).toContain('Connection to the server failed');
    });

    it('should map an aborted request to a timeout error', async () => {
      const abort = new Error('aborted');
      abort.name = 'AbortError';
      mockFetch.mockRejectedValue(abort);

      const result = await fetchGetImageBuffer('https://api.magiclane.net/tiles/1/1/0.mvt?authToken=k');

      expect((result as any).status_code).toBe(408);
      expect((result as any).error).toContain('timed out');
    });
  });

  // Exercises the `setTimeout(() => controller.abort())` timeout callbacks. Unlike the
  // tests above (which reject fetch immediately), these let the timer fire so the abort
  // handler actually runs, aborting the request and surfacing a 408 timeout error.
  describe('request timeout aborts the in-flight request', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      // A fetch that never settles on its own; it only rejects once its AbortSignal fires.
      mockFetch.mockImplementation(
        (_url: string, opts: { signal: AbortSignal }) =>
          new Promise((_resolve, reject) => {
            opts.signal.addEventListener('abort', () => {
              const err = new Error('The operation was aborted');
              err.name = 'AbortError';
              reject(err);
            });
          })
      );
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('fetchApiResponse aborts after the (custom) timeout elapses', async () => {
      const promise = fetchApiResponse('https://api.magiclane.net/test', {}, 5000);
      await vi.advanceTimersByTimeAsync(5000);
      const result = await promise;

      expect((result as any).status_code).toBe(408);
      expect((result as any).error).toContain('timed out');
    });

    it('fetchGetApiResponse aborts after the default timeout elapses', async () => {
      const promise = fetchGetApiResponse('https://api.magiclane.net/test/status/1');
      await vi.advanceTimersByTimeAsync(30000);
      const result = await promise;

      expect((result as any).status_code).toBe(408);
      expect((result as any).error).toContain('timed out');
    });

    it('fetchGetImageBuffer aborts after the default timeout elapses', async () => {
      const promise = fetchGetImageBuffer('https://api.magiclane.net/tiles/1/1/0.mvt?authToken=k');
      await vi.advanceTimersByTimeAsync(30000);
      const result = await promise;

      expect((result as any).status_code).toBe(408);
      expect((result as any).error).toContain('timed out');
    });

    it('fetchImageBuffer aborts after the default timeout elapses', async () => {
      const promise = fetchImageBuffer('https://render.test.com', { width: 800 });
      await vi.advanceTimersByTimeAsync(30000);
      const result = await promise;

      expect((result as any).status_code).toBe(408);
      expect((result as any).error).toContain('timed out');
    });

    it('honors HTTP_TIMEOUT_SECONDS for the default timeout', async () => {
      process.env.HTTP_TIMEOUT_SECONDS = '5';
      const promise = fetchGetApiResponse('https://api.magiclane.net/test');
      // 5 s (from the env var), not the 30 s fallback.
      await vi.advanceTimersByTimeAsync(5000);
      const result = await promise;

      expect((result as any).status_code).toBe(408);
      delete process.env.HTTP_TIMEOUT_SECONDS;
    });
  });

  describe('helpers', () => {
    it('createErrorResponse builds a standardized error', () => {
      expect(createErrorResponse('boom', 418)).toEqual({ error: 'boom', status_code: 418 });
    });

    it('wrapError prefixes the original message', () => {
      expect(wrapError('Context', { error: 'root cause', status_code: 400 })).toEqual({
        error: 'Context: root cause',
        status_code: 400,
      });
    });

    it('handleFetchError maps AbortError to 408', () => {
      const abort = new Error('aborted');
      abort.name = 'AbortError';
      expect(handleFetchError(abort)).toEqual({ error: 'Request timed out', status_code: 408 });
    });

    it('handleFetchError maps connection failures to 503', () => {
      expect(handleFetchError(new TypeError('fetch failed'))).toEqual({
        error: 'Connection to the server failed',
        status_code: 503,
      });
    });

    it('handleFetchError stringifies non-Error throws instead of crashing', () => {
      // Anything can be thrown - the non-Error branches must stringify defensively.
      expect(handleFetchError('boom')).toEqual({
        error: 'Unexpected error: boom',
        status_code: 500,
      });
      expect(handleFetchError(null)).toEqual({
        error: 'Unexpected error: null',
        status_code: 500,
      });
      // A non-Error object with an AbortError-shaped name is NOT treated as a timeout.
      expect(handleFetchError({ name: 'AbortError' })).toEqual({
        error: 'Unexpected error: [object Object]',
        status_code: 500,
      });
    });
  });
});
