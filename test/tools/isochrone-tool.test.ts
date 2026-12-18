/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { IsochroneTool } from '../../src/tools/isochrone-tool.js';
import * as isochrone from '../../src/services/isochrone.js';

vi.mock('../../src/services/isochrone.js');

describe('IsochroneTool', () => {
  let tool: IsochroneTool;

  beforeEach(() => {
    tool = new IsochroneTool();
    vi.clearAllMocks();
  });

  it('should have correct metadata', () => {
    expect(tool.name).toBe('isochrone');
    expect(tool.description).toContain('isochrone');
    expect(tool.inputSchema).toBeDefined();
    expect(tool.annotations).toBeDefined();
    expect(tool.annotations.title).toBe('Isochrone');
  });

  describe('run - without rendering', () => {
    it('should return isochrone data when rendering disabled', async () => {
      const mockIsochroneData = {
        distance: 5000,
        time: 300,
        points: { type: 'lineString' as const, coordinates: [], polyline: '' },
        bbox: [0, 0, 1, 1] as [number, number, number, number],
      };
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue({ isochrones: [mockIsochroneData] });

      const result = await (tool as any).run({
        departure: {
          type: 'free_text',
          text: 'Paris',
          reference_location: 'France',
        },
        ranges: [300],
        transport: 'car',
        type: 'fastest',
      });

      expect(result.content[0].type).toBe('text');
      const data = JSON.parse(result.content[0].text);
      expect(data).toEqual({ isochrones: [mockIsochroneData] });
    });

    it('should handle errors in content mode', async () => {
      vi.mocked(isochrone.getIsochroneContent).mockResolvedValue({
        error: 'Isochrone calculation failed',
      } as any);

      const result = await (tool as any).run({
        departure: { type: 'free_text', text: 'Invalid', reference_location: 'Nowhere' },
        ranges: [300],
        transport: 'car',
        type: 'fastest',
      });

      expect(result.content[0].text).toContain('Isochrone calculation failed');
    });
  });
});
