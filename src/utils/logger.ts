/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Logger utility for the MCP server.
 *
 * All output goes to stderr to keep stdout clean for JSON-RPC protocol communication.
 * Includes timestamp formatting for all log levels: info, error, warn, and debug.
 */

export const logger = {
  /**
   * Logs an informational message to stderr.
   *
   * Use for general operational messages, successful operations, and status updates.
   *
   * @param {string} msg - The informational message to log
   */
  info: (msg: string): void => {
    const timestamp = new Date().toISOString();
    console.error(`[${timestamp}] [INFO]: ${msg}`);
  },

  /**
   * Logs an error message to stderr.
   *
   * Use for error conditions, exceptions, and failure scenarios that require attention.
   *
   * @param {string} msg - The error message to log
   */
  error: (msg: string): void => {
    const timestamp = new Date().toISOString();
    console.error(`[${timestamp}] [ERROR]: ${msg}`);
  },

  /**
   * Logs a warning message to stderr.
   *
   * Use for potentially problematic situations that don't prevent operation
   * but should be noted (e.g., deprecated features, fallback behavior).
   *
   * @param {string} msg - The warning message to log
   */
  warn: (msg: string): void => {
    const timestamp = new Date().toISOString();
    console.error(`[${timestamp}] [WARN]: ${msg}`);
  },

  /**
   * Logs a debug message to stderr.
   *
   * Use for detailed diagnostic information helpful during development
   * and troubleshooting.
   *
   * @param {string} msg - The debug message to log
   */
  debug: (msg: string): void => {
    const timestamp = new Date().toISOString();
    console.error(`[${timestamp}] [DEBUG]: ${msg}`);
  },
};
