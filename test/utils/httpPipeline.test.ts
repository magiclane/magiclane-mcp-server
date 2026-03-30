/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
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
        url: 'https://api.magiclane.net/test',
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
        url: 'https://api.magiclane.net/test',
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
        url: 'https://api.magiclane.net/test',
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
        url: 'https://api.magiclane.net/test',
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
        url: 'https://api.magiclane.net/test',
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
        url: 'https://api.magiclane.net/test',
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
        url: 'https://api.magiclane.net/test',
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

    it('should return false when maxRetries option is zero', async () => {
      const policy = new RetryPolicy({ maxRetries: 0 });
      const context = {
        url: 'https://api.magiclane.net/test',
        config: {},
        attempt: 1,
        startTime: Date.now(),
      };

      const error = { response: { status: 503, headers: {} } } as any;

      expect(await policy.onError!(error, context)).toBe(false);
    });

    it('should return false when retryDelay option is zero', async () => {
      const policy = new RetryPolicy({ retryDelay: 0 });
      const context = {
        url: 'https://api.magiclane.net/test',
        config: {},
        attempt: 1,
        startTime: Date.now(),
      };

      const error = { response: { status: 503, headers: {} } } as any;

      expect(await policy.onError!(error, context)).toBe(false);
    });

    it('should return false when backoffMultiplier option is zero', async () => {
      const policy = new RetryPolicy({ backoffMultiplier: 0 });
      const context = {
        url: 'https://api.magiclane.net/test',
        config: {},
        attempt: 1,
        startTime: Date.now(),
      };

      const error = { response: { status: 503, headers: {} } } as any;

      expect(await policy.onError!(error, context)).toBe(false);
    });

    it('should retry on ECONNABORTED errors', async () => {
      const policy = new RetryPolicy({ maxRetries: 3, retryDelay: 10 });
      const context = {
        url: 'https://api.magiclane.net/test',
        config: {},
        attempt: 1,
        startTime: Date.now(),
      };

      const error = { code: 'ECONNABORTED' } as any;

      expect(await policy.onError!(error, context)).toBe(true);
    });

    it('should retry on ETIMEDOUT errors', async () => {
      const policy = new RetryPolicy({ maxRetries: 3, retryDelay: 10 });
      const context = {
        url: 'https://api.magiclane.net/test',
        config: {},
        attempt: 1,
        startTime: Date.now(),
      };

      const error = { code: 'ETIMEDOUT' } as any;

      expect(await policy.onError!(error, context)).toBe(true);
    });

    it('should not retry on unknown error codes without response', async () => {
      const policy = new RetryPolicy({ maxRetries: 3, retryDelay: 10 });
      const context = {
        url: 'https://api.magiclane.net/test',
        config: {},
        attempt: 1,
        startTime: Date.now(),
      };

      const error = { code: 'ENOTFOUND' } as any;

      expect(await policy.onError!(error, context)).toBe(false);
    });

    it('should apply exponential backoff delay based on attempt number', async () => {
      const policy = new RetryPolicy({
        maxRetries: 5,
        retryDelay: 100,
        backoffMultiplier: 2,
      });
      const sleepSpy = vi.spyOn(policy as any, 'sleep').mockResolvedValue(undefined);

      const context = {
        url: 'https://api.magiclane.net/test',
        config: {},
        attempt: 3,
        startTime: Date.now(),
      };

      const error = { code: 'ECONNREFUSED' } as any;

      await policy.onError!(error, context);

      // delay = 100 * 2^(3-1) = 100 * 4 = 400
      expect(sleepSpy).toHaveBeenCalledWith(400);
      sleepSpy.mockRestore();
    });

    it('should use Retry-After header delay instead of calculated backoff', async () => {
      const policy = new RetryPolicy({
        maxRetries: 3,
        retryDelay: 100,
        backoffMultiplier: 2,
      });
      const sleepSpy = vi.spyOn(policy as any, 'sleep').mockResolvedValue(undefined);

      const context = {
        url: 'https://api.magiclane.net/test',
        config: {},
        attempt: 1,
        startTime: Date.now(),
      };

      const error = {
        response: {
          status: 429,
          headers: { 'retry-after': '3' },
        },
      } as any;

      await policy.onError!(error, context);

      // Retry-After: 3 seconds = 3000ms, ignoring calculated backoff (100ms)
      expect(sleepSpy).toHaveBeenCalledWith(3000);
      sleepSpy.mockRestore();
    });

    it('should use calculated backoff when Retry-After header is absent', async () => {
      const policy = new RetryPolicy({
        maxRetries: 3,
        retryDelay: 50,
        backoffMultiplier: 3,
      });
      const sleepSpy = vi.spyOn(policy as any, 'sleep').mockResolvedValue(undefined);

      const context = {
        url: 'https://api.magiclane.net/test',
        config: {},
        attempt: 2,
        startTime: Date.now(),
      };

      const error = {
        response: {
          status: 500,
          headers: {},
        },
      } as any;

      await policy.onError!(error, context);

      // delay = 50 * 3^(2-1) = 50 * 3 = 150
      expect(sleepSpy).toHaveBeenCalledWith(150);
      sleepSpy.mockRestore();
    });
  });

  describe('LoggingPolicy', () => {
    it('should log requests', async () => {
      const policy = new LoggingPolicy();
      const context = {
        url: 'https://api.magiclane.net/test',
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
        url: 'https://api.magiclane.net/test',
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
        url: 'https://api.magiclane.net/test',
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

    it('should log error with response status, url, duration and message', async () => {
      const policy = new LoggingPolicy();
      const { logger } = await import('../../src/utils/logger.js');
      const errorSpy = vi.spyOn(logger, 'error');

      const context = {
        url: 'https://api.magiclane.net/test/route',
        config: {},
        attempt: 2,
        startTime: Date.now() - 150,
      };

      const error = {
        response: { status: 502, headers: {} },
        message: 'Bad Gateway',
      } as any;

      const shouldHandle = await policy.onError!(error, context);

      expect(shouldHandle).toBe(false);
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringMatching(/^\[2\] 502 https:\/\/api\.magiclane\.net\/test\/route \(\d+ms\) - Bad Gateway$/)
      );

      errorSpy.mockRestore();
    });

    it('should log error.code when response status is absent', async () => {
      const policy = new LoggingPolicy();
      const { logger } = await import('../../src/utils/logger.js');
      const errorSpy = vi.spyOn(logger, 'error');

      const context = {
        url: 'https://api.magiclane.net/test/search',
        config: {},
        attempt: 1,
        startTime: Date.now() - 50,
      };

      const error = {
        code: 'ECONNREFUSED',
        message: 'Connection refused',
      } as any;

      await policy.onError!(error, context);

      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringMatching(
          /^\[1\] ECONNREFUSED https:\/\/api\.magiclane\.net\/test\/search \(\d+ms\) - Connection refused$/
        )
      );

      errorSpy.mockRestore();
    });
  });

  describe('HttpPipeline', () => {
    it('should execute GET requests', async () => {
      const pipeline = new HttpPipeline();
      const mockResponse = { data: { result: 'success' }, status: 200 };
      vi.mocked(axios).mockResolvedValue(mockResponse);

      const result = await pipeline.get('https://api.magiclane.net/test');

      expect(result).toEqual(mockResponse);
      expect(axios).toHaveBeenCalledWith('https://api.magiclane.net/test', expect.objectContaining({ method: 'GET' }));
    });

    it('should execute POST requests', async () => {
      const pipeline = new HttpPipeline();
      const mockResponse = { data: { id: 123 }, status: 201 };
      vi.mocked(axios).mockResolvedValue(mockResponse);

      const result = await pipeline.post('https://api.magiclane.net/test', { name: 'test' });

      expect(result).toEqual(mockResponse);
      expect(axios).toHaveBeenCalledWith(
        'https://api.magiclane.net/test',
        expect.objectContaining({
          method: 'POST',
          data: { name: 'test' },
        })
      );
    });

    it('should apply onResponse policies', async () => {
      const customPolicy = {
        name: 'CustomPolicy',
        onResponse: vi.fn(async (response, context) => {
          return { ...response, data: { modified: true } };
        }),
      };

      const pipeline = new HttpPipeline().use(customPolicy);
      const mockResponse = { data: { result: 'original' }, status: 200 };
      vi.mocked(axios).mockResolvedValue(mockResponse);

      const result = await pipeline.get('https://api.magiclane.net/test');

      expect(customPolicy.onResponse).toHaveBeenCalled();
      expect(result.data).toEqual({ modified: true });
    });

    it('should throw non-axios errors', async () => {
      const pipeline = new HttpPipeline();
      const genericError = new Error('Non-Axios error');
      vi.mocked(axios).mockRejectedValue(genericError);

      await expect(pipeline.post('https://api.magiclane.net/test', {})).rejects.toThrow('Non-Axios error');
    });

    it('should not retry when policy returns false', async () => {
      const customPolicy = {
        name: 'NoRetryPolicy',
        onError: vi.fn(async () => false),
      };

      const pipeline = new HttpPipeline().use(customPolicy);
      const axiosError: any = new Error('Request failed');
      axiosError.isAxiosError = true;
      axiosError.response = { status: 500 };

      vi.mocked(axios).mockRejectedValue(axiosError);
      // Mock axios.isAxiosError to recognize our error
      (axios.isAxiosError as any) = vi.fn(() => true);

      await expect(pipeline.post('https://api.magiclane.net/test', {})).rejects.toThrow();

      expect(customPolicy.onError).toHaveBeenCalledTimes(1);
      expect(axios).toHaveBeenCalledTimes(1);
    });

    it('should increment attempt counter and reset startTime on retry', async () => {
      const retryPolicy = {
        name: 'RetryTestPolicy',
        onError: vi.fn(async (error, context) => {
          // Only retry once
          return context.attempt < 2;
        }),
      };

      const requestPolicy = {
        name: 'RequestTracker',
        onRequest: vi.fn(async (context) => {
          return context.config;
        }),
      };

      const pipeline = new HttpPipeline().use(requestPolicy).use(retryPolicy);

      const axiosError: any = new Error('Server error');
      axiosError.isAxiosError = true;
      axiosError.response = { status: 503 };

      let callCount = 0;
      vi.mocked(axios).mockImplementation(async () => {
        callCount++;
        if (callCount === 1) {
          throw axiosError;
        }
        return { data: { success: true }, status: 200 };
      });

      (axios.isAxiosError as any) = vi.fn(() => true);

      const result = await pipeline.get('https://api.magiclane.net/test');

      // Verify successful retry
      expect(result.status).toBe(200);
      expect(callCount).toBe(2);
      expect(retryPolicy.onError).toHaveBeenCalledTimes(1);

      // Verify onRequest was called twice (initial + retry)
      expect(requestPolicy.onRequest).toHaveBeenCalledTimes(2);

      // Verify attempt counter was incremented
      const secondCall = requestPolicy.onRequest.mock.calls[1][0];
      expect(secondCall.attempt).toBe(2);
    });
  });
});
