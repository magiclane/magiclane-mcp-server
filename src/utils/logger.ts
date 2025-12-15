/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Logger utility for the MCP server
 * All output goes to stderr to keep stdout clean for JSON-RPC protocol
 */

export const logger = {
  info: (msg: string): void => {
    const timestamp = new Date().toISOString();
    console.error(`[${timestamp}] [INFO]: ${msg}`);
  },

  error: (msg: string): void => {
    const timestamp = new Date().toISOString();
    console.error(`[${timestamp}] [ERROR]: ${msg}`);
  },

  warn: (msg: string): void => {
    const timestamp = new Date().toISOString();
    console.error(`[${timestamp}] [WARN]: ${msg}`);
  },

  debug: (msg: string): void => {
    const timestamp = new Date().toISOString();
    console.error(`[${timestamp}] [DEBUG]: ${msg}`);
  },
};
