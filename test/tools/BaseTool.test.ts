/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BaseTool } from '../../src/tools/BaseTool.js';
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

// Create a concrete test implementation of BaseTool
const TestSchema = z.object({
  message: z.string(),
  count: z.number(),
});

class TestTool extends BaseTool<typeof TestSchema> {
  readonly name = 'test-tool';
  readonly description = 'A test tool for unit testing';
  readonly schema = TestSchema;

  protected async execute(input: z.infer<typeof TestSchema>) {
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
      tool: vi.fn(),
    } as any;
    vi.clearAllMocks();
  });

  describe('Tool Registration', () => {
    it('should register tool with MCP server', () => {
      testTool.register(mockServer);

      expect(mockServer.tool).toHaveBeenCalledWith(
        'test-tool',
        'A test tool for unit testing',
        expect.any(Object),
        expect.any(Function)
      );
    });

    it('should handle tool execution through registered handler', async () => {
      testTool.register(mockServer);

      const registeredHandler = vi.mocked(mockServer.tool).mock.calls[0][3] as any;
      const result = await registeredHandler({ message: 'hello', count: 5 });

      expect(result).toEqual({
        content: [{ type: 'text', text: JSON.stringify({ result: 'Received: hello (5)' }) }],
      });
    });

    it('should catch and handle execution errors', async () => {
      testTool.register(mockServer);

      const registeredHandler = vi.mocked(mockServer.tool).mock.calls[0][3] as any;
      const result = await registeredHandler({ message: 'error', count: 1 });

      expect(result).toHaveProperty('content');
      expect(result.content[0]).toHaveProperty('type', 'text');
      expect(result.content[0].text).toContain('Test error');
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
      testTool.register(mockServer);

      const registeredHandler = vi.mocked(mockServer.tool).mock.calls[0][3] as any;
      const result = await registeredHandler({ message: 'image', count: 1 });

      expect(result.content[0].type).toBe('image');
      expect(result.content[0]).toHaveProperty('data');
      expect(result.content[0]).toHaveProperty('mimeType');
    });

    it('should handle multiple consecutive executions', async () => {
      testTool.register(mockServer);
      const handler = vi.mocked(mockServer.tool).mock.calls[0][3] as any;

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
});
