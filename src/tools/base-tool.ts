/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ToolAnnotations, CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import type { ZodType } from 'zod';
import type { z } from 'zod';

/**
 * Abstract base class for all MCP tools.
 *
 * Provides a consistent structure and error handling pattern for tool implementations.
 * All tools inherit from this class to ensure uniform behavior, validation, and error
 * responses across the MCP server.
 *
 * @template InputSchema - Zod schema type for input validation
 * @template OutputSchema - Zod schema type for output validation (optional)
 */
export abstract class BaseTool<InputSchema extends ZodType, OutputSchema extends ZodType = ZodType> {
  /** Unique tool identifier used for MCP protocol registration */
  abstract readonly name: string;

  /** Human-readable tool description for AI agents to understand tool purpose */
  abstract readonly description: string;

  /** Tool metadata annotations (title, visibility, etc.) */
  abstract readonly annotations: ToolAnnotations;

  /** Zod schema for runtime input validation and type inference */
  readonly inputSchema: InputSchema;

  /** Optional Zod schema for runtime output validation */
  readonly outputSchema?: OutputSchema;

  /** Reference to the MCP server instance */
  protected server: McpServer | null = null;

  constructor(params: { inputSchema: InputSchema; outputSchema?: OutputSchema }) {
    this.inputSchema = params.inputSchema;
    this.outputSchema = params.outputSchema;
  }

  /**
   * Installs the tool to the given MCP server.
   *
   * Registers the tool with the server and stores a reference for logging.
   * Automatically extracts the Zod schema shape for the MCP protocol.
   *
   * @param {McpServer} server - MCP server instance to register with
   * @returns {RegisteredTool} The registered tool instance
   */
  installTo(server: McpServer): RegisteredTool {
    this.server = server;

    const config: {
      title?: string;
      description?: string;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      inputSchema?: any;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      outputSchema?: any;
      annotations?: ToolAnnotations;
    } = {
      title: this.annotations.title,
      description: this.description,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      inputSchema: (this.inputSchema as unknown as z.ZodObject<any>).shape,
      annotations: this.annotations,
    };

    // Pass the schema itself, not its shape, so object options (e.g. strict / strip) are kept.
    if (this.outputSchema) {
      config.outputSchema = this.outputSchema;
    }

    return server.registerTool(
      this.name,
      config,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async (args: any, extra: any) => {
        try {
          return await this.run(args, extra);
        } catch (error) {
          // Log the real message for operators, but return a generic message to the
          // client so internal details (paths, stack fragments) never leak.
          this.log('error', error instanceof Error ? error.message : 'Unknown error occurred');
          return this.errorResponse({
            error: `${this.name} failed due to an unexpected internal error`,
            status_code: 500,
          });
        }
      }
    );
  }

  /**
   * Tool logic to be implemented by subclasses.
   *
   * Implement this method to define tool-specific behavior. Input is automatically
   * validated against the inputSchema before execution.
   *
   * @param {unknown} rawInput - Raw input parameters (will be validated by MCP)
   * @param {RequestHandlerExtra} extra - Optional request metadata and context
   * @returns {Promise<CallToolResult>} Promise resolving to tool execution result
   */
  abstract run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult>;

  /**
   * Helper method to send logging messages.
   *
   * Sends structured log messages to the MCP client for debugging and monitoring.
   * Messages are logged at different severity levels (debug, info, warning, error).
   *
   * @param {string} level - Log severity level
   * @param {unknown} data - Log message or structured data
   */
  protected log(level: 'debug' | 'info' | 'warning' | 'error', data: unknown): void {
    if (this.server?.server) {
      void this.server.server.sendLoggingMessage({ level, data });
    }
  }

  /**
   * Validates output data against the output schema with graceful fallback.
   *
   * If validation fails, logs a warning and returns the raw data instead of throwing
   * an error. This ensures tools remain functional even with schema mismatches.
   *
   * @param {unknown} rawData - The raw data to validate
   * @returns {T} The validated data, or raw data if validation fails
   */
  protected validateOutput<T>(rawData: unknown): T {
    if (!this.outputSchema) {
      return rawData as T;
    }

    try {
      return this.outputSchema.parse(rawData) as T;
    } catch (validationError) {
      this.log(
        'warning',
        `${this.name}: Output schema validation failed: ${validationError instanceof Error ? validationError.message : 'Unknown validation error'}`
      );
      // Graceful fallback to raw data
      return rawData as T;
    }
  }

  /**
   * Helper to create a text response.
   *
   * Formats data as JSON text content for the MCP protocol. Use this for
   * most tool responses that return structured data.
   *
   * @param {unknown} data - Data to serialize as JSON (will be stringified)
   * @returns {CallToolResult} CallToolResult with text content type
   */
  protected textResponse(data: unknown): CallToolResult {
    return {
      content: [{ type: 'text', text: JSON.stringify(data) }],
    };
  }

  /**
   * Helper to create a response for a tool that declares an output schema.
   *
   * Returns the data as `structuredContent`, parsed through the output schema so fields the
   * schema does not declare are dropped (the published schema forbids them), together with a
   * JSON text block for clients that read only text.
   *
   * @param {z.infer<OutputSchema>} structured - Data matching the tool's output schema
   * @param {unknown} text - Data to serialize as the text block (default: the structured data)
   * @returns {CallToolResult} CallToolResult with text content and structured content
   */
  protected structuredResponse(structured: z.infer<OutputSchema>, text: unknown = structured): CallToolResult {
    return { ...this.textResponse(text), structuredContent: this.validateOutput(structured) };
  }

  /**
   * Helper to create an error response.
   *
   * Serializes the error payload as JSON text (same shape the services return) and
   * marks the result with `isError: true`, so MCP hosts and models can distinguish a
   * failed call from a successful one instead of parsing the body.
   *
   * @param {unknown} error - Error payload (typically an ErrorResponse-shaped object)
   * @returns {CallToolResult} CallToolResult flagged as an error
   */
  protected errorResponse(error: unknown): CallToolResult {
    return {
      content: [{ type: 'text', text: JSON.stringify(error) }],
      isError: true,
    };
  }

  /**
   * Helper to create an image response.
   *
   * Encodes binary image data as base64 for the MCP protocol. Use this for
   * tools that return visual content like maps or charts.
   *
   * @param {Uint8Array} buffer - Binary image data (typically from API responses)
   * @param {string} mimeType - MIME type of the image (default: 'image/png')
   * @returns {CallToolResult} CallToolResult with image content type and base64-encoded data
   */
  protected imageResponse(buffer: Uint8Array, mimeType: string = 'image/png'): CallToolResult {
    const base64Image = Buffer.from(buffer).toString('base64');
    return {
      content: [{ type: 'image', data: base64Image, mimeType }],
    };
  }

  /**
   * Helper to create a combined image + text response.
   *
   * Returns the rendered image (base64-encoded) alongside a JSON text block
   * carrying the structured data behind it (e.g. route/round-trip/isochrone
   * details). Use this for rendering tools so a single call yields both the
   * visual and its accompanying data, avoiding a separate tool call just to
   * obtain the numeric details.
   *
   * @param {Uint8Array} buffer - Binary image data (typically from API responses)
   * @param {unknown} data - Structured data to serialize as JSON text (will be stringified)
   * @param {string} mimeType - MIME type of the image (default: 'image/png')
   * @returns {CallToolResult} CallToolResult with image and text content blocks
   */
  protected imageWithTextResponse(buffer: Uint8Array, data: unknown, mimeType: string = 'image/png'): CallToolResult {
    const base64Image = Buffer.from(buffer).toString('base64');
    return {
      content: [
        { type: 'image', data: base64Image, mimeType },
        { type: 'text', text: JSON.stringify(data) },
      ],
    };
  }
}
