/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchApiResponse, fetchGetApiResponse, fetchImageBuffer } from '../../src/utils/requests.js';
import * as httpPipelineModule from '../../src/utils/httpPipeline.js';

vi.mock('../../src/utils/httpPipeline.js', () => ({
  httpPipeline: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

describe('HTTP Request Utilities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('fetchApiResponse', () => {
    it('should make successful POST request', async () => {
      const mockData = { results: [{ id: 1, name: 'Test' }] };
      vi.mocked(httpPipelineModule.httpPipeline.post).mockResolvedValue({ data: mockData } as any);

      const result = await fetchApiResponse('https://api.magiclane.net/test', { query: 'test' });

      expect(result).toEqual(mockData);
      expect(httpPipelineModule.httpPipeline.post).toHaveBeenCalledWith(
        'https://api.magiclane.net/test',
        { query: 'test' },
        expect.objectContaining({
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
          }),
          timeout: 40000,
        })
      );
    });

    it('should handle network errors', async () => {
      const networkError = new Error('Network error');
      (networkError as any).isAxiosError = true;
      (networkError as any).request = {};
      vi.mocked(httpPipelineModule.httpPipeline.post).mockRejectedValue(networkError);

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Network error');
      expect((result as any).status_code).toBe(503);
    });

    it('should handle timeout errors', async () => {
      const timeoutError = new Error('Timeout');
      (timeoutError as any).code = 'ECONNABORTED';
      (timeoutError as any).isAxiosError = true;
      vi.mocked(httpPipelineModule.httpPipeline.post).mockRejectedValue(timeoutError);

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('timed out');
      expect((result as any).status_code).toBe(408);
    });

    it('should handle API error responses', async () => {
      const errorResponse = {
        isAxiosError: true,
        response: {
          status: 500,
          statusText: 'Internal Server Error',
          data: { message: 'Internal server error' },
        },
      };
      vi.mocked(httpPipelineModule.httpPipeline.post).mockRejectedValue(errorResponse as any);

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('500');
      expect((result as any).status_code).toBe(500);
    });
  });

  describe('fetchGetApiResponse', () => {
    it('should make successful GET request', async () => {
      const mockData = { id: 123, status: 'completed' };
      vi.mocked(httpPipelineModule.httpPipeline.get).mockResolvedValue({ data: mockData } as any);

      const result = await fetchGetApiResponse('https://api.magiclane.net/test/status/123');

      expect(result).toEqual(mockData);
      expect(httpPipelineModule.httpPipeline.get).toHaveBeenCalledWith(
        'https://api.magiclane.net/test/status/123',
        expect.objectContaining({
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
          }),
          timeout: 40000,
        })
      );
    });

    it('should handle GET request errors', async () => {
      const error = new Error('Not found');
      (error as any).isAxiosError = true;
      (error as any).request = {};
      vi.mocked(httpPipelineModule.httpPipeline.get).mockRejectedValue(error);

      const result = await fetchGetApiResponse('https://api.magiclane.net/test/missing');

      expect(result).toHaveProperty('error');
      expect((result as any).status_code).toBe(503);
    });

    it('should handle 404 errors', async () => {
      const notFoundError = {
        isAxiosError: true,
        response: {
          status: 404,
          statusText: 'Not Found',
          data: { message: 'Resource not found' },
        },
      };
      vi.mocked(httpPipelineModule.httpPipeline.get).mockRejectedValue(notFoundError as any);

      const result = await fetchGetApiResponse('https://api.magiclane.net/test/missing');

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('404');
      expect((result as any).status_code).toBe(404);
    });
  });

  describe('fetchImageBuffer', () => {
    it('should fetch image with arraybuffer response', async () => {
      const mockBuffer = Buffer.from('image-data');
      const mockResponse = { data: mockBuffer };
      vi.mocked(httpPipelineModule.httpPipeline.post).mockResolvedValue(mockResponse as any);

      const result = await fetchImageBuffer('https://render.test.com', { width: 800, height: 600 });

      expect(result).toBeInstanceOf(Uint8Array);
      expect(result).toEqual(new Uint8Array(mockBuffer));
      expect(httpPipelineModule.httpPipeline.post).toHaveBeenCalledWith(
        'https://render.test.com',
        { width: 800, height: 600 },
        expect.objectContaining({
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
          }),
          responseType: 'arraybuffer',
          timeout: 40000,
        })
      );
    });

    it('should handle image fetch errors', async () => {
      const error = new Error('Rendering failed');
      (error as any).isAxiosError = true;
      (error as any).request = {};
      vi.mocked(httpPipelineModule.httpPipeline.post).mockRejectedValue(error);

      const result = await fetchImageBuffer('https://render.test.com', {});

      expect(result).toHaveProperty('error');
      expect((result as any).status_code).toBe(503);
    });

    it('should handle invalid image responses', async () => {
      const errorResponse = {
        isAxiosError: true,
        response: {
          status: 400,
          statusText: 'Bad Request',
          data: 'Invalid parameters',
        },
      };
      vi.mocked(httpPipelineModule.httpPipeline.post).mockRejectedValue(errorResponse as any);

      const result = await fetchImageBuffer('https://render.test.com', {});

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('400');
      expect((result as any).status_code).toBe(400);
    });
  });

  describe('Error handling edge cases', () => {
    it('should handle null responses', async () => {
      vi.mocked(httpPipelineModule.httpPipeline.post).mockResolvedValue({ data: null } as any);

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toBeNull();
    });

    it('should handle malformed error responses', async () => {
      const malformedError = {
        isAxiosError: true,
        response: {
          status: 500,
          statusText: 'Internal Server Error',
          data: undefined,
        },
      };
      vi.mocked(httpPipelineModule.httpPipeline.post).mockRejectedValue(malformedError as any);

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('500');
      expect((result as any).status_code).toBe(500);
    });

    it('should handle ECONNREFUSED errors', async () => {
      const connRefusedError = new Error('Connection refused');
      (connRefusedError as any).code = 'ECONNREFUSED';
      (connRefusedError as any).isAxiosError = true;
      vi.mocked(httpPipelineModule.httpPipeline.post).mockRejectedValue(connRefusedError);

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Connection to the server failed');
      expect((result as any).error).toContain('service may be unavailable');
      expect((result as any).status_code).toBe(503);
    });

    it('should handle request errors without response', async () => {
      const requestError = new Error('Request setup failed');
      (requestError as any).isAxiosError = true;
      (requestError as any).message = 'Request configuration error';
      vi.mocked(httpPipelineModule.httpPipeline.post).mockRejectedValue(requestError);

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Request error');
      expect((result as any).status_code).toBe(500);
    });

    it('should handle non-axios errors', async () => {
      const genericError = new Error('Unknown error type');
      vi.mocked(httpPipelineModule.httpPipeline.post).mockRejectedValue(genericError);

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Unexpected error');
      expect((result as any).status_code).toBe(500);
    });

    it('should truncate long error details', async () => {
      const longData = 'x'.repeat(600);
      const longDataError = {
        isAxiosError: true,
        response: {
          status: 400,
          statusText: 'Bad Request',
          data: longData,
        },
      };
      vi.mocked(httpPipelineModule.httpPipeline.post).mockRejectedValue(longDataError as any);

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toHaveProperty('error');
      expect((result as any).error.length).toBeLessThan(600);
      expect((result as any).error).toContain('...');
      expect((result as any).status_code).toBe(400);
    });

    it('should convert non-string non-object response data via String()', async () => {
      const numericDataError = {
        isAxiosError: true,
        response: {
          status: 422,
          statusText: 'Unprocessable Entity',
          data: 42,
        },
      };
      vi.mocked(httpPipelineModule.httpPipeline.post).mockRejectedValue(numericDataError as any);

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('HTTP 422 Unprocessable Entity: 42');
      expect((result as any).status_code).toBe(422);
    });

    it('should decode Uint8Array response data via TextDecoder', async () => {
      const encoded = new TextEncoder().encode('binary error body');
      const uint8Error = {
        isAxiosError: true,
        response: {
          status: 502,
          statusText: 'Bad Gateway',
          data: encoded,
        },
      };
      vi.mocked(httpPipelineModule.httpPipeline.post).mockRejectedValue(uint8Error as any);

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('binary error body');
      expect((result as any).status_code).toBe(502);
    });

    it('should decode ArrayBuffer response data via TextDecoder', async () => {
      const encoded = new TextEncoder().encode('arraybuffer error body');
      const arrayBufferError = {
        isAxiosError: true,
        response: {
          status: 503,
          statusText: 'Service Unavailable',
          data: encoded.buffer,
        },
      };
      vi.mocked(httpPipelineModule.httpPipeline.post).mockRejectedValue(arrayBufferError as any);

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('arraybuffer error body');
      expect((result as any).status_code).toBe(503);
    });

    it('should use data.error when response object contains an error property', async () => {
      const errorWithErrorKey = {
        isAxiosError: true,
        response: {
          status: 409,
          statusText: 'Conflict',
          data: { error: 'resource already exists', code: 'DUPLICATE' },
        },
      };
      vi.mocked(httpPipelineModule.httpPipeline.post).mockRejectedValue(errorWithErrorKey as any);

      const result = await fetchApiResponse('https://api.magiclane.net/test', {});

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('resource already exists');
      expect((result as any).error).not.toContain('DUPLICATE');
      expect((result as any).status_code).toBe(409);
    });
  });
});
