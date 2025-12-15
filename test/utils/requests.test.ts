/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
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

      const result = await fetchApiResponse('https://api.test.com', { query: 'test' });

      expect(result).toEqual(mockData);
      expect(httpPipelineModule.httpPipeline.post).toHaveBeenCalledWith(
        'https://api.test.com',
        { query: 'test' },
        expect.objectContaining({
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
          }),
          timeout: 30000,
        })
      );
    });

    it('should handle network errors', async () => {
      const networkError = new Error('Network error');
      (networkError as any).isAxiosError = true;
      (networkError as any).request = {};
      vi.mocked(httpPipelineModule.httpPipeline.post).mockRejectedValue(networkError);

      const result = await fetchApiResponse('https://api.test.com', {});

      expect(result).toHaveProperty('error');
      if ('error' in result) {
        expect(result.error).toContain('Network error');
      }
    });

    it('should handle timeout errors', async () => {
      const timeoutError = new Error('Timeout');
      (timeoutError as any).code = 'ECONNABORTED';
      (timeoutError as any).isAxiosError = true;
      vi.mocked(httpPipelineModule.httpPipeline.post).mockRejectedValue(timeoutError);

      const result = await fetchApiResponse('https://api.test.com', {});

      expect(result).toHaveProperty('error');
      if ('error' in result) {
        expect(result.error).toContain('timed out');
      }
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

      const result = await fetchApiResponse('https://api.test.com', {});

      expect(result).toHaveProperty('error');
      if ('error' in result) {
        expect(result.error).toContain('500');
      }
    });
  });

  describe('fetchGetApiResponse', () => {
    it('should make successful GET request', async () => {
      const mockData = { id: 123, status: 'completed' };
      vi.mocked(httpPipelineModule.httpPipeline.get).mockResolvedValue({ data: mockData } as any);

      const result = await fetchGetApiResponse('https://api.test.com/status/123');

      expect(result).toEqual(mockData);
      expect(httpPipelineModule.httpPipeline.get).toHaveBeenCalledWith(
        'https://api.test.com/status/123',
        expect.objectContaining({
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
          }),
          timeout: 30000,
        })
      );
    });

    it('should handle GET request errors', async () => {
      const error = new Error('Not found');
      (error as any).isAxiosError = true;
      (error as any).request = {};
      vi.mocked(httpPipelineModule.httpPipeline.get).mockRejectedValue(error);

      const result = await fetchGetApiResponse('https://api.test.com/missing');

      expect(result).toHaveProperty('error');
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

      const result = await fetchGetApiResponse('https://api.test.com/missing');

      expect(result).toHaveProperty('error');
      if ('error' in result) {
        expect(result.error).toContain('404');
      }
    });
  });

  describe('fetchImageBuffer', () => {
    it('should fetch image with arraybuffer response', async () => {
      const mockBuffer = Buffer.from('image-data');
      const mockResponse = {
        data: mockBuffer,
        status: 200,
        headers: { 'content-type': 'image/jpeg' },
      };
      vi.mocked(httpPipelineModule.httpPipeline.post).mockResolvedValue(mockResponse as any);

      const result = await fetchImageBuffer('https://render.test.com', { width: 800, height: 600 });

      expect(result).toEqual(mockResponse);
      expect(httpPipelineModule.httpPipeline.post).toHaveBeenCalledWith(
        'https://render.test.com',
        { width: 800, height: 600 },
        expect.objectContaining({
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
          }),
          responseType: 'arraybuffer',
          timeout: 30000,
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
      if ('error' in result) {
        expect(result.error).toContain('400');
      }
    });
  });

  describe('Error handling edge cases', () => {
    it('should handle null responses', async () => {
      vi.mocked(httpPipelineModule.httpPipeline.post).mockResolvedValue({ data: null } as any);

      const result = await fetchApiResponse('https://api.test.com', {});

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

      const result = await fetchApiResponse('https://api.test.com', {});

      expect(result).toHaveProperty('error');
      if ('error' in result) {
        expect(result.error).toContain('500');
      }
    });
  });
});
