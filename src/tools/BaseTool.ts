/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { z } from 'zod';
import { logger } from '../utils/logger.js';

/**
 * Tool execution result containing content response
 */
export type ToolResult = {
  content: Array<{ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }>;
};

/**
 * Abstract base class for all MCP tools
 * Enforces consistent structure and error handling across tools
 *
 * @template TSchema - Zod schema type
 */
export abstract class BaseTool<TSchema extends z.ZodTypeAny> {
  /** Unique tool identifier */
  abstract readonly name: string;

  /** Tool description for AI agents */
  abstract readonly description: string;

  /** Zod schema for input validation */
  abstract readonly schema: TSchema;

  /**
   * Execute the tool logic
   * @param input - Validated input parameters
   * @returns Tool execution result
   */
  protected abstract execute(input: z.infer<TSchema>): Promise<ToolResult>;

  /**
   * Register this tool with the MCP server
   * Wraps execution in try/catch for consistent error handling
   *
   * @param server - MCP server instance
   */
  register(server: McpServer): void {
    server.tool(this.name, this.description, (this.schema as any).shape, async (input: z.infer<TSchema>) => {
      try {
        logger.info(`Executing tool: ${this.name}`);
        const result = await this.execute(input);
        logger.info(`Tool ${this.name} completed successfully`);
        return result;
      } catch (error) {
        logger.error(`Error in tool ${this.name}: ${error}`);
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                error: error instanceof Error ? error.message : 'Unknown error occurred',
              }),
            },
          ],
        };
      }
    });
  }

  /**
   * Helper to create text response
   */
  protected textResponse(data: unknown): ToolResult {
    return {
      content: [{ type: 'text', text: JSON.stringify(data) }],
    };
  }

  /**
   * Helper to create image response
   */
  protected imageResponse(buffer: Uint8Array, mimeType: string = 'image/png'): ToolResult {
    // Convert Uint8Array to base64
    const base64Image = Buffer.from(buffer).toString('base64');
    return {
      content: [{ type: 'image', data: base64Image, mimeType }],
    };
  }
}
