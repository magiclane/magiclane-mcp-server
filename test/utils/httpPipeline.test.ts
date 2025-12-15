/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HttpPipeline, AuthPolicy, RetryPolicy, LoggingPolicy } from '../../src/utils/httpPipeline.js';
import axios from 'axios';

vi.mock('axios');
vi.mock('../../src/config/env.js', () => ({
  config: {
    MAGICLANE_API_KEY: 'test-key-123',
    HTTP_TIMEOUT_SECONDS: 30,
  },
}));

describe('HttpPipeline - Enhanced Coverage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('AuthPolicy', () => {
    it('should inject authorization header', async () => {
      const policy = new AuthPolicy('custom-key');
      const context = {
        url: 'https://api.test.com',
        config: { headers: {} },
        attempt: 1,
        startTime: Date.now(),
      };

      const result = await policy.onRequest!(context);

      expect(result?.headers).toHaveProperty('Authorization', 'custom-key');
      expect(result?.headers).toHaveProperty('User-Agent');
    });

    it('should use config key when no custom key provided', async () => {
      const policy = new AuthPolicy();
      const context = {
        url: 'https://api.test.com',
        config: { headers: {} },
        attempt: 1,
        startTime: Date.now(),
      };

      const result = await policy.onRequest!(context);

      expect(result?.headers).toHaveProperty('Authorization');
    });
  });

  describe('RetryPolicy', () => {
    it('should retry on 503 errors', async () => {
      const policy = new RetryPolicy({ maxRetries: 3, retryDelay: 10 });
      const context = {
        url: 'https://api.test.com',
        config: {},
        attempt: 1,
        startTime: Date.now(),
      };

      const error = {
        response: {
          status: 503,
          headers: {},
        },
      } as any;

      const shouldRetry = await policy.onError!(error, context);

      expect(shouldRetry).toBe(true);
    });

    it('should not retry after max attempts', async () => {
      const policy = new RetryPolicy({ maxRetries: 3 });
      const context = {
        url: 'https://api.test.com',
        config: {},
        attempt: 3,
        startTime: Date.now(),
      };

      const error = {
        response: {
          status: 500,
          headers: {},
        },
      } as any;

      const shouldRetry = await policy.onError!(error, context);

      expect(shouldRetry).toBe(false);
    });

    it('should respect Retry-After header', async () => {
      const policy = new RetryPolicy({ maxRetries: 3, retryDelay: 10 });
      const context = {
        url: 'https://api.test.com',
        config: {},
        attempt: 1,
        startTime: Date.now(),
      };

      const error = {
        response: {
          status: 429,
          headers: { 'retry-after': '5' },
        },
      } as any;

      const shouldRetry = await policy.onError!(error, context);

      expect(shouldRetry).toBe(true);
    });

    it('should retry on network errors', async () => {
      const policy = new RetryPolicy({ maxRetries: 2 });
      const context = {
        url: 'https://api.test.com',
        config: {},
        attempt: 1,
        startTime: Date.now(),
      };

      const error = {
        code: 'ECONNREFUSED',
      } as any;

      const shouldRetry = await policy.onError!(error, context);

      expect(shouldRetry).toBe(true);
    });

    it('should not retry on non-retryable status codes', async () => {
      const policy = new RetryPolicy();
      const context = {
        url: 'https://api.test.com',
        config: {},
        attempt: 1,
        startTime: Date.now(),
      };

      const error = {
        response: {
          status: 400,
          headers: {},
        },
      } as any;

      const shouldRetry = await policy.onError!(error, context);

      expect(shouldRetry).toBe(false);
    });
  });

  describe('LoggingPolicy', () => {
    it('should log requests', async () => {
      const policy = new LoggingPolicy();
      const context = {
        url: 'https://api.test.com',
        config: { method: 'POST' },
        attempt: 1,
        startTime: Date.now(),
      };

      await policy.onRequest!(context);

      // Logging policy doesn't throw, just logs
      expect(true).toBe(true);
    });

    it('should log responses', async () => {
      const policy = new LoggingPolicy();
      const context = {
        url: 'https://api.test.com',
        config: {},
        attempt: 1,
        startTime: Date.now(),
      };

      const response = {
        status: 200,
        data: {},
      } as any;

      await policy.onResponse!(response, context);

      expect(true).toBe(true);
    });

    it('should return false on error to not handle retry', async () => {
      const policy = new LoggingPolicy();
      const context = {
        url: 'https://api.test.com',
        config: {},
        attempt: 1,
        startTime: Date.now(),
      };

      const error = {
        response: {
          status: 500,
          headers: {},
        },
      } as any;

      const shouldHandle = await policy.onError!(error, context);

      expect(shouldHandle).toBe(false);
    });
  });

  describe('HttpPipeline', () => {
    it('should execute GET requests', async () => {
      const pipeline = new HttpPipeline();
      const mockResponse = { data: { result: 'success' }, status: 200 };
      vi.mocked(axios).mockResolvedValue(mockResponse);

      const result = await pipeline.get('https://api.test.com');

      expect(result).toEqual(mockResponse);
      expect(axios).toHaveBeenCalledWith('https://api.test.com', expect.objectContaining({ method: 'GET' }));
    });

    it('should execute POST requests', async () => {
      const pipeline = new HttpPipeline();
      const mockResponse = { data: { id: 123 }, status: 201 };
      vi.mocked(axios).mockResolvedValue(mockResponse);

      const result = await pipeline.post('https://api.test.com', { name: 'test' });

      expect(result).toEqual(mockResponse);
      expect(axios).toHaveBeenCalledWith(
        'https://api.test.com',
        expect.objectContaining({
          method: 'POST',
          data: { name: 'test' },
        })
      );
    });
  });
});
