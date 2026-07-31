/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { logger } from '../../src/utils/logger.js';

describe('logger (VERBOSE gating)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  const originalVerbose = process.env.VERBOSE;

  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
    if (originalVerbose === undefined) {
      delete process.env.VERBOSE;
    } else {
      process.env.VERBOSE = originalVerbose;
    }
  });

  describe('when VERBOSE is disabled', () => {
    beforeEach(() => {
      delete process.env.VERBOSE;
    });

    it('should suppress info, warn, and debug logs', () => {
      logger.info('info message');
      logger.warn('warn message');
      logger.debug('debug message');

      expect(errorSpy).not.toHaveBeenCalled();
    });

    it('should always print error logs', () => {
      logger.error('boom');

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(errorSpy.mock.calls[0][0]).toContain('[ERROR]: boom');
    });

    it('should treat the literal string "false" as disabled', () => {
      process.env.VERBOSE = 'false';

      logger.info('info message');

      expect(errorSpy).not.toHaveBeenCalled();
    });
  });

  describe('when VERBOSE is enabled', () => {
    it.each(['true', 'TRUE', '1', 'yes', 'on'])('should print all levels when VERBOSE=%s', (value) => {
      process.env.VERBOSE = value;

      logger.info('info message');
      logger.warn('warn message');
      logger.debug('debug message');
      logger.error('error message');

      expect(errorSpy).toHaveBeenCalledTimes(4);
      const output = errorSpy.mock.calls.map((c: unknown[]) => c[0]).join('\n');
      expect(output).toContain('[INFO]: info message');
      expect(output).toContain('[WARN]: warn message');
      expect(output).toContain('[DEBUG]: debug message');
      expect(output).toContain('[ERROR]: error message');
    });
  });
});
