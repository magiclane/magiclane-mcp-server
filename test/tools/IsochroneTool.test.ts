/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { IsochroneTool } from '../../src/tools/IsochroneTool.js';
import * as isochrone from '../../src/services/isochrone.js';

vi.mock('../../src/services/isochrone.js');

describe('IsochroneTool', () => {
  let tool: IsochroneTool;

  beforeEach(() => {
    tool = new IsochroneTool();
    vi.clearAllMocks();
  });

  it('should have correct metadata', () => {
    expect(tool.name).toBe('magiclane-isochrone_calculator');
    expect(tool.description).toContain('isochrone');
    expect(tool.schema).toBeDefined();
  });

  describe('execute - without rendering', () => {
    it('should return isochrone data when rendering disabled', async () => {
      const mockIsochroneData = {
        distance: 5000,
        time: 300,
        points: { type: 'lineString' as const, coordinates: [], polyline: '' },
        bbox: [0, 0, 1, 1] as [number, number, number, number],
      };
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue(mockIsochroneData);

      const result = await (tool as any).execute({
        departure: {
          type: 'free_text',
          text: 'Paris',
          reference_location: 'France',
        },
        ranges: [300],
        transport: 'car',
        type: 'fastest',
        should_render_polygons: false,
      });

      expect(result.content[0].type).toBe('text');
      const data = JSON.parse(result.content[0].text);
      expect(data).toEqual(mockIsochroneData);
    });

    it('should handle errors in content mode', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue({
        error: 'Isochrone calculation failed',
      } as any);

      const result = await (tool as any).execute({
        departure: { type: 'free_text', text: 'Invalid', reference_location: 'Nowhere' },
        ranges: [300],
        transport: 'car',
        type: 'fastest',
        should_render_polygons: false,
      });

      expect(result.content[0].text).toContain('Isochrone calculation failed');
    });
  });

  describe('execute - with rendering', () => {
    it('should return image when rendering enabled', async () => {
      const mockImageData = new Uint8Array([1, 2, 3, 4]);
      vi.mocked(isochrone.getIsochroneFrame).mockResolvedValue({
        data: mockImageData,
        status: 200,
      } as any);

      const result = await (tool as any).execute({
        departure: { type: 'free_text', text: 'Berlin', reference_location: 'Germany' },
        ranges: [600],
        transport: 'bike',
        type: 'fastest',
        should_render_polygons: true,
      });

      expect(result.content[0].type).toBe('image');
      expect(result.content[0]).toHaveProperty('data');
    });

    it('should handle rendering errors', async () => {
      vi.mocked(isochrone.getIsochroneFrame).mockResolvedValue({
        error: 'Rendering error',
      } as any);

      const result = await (tool as any).execute({
        departure: { type: 'free_text', text: 'Test', reference_location: 'Test' },
        ranges: [300],
        transport: 'car',
        type: 'fastest',
        should_render_polygons: true,
      });

      expect(result.content[0].type).toBe('text');
      expect(result.content[0].text).toContain('Rendering error');
    });

    it('should handle missing image data', async () => {
      vi.mocked(isochrone.getIsochroneFrame).mockResolvedValue({
        status: 200,
      } as any);

      const result = await (tool as any).execute({
        departure: { type: 'free_text', text: 'Test', reference_location: 'Test' },
        ranges: [300],
        transport: 'car',
        type: 'fastest',
        should_render_polygons: true,
      });

      expect(result.content[0].text).toContain('No isochrone image available');
    });
  });
});
