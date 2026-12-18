/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Logger utility for the MCP server.
 *
 * All output goes to stderr to keep stdout clean for JSON-RPC protocol communication.
 * Includes timestamp formatting for all log levels: info, error, warn, and debug.
 *
 * Non-error logs (info, warn, debug) are gated behind the `VERBOSE` environment
 * variable and only printed when it is enabled ("true"/"1"/"yes"/"on",
 * case-insensitive). Errors and notices are always printed regardless of `VERBOSE`.
 */

const getTimestamp = (): string => new Date().toISOString();

/**
 * Whether verbose (non-error) logging is enabled.
 *
 * Read from `process.env.VERBOSE` on each call so the flag can be toggled at
 * runtime (e.g. in tests) without needing to reimport the module. Defaults to
 * false when unset or set to any value other than "true"/"1"/"yes"/"on".
 */
const isVerbose = (): boolean => /^(true|1|yes|on)$/i.test(process.env.VERBOSE ?? '');

export const logger = {
  /**
   * Logs an informational message to stderr (only when `VERBOSE` is enabled).
   *
   * Use for general operational messages, successful operations, and status updates.
   *
   * @param {string} msg - The informational message to log
   */
  info: (msg: string): void => {
    if (isVerbose()) console.error(`[${getTimestamp()}] [INFO]: ${msg}`);
  },

  /**
   * Logs an error message to stderr. Always printed, regardless of `VERBOSE`.
   *
   * Use for error conditions, exceptions, and failure scenarios that require attention.
   *
   * @param {string} msg - The error message to log
   */
  error: (msg: string): void => {
    console.error(`[${getTimestamp()}] [ERROR]: ${msg}`);
  },

  /**
   * Logs a warning message to stderr (only when `VERBOSE` is enabled).
   *
   * Use for potentially problematic situations that don't prevent operation
   * but should be noted (e.g., deprecated features, fallback behavior).
   *
   * @param {string} msg - The warning message to log
   */
  warn: (msg: string): void => {
    if (isVerbose()) console.error(`[${getTimestamp()}] [WARN]: ${msg}`);
  },

  /**
   * Logs a warning to stderr whatever `VERBOSE` says.
   *
   * Use for the few warnings an operator must see even with quiet logs, such as a server
   * reachable from other machines.
   *
   * @param {string} msg - The warning message to log
   */
  notice: (msg: string): void => {
    console.error(`[${getTimestamp()}] [WARN]: ${msg}`);
  },

  /**
   * Logs a debug message to stderr (only when `VERBOSE` is enabled).
   *
   * Use for detailed diagnostic information helpful during development
   * and troubleshooting.
   *
   * @param {string} msg - The debug message to log
   */
  debug: (msg: string): void => {
    if (isVerbose()) console.error(`[${getTimestamp()}] [DEBUG]: ${msg}`);
  },
};
