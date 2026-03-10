/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { isErrorResponse } from '../../src/types/index.js';
import { createErrorResponse, wrapError } from '../../src/utils/requests.js';

describe('Type Utilities', () => {
  describe('isErrorResponse', () => {
    it('should return true for valid error responses', () => {
      const error = { error: 'Test error', status_code: 400 };
      expect(isErrorResponse(error)).toBe(true);
    });

    it('should return false for non-error objects', () => {
      const success = { data: 'success', status: 200 };
      expect(isErrorResponse(success)).toBe(false);
    });

    it('should return false for objects with empty error string', () => {
      const emptyError = { error: '', status_code: 200 };
      expect(isErrorResponse(emptyError)).toBe(false);
    });

    it('should return false for null', () => {
      expect(isErrorResponse(null)).toBe(false);
    });

    it('should return false for undefined', () => {
      expect(isErrorResponse(undefined)).toBe(false);
    });

    it('should return false for primitive values', () => {
      expect(isErrorResponse('error')).toBe(false);
      expect(isErrorResponse(123)).toBe(false);
      expect(isErrorResponse(true)).toBe(false);
    });

    it('should return false for arrays', () => {
      expect(isErrorResponse([{ error: 'test' }])).toBe(false);
    });

    it('should return false when error property is not a string', () => {
      const invalidError = { error: 123, status_code: 400 };
      expect(isErrorResponse(invalidError)).toBe(false);
    });

    it('should handle objects that throw during property access', () => {
      const throwingObject = {
        get error() {
          throw new Error('Property access error');
        },
      };

      expect(isErrorResponse(throwingObject)).toBe(false);
    });

    it('should handle circular references without throwing', () => {
      const circular: any = { error: 'test' };
      circular.self = circular;

      // Should not throw and should return false due to try-catch
      expect(() => isErrorResponse(circular)).not.toThrow();
    });
  });

  describe('createErrorResponse', () => {
    it('should create error response with message and status code', () => {
      const error = createErrorResponse('Test error', 404);

      expect(error).toEqual({
        error: 'Test error',
        status_code: 404,
      });
    });
  });

  describe('wrapError', () => {
    it('should wrap error with context message', () => {
      const originalError = { error: 'Original error', status_code: 400 };
      const wrapped = wrapError('Context message', originalError);

      expect(wrapped).toEqual({
        error: 'Context message: Original error',
        status_code: 400,
      });
    });

    it('should handle error without status_code', () => {
      const originalError = { error: 'Original error' } as any;
      const wrapped = wrapError('Context', originalError);

      expect(wrapped.error).toContain('Context');
      expect(wrapped.error).toContain('Original error');
    });
  });
});
