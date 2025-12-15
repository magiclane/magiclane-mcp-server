/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RouteRenderTool } from '../../src/tools/RouteRenderTool.js';
import * as routing from '../../src/services/routing.js';

vi.mock('../../src/services/routing.js');

describe('RouteRenderTool', () => {
  let tool: RouteRenderTool;

  beforeEach(() => {
    tool = new RouteRenderTool();
    vi.clearAllMocks();
  });

  it('should have correct metadata', () => {
    expect(tool.name).toBe('magiclane-route_render');
    expect(tool.description).toContain('rendered route');
    expect(tool.schema).toBeDefined();
  });

  describe('execute', () => {
    it('should return image response on success', async () => {
      const mockImageData = new Uint8Array([137, 80, 78, 71]); // PNG header
      vi.mocked(routing.getRoutingFrame).mockResolvedValue({
        data: mockImageData,
        status: 200,
      } as any);

      const result = await (tool as any).execute({
        origin: { coordinates: { longitude: 0, latitude: 0 } },
        destination: { coordinates: { longitude: 1, latitude: 1 } },
        transport: 'car',
        type: 'fastest',
      });

      expect(result.content[0].type).toBe('image');
      expect(result.content[0]).toHaveProperty('data');
      expect(result.content[0]).toHaveProperty('mimeType', 'image/png');
    });

    it('should handle error responses', async () => {
      vi.mocked(routing.getRoutingFrame).mockResolvedValue({
        error: 'Rendering failed',
      } as any);

      const result = await (tool as any).execute({
        origin: { coordinates: { longitude: 0, latitude: 0 } },
        destination: { coordinates: { longitude: 1, latitude: 1 } },
        transport: 'car',
        type: 'fastest',
      });

      expect(result.content[0].type).toBe('text');
      expect(result.content[0].text).toContain('Rendering failed');
    });

    it('should handle missing image data', async () => {
      vi.mocked(routing.getRoutingFrame).mockResolvedValue({
        status: 200,
      } as any);

      const result = await (tool as any).execute({
        origin: { coordinates: { longitude: 0, latitude: 0 } },
        destination: { coordinates: { longitude: 1, latitude: 1 } },
        transport: 'car',
        type: 'fastest',
      });

      expect(result.content[0].type).toBe('text');
      expect(result.content[0].text).toContain('No routing image available');
    });

    it('should handle service exceptions', async () => {
      vi.mocked(routing.getRoutingFrame).mockRejectedValue(new Error('Service unavailable'));

      await expect(
        (tool as any).execute({
          origin: { coordinates: { longitude: 0, latitude: 0 } },
          destination: { coordinates: { longitude: 1, latitude: 1 } },
          transport: 'car',
          type: 'fastest',
        })
      ).rejects.toThrow('Service unavailable');
    });
  });
});
