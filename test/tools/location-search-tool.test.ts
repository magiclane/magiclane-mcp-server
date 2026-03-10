/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LocationSearchTool } from '../../src/tools/location-search-tool.js';
import * as search from '../../src/services/search.js';

vi.mock('../../src/services/search.js');

describe('LocationSearchTool', () => {
  let tool: LocationSearchTool;

  beforeEach(() => {
    tool = new LocationSearchTool();
    vi.clearAllMocks();
  });

  it('should have correct metadata', () => {
    expect(tool.name).toBe('location_search');
    expect(tool.description).toContain('Search');
    expect(tool.inputSchema).toBeDefined();
    expect(tool.annotations).toBeDefined();
    expect(tool.annotations.title).toBe('Location Search');
  });

  describe('run', () => {
    it('should return search results on success', async () => {
      const mockResults = [
        {
          name: 'Eiffel Tower',
          coordinates: [2.2945, 48.8584] as [number, number],
          description: 'Iconic Paris landmark',
          address: { city: 'Paris', country: 'France' },
        },
      ];
      vi.mocked(search.getSearchContent).mockResolvedValue(mockResults);

      const result = await (tool as any).run({
        type: 'free_text',
        text: 'Eiffel Tower',
        reference_location: 'Paris',
        locale: 'en',
        max_results: 5,
      });

      expect(result.content[0].type).toBe('text');
      const data = JSON.parse(result.content[0].text);
      expect(data).toEqual(mockResults);
    });

    it('should handle error responses', async () => {
      vi.mocked(search.getSearchContent).mockResolvedValue({
        error: 'Search service unavailable',
      } as any);

      const result = await (tool as any).run({
        type: 'free_text',
        text: 'Test',
        reference_location: 'Test',
        locale: 'en',
        max_results: 5,
      });

      expect(result.content[0].text).toContain('Search service unavailable');
    });

    it('should handle empty results', async () => {
      vi.mocked(search.getSearchContent).mockResolvedValue([]);

      const result = await (tool as any).run({
        type: 'free_text',
        text: 'NonexistentPlace123456',
        reference_location: 'Nowhere',
        locale: 'en',
        max_results: 5,
      });

      expect(result.content[0].type).toBe('text');
      const data = JSON.parse(result.content[0].text);
      expect(data).toEqual([]);
    });

    it('should propagate service errors', async () => {
      vi.mocked(search.getSearchContent).mockRejectedValue(new Error('API timeout'));

      await expect(
        (tool as any).run({
          type: 'free_text',
          text: 'Test',
          reference_location: 'Test',
          locale: 'en',
          max_results: 5,
        })
      ).rejects.toThrow('API timeout');
    });
  });
});
