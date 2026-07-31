/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BaseTool } from '../../src/tools/base-tool.js';
import { z } from 'zod';
import type { McpServer, RegisteredTool } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';

// Create a concrete test implementation of BaseTool
const TestSchema = z.object({
  message: z.string(),
  count: z.number(),
});

class TestTool extends BaseTool<typeof TestSchema> {
  readonly name = 'test-tool';
  readonly description = 'A test tool for unit testing';
  readonly annotations = {
    title: 'Test Tool',
  };

  constructor() {
    super({ inputSchema: TestSchema });
  }

  async run(
    rawInput: unknown,

    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as z.infer<typeof TestSchema>;
    if (input.message === 'error') {
      throw new Error('Test error');
    }
    if (input.message === 'image') {
      return this.imageResponse(new Uint8Array([1, 2, 3, 4]));
    }
    return this.textResponse({ result: `Received: ${input.message} (${input.count})` });
  }
}

describe('BaseTool', () => {
  let testTool: TestTool;
  let mockServer: McpServer;

  beforeEach(() => {
    testTool = new TestTool();
    mockServer = {
      registerTool: vi.fn().mockReturnValue({} as RegisteredTool),
      server: {
        sendLoggingMessage: vi.fn(),
      },
    } as any;
    vi.clearAllMocks();
  });

  describe('Tool Registration', () => {
    it('should install tool to MCP server', () => {
      testTool.installTo(mockServer);

      expect(mockServer.registerTool).toHaveBeenCalledWith(
        'test-tool',
        expect.objectContaining({
          title: 'Test Tool',
          description: 'A test tool for unit testing',
          inputSchema: expect.any(Object),
        }),
        expect.any(Function)
      );
    });

    it('should handle tool execution through registered handler', async () => {
      testTool.installTo(mockServer);

      const registeredHandler = vi.mocked(mockServer.registerTool).mock.calls[0][2] as any;
      const result = await registeredHandler({ message: 'hello', count: 5 });

      expect(result).toEqual({
        content: [{ type: 'text', text: JSON.stringify({ result: 'Received: hello (5)' }) }],
      });
    });

    it('should catch execution errors and return a generic, isError-flagged result', async () => {
      testTool.installTo(mockServer);

      const registeredHandler = vi.mocked(mockServer.registerTool).mock.calls[0][2] as any;
      const result = await registeredHandler({ message: 'error', count: 1 });

      expect(result).toHaveProperty('content');
      expect(result.content[0]).toHaveProperty('type', 'text');
      expect(result.isError).toBe(true);
      // The internal message ("Test error") must NOT leak to the client.
      expect(result.content[0].text).not.toContain('Test error');
      expect(result.content[0].text).toContain('unexpected internal error');
    });

    it('should not leak Error messages thrown by run()', async () => {
      const errorTool = new TestTool();
      vi.spyOn(errorTool as any, 'run').mockRejectedValue(new Error('Standard Error'));

      errorTool.installTo(mockServer);
      const handler = vi.mocked(mockServer.registerTool).mock.calls[0][2] as any;

      const result = await handler({ message: 'test', count: 1 });

      expect(result.isError).toBe(true);
      const errorData = JSON.parse(result.content[0].text);
      expect(errorData.error).toBe('test-tool failed due to an unexpected internal error');
      expect(errorData.status_code).toBe(500);
    });

    it('should handle non-Error exceptions with the same generic message', async () => {
      const errorTool = new TestTool();
      // Throw a non-Error object (string, number, object, etc.)
      vi.spyOn(errorTool as any, 'run').mockRejectedValue('Not an Error object');

      errorTool.installTo(mockServer);
      const handler = vi.mocked(mockServer.registerTool).mock.calls[0][2] as any;

      const result = await handler({ message: 'test', count: 1 });

      expect(result.isError).toBe(true);
      const errorData = JSON.parse(result.content[0].text);
      expect(errorData.error).toBe('test-tool failed due to an unexpected internal error');
    });

    it('should handle thrown objects that are not Error instances', async () => {
      const errorTool = new TestTool();
      // Throw a plain object
      vi.spyOn(errorTool as any, 'run').mockRejectedValue({ code: 500, msg: 'fail' });

      errorTool.installTo(mockServer);
      const handler = vi.mocked(mockServer.registerTool).mock.calls[0][2] as any;

      const result = await handler({ message: 'test', count: 1 });

      expect(result.isError).toBe(true);
      const errorData = JSON.parse(result.content[0].text);
      expect(errorData.error).toBe('test-tool failed due to an unexpected internal error');
    });

    it('should handle null/undefined errors', async () => {
      const errorTool = new TestTool();
      vi.spyOn(errorTool as any, 'run').mockRejectedValue(null);

      errorTool.installTo(mockServer);
      const handler = vi.mocked(mockServer.registerTool).mock.calls[0][2] as any;

      const result = await handler({ message: 'test', count: 1 });

      expect(result.isError).toBe(true);
      const errorData = JSON.parse(result.content[0].text);
      expect(errorData.error).toBe('test-tool failed due to an unexpected internal error');
    });
  });

  describe('Helper Methods', () => {
    describe('textResponse', () => {
      it('should create text response with JSON stringified data', () => {
        const data = { foo: 'bar', baz: 123 };
        const response = (testTool as any).textResponse(data);

        expect(response).toEqual({
          content: [{ type: 'text', text: JSON.stringify(data) }],
        });
      });

      it('should handle complex objects', () => {
        const data = { nested: { deep: { value: [1, 2, 3] } } };
        const response = (testTool as any).textResponse(data);

        expect(response.content[0].text).toBe(JSON.stringify(data));
      });
    });

    describe('imageResponse', () => {
      it('should create image response with base64 encoded data', () => {
        const buffer = new Uint8Array([72, 101, 108, 108, 111]); // "Hello"
        const response = (testTool as any).imageResponse(buffer);

        expect(response).toEqual({
          content: [
            {
              type: 'image',
              data: expect.any(String),
              mimeType: 'image/png',
            },
          ],
        });
        expect(response.content[0].data.length).toBeGreaterThan(0);
      });

      it('should use custom mime type when provided', () => {
        const buffer = new Uint8Array([1, 2, 3]);
        const response = (testTool as any).imageResponse(buffer, 'image/jpeg');

        expect(response.content[0].mimeType).toBe('image/jpeg');
      });

      it('should handle empty buffer', () => {
        const buffer = new Uint8Array([]);
        const response = (testTool as any).imageResponse(buffer);

        expect(response.content[0].type).toBe('image');
        expect(response.content[0].data).toBeDefined();
      });
    });
  });

  describe('Integration', () => {
    it('should execute image response through handler', async () => {
      testTool.installTo(mockServer);

      const registeredHandler = vi.mocked(mockServer.registerTool).mock.calls[0][2] as any;
      const result = await registeredHandler({ message: 'image', count: 1 });

      expect(result.content[0].type).toBe('image');
      expect(result.content[0]).toHaveProperty('data');
      expect(result.content[0]).toHaveProperty('mimeType');
    });

    it('should handle multiple consecutive executions', async () => {
      testTool.installTo(mockServer);
      const handler = vi.mocked(mockServer.registerTool).mock.calls[0][2] as any;

      const result1 = await handler({ message: 'first', count: 1 });
      const result2 = await handler({ message: 'second', count: 2 });

      expect(result1.content[0].text).toContain('first');
      expect(result2.content[0].text).toContain('second');
    });
  });

  describe('Type Safety', () => {
    it('should enforce schema validation through Zod', () => {
      const validInput = { message: 'test', count: 5 };
      const result = TestSchema.safeParse(validInput);

      expect(result.success).toBe(true);
    });

    it('should reject invalid schema inputs', () => {
      const invalidInput = { message: 'test', count: 'not-a-number' };
      const result = TestSchema.safeParse(invalidInput);

      expect(result.success).toBe(false);
    });

    it('should have correct type inference', () => {
      type Inferred = z.infer<typeof TestSchema>;
      const input: Inferred = { message: 'hello', count: 123 };

      expect(input.message).toBe('hello');
      expect(input.count).toBe(123);
    });
  });

  describe('Output Schema', () => {
    const OutputSchema = z.object({
      result: z.string(),
      count: z.number(),
    });

    class ToolWithOutputSchema extends BaseTool<typeof TestSchema, typeof OutputSchema> {
      readonly name = 'test-tool-with-output';
      readonly description = 'A test tool with output schema';
      readonly annotations = { title: 'Test Tool' };

      constructor() {
        super({ inputSchema: TestSchema, outputSchema: OutputSchema });
      }

      async run(rawInput: unknown): Promise<CallToolResult> {
        const input = rawInput as z.infer<typeof TestSchema>;
        const output = { result: input.message, count: input.count };
        const validated = this.validateOutput<typeof output>(output);
        return this.textResponse(validated);
      }
    }

    it('should register tool with output schema', () => {
      const tool = new ToolWithOutputSchema();
      tool.installTo(mockServer);

      const registerCall = vi.mocked(mockServer.registerTool).mock.calls[0];
      expect(registerCall[1]).toHaveProperty('outputSchema');
    });

    it('should validate output successfully', async () => {
      const tool = new ToolWithOutputSchema();
      tool.installTo(mockServer);

      const handler = vi.mocked(mockServer.registerTool).mock.calls[0][2] as any;
      const result = await handler({ message: 'test', count: 5 });

      expect(result.content[0].type).toBe('text');
      const data = JSON.parse(result.content[0].text);
      expect(data.result).toBe('test');
      expect(data.count).toBe(5);
    });

    it('should handle output validation failure gracefully', () => {
      const tool = new ToolWithOutputSchema();
      const invalidOutput = { result: 'test', count: 'invalid' };

      const validated = (tool as any).validateOutput(invalidOutput);

      // Should return raw data on validation failure
      expect(validated).toEqual(invalidOutput);
    });

    it('should log warning on output validation failure', () => {
      const tool = new ToolWithOutputSchema();
      tool['server'] = mockServer;

      const logSpy = vi.spyOn(tool as any, 'log');
      const invalidOutput = { result: 'test', count: 'invalid' };

      (tool as any).validateOutput(invalidOutput);

      expect(logSpy).toHaveBeenCalledWith('warning', expect.stringContaining('Output schema validation failed'));
    });

    it('should include Error message in log when validation throws an Error instance', () => {
      const tool = new ToolWithOutputSchema();
      tool['server'] = mockServer;

      const logSpy = vi.spyOn(tool as any, 'log');
      const invalidOutput = { result: 'test', count: 'not_a_number' };

      (tool as any).validateOutput(invalidOutput);

      expect(logSpy).toHaveBeenCalledWith(
        'warning',
        expect.stringMatching(/^test-tool-with-output: Output schema validation failed: .+/)
      );
      // Zod throws ZodError (extends Error), so the message should NOT be the fallback
      const logMessage = logSpy.mock.calls[0][1] as string;
      expect(logMessage).not.toContain('Unknown validation error');
      expect(logMessage).toContain('test-tool-with-output');
    });

    it('should use fallback message when validation throws a non-Error value', () => {
      const tool = new ToolWithOutputSchema();
      tool['server'] = mockServer;

      // Force outputSchema.parse to throw a non-Error value (e.g. a string)
      vi.spyOn(tool.outputSchema!, 'parse').mockImplementation(() => {
        throw 'string_not_error';
      });

      const logSpy = vi.spyOn(tool as any, 'log');

      const result = (tool as any).validateOutput({ result: 'test', count: 5 });

      expect(logSpy).toHaveBeenCalledWith(
        'warning',
        'test-tool-with-output: Output schema validation failed: Unknown validation error'
      );
      // Should still return raw data as graceful fallback
      expect(result).toEqual({ result: 'test', count: 5 });
    });

    it('should return raw data when no output schema is provided', () => {
      const data = { arbitrary: 'data' };
      const validated = (testTool as any).validateOutput(data);

      expect(validated).toEqual(data);
    });
  });

  describe('Logging', () => {
    it('should send log messages through server', () => {
      testTool['server'] = mockServer;

      (testTool as any).log('info', 'Test message');

      expect(mockServer.server.sendLoggingMessage).toHaveBeenCalledWith({
        level: 'info',
        data: 'Test message',
      });
    });

    it('should handle logging when server is not set', () => {
      testTool['server'] = null;

      expect(() => {
        (testTool as any).log('error', 'Error message');
      }).not.toThrow();
    });

    it('should handle logging when server.server is not available', () => {
      testTool['server'] = { registerTool: vi.fn() } as any;

      expect(() => {
        (testTool as any).log('debug', 'Debug message');
      }).not.toThrow();
    });
  });
});
