/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ReverseGeocodeTool } from '../../src/tools/reverse-geocode-tool.js';
import * as reverseGeocode from '../../src/services/reverse-geocode.js';

vi.mock('../../src/services/reverse-geocode.js');

describe('ReverseGeocodeTool', () => {
  let tool: ReverseGeocodeTool;

  beforeEach(() => {
    tool = new ReverseGeocodeTool();
    vi.clearAllMocks();
  });

  it('should have correct metadata', () => {
    expect(tool.name).toBe('reverse_geocode');
    expect(tool.description).toContain('Convert geographic coordinates');
    expect(tool.description).toContain('address');
    expect(tool.inputSchema).toBeDefined();
    expect(tool.annotations).toBeDefined();
    expect(tool.annotations.title).toBe('Reverse Geocode');
  });

  describe('run', () => {
    it('should return address details on success', async () => {
      const mockAddressData = [
        {
          name: 'Via dei Fori Imperiali, Rome, Italy',
          description: 'Via dei Fori Imperiali, Rome, Metropolitan City of Rome, Lazio, Italy',
          coordinates: [12.4858, 41.8919] as [number, number],
          address: {
            'street name': 'Via dei Fori Imperiali',
            city: 'Rome',
            state: 'Lazio',
            country: 'Italy',
            'postal code': '00186',
          },
        },
      ];
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue(mockAddressData);

      const result = await (tool as any).run({
        at: { longitude: 12.4858, latitude: 41.8919 },
        locale: 'en',
      });

      expect(result.content[0].type).toBe('text');
      const data = JSON.parse(result.content[0].text);
      expect(data).toEqual(mockAddressData);
      expect(data[0].name).toContain('Rome');
    });

    it('should handle error responses', async () => {
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue({
        error: 'No address found for the specified location.',
      } as any);

      const result = await (tool as any).run({
        at: { longitude: 0, latitude: 0 },
        locale: 'en',
      });

      expect(result.content[0].text).toContain('No address found');
    });

    it('should propagate service errors', async () => {
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockRejectedValue(new Error('API connection failed'));

      await expect(
        (tool as any).run({
          at: { longitude: 10, latitude: 50 },
          locale: 'en',
        })
      ).rejects.toThrow('API connection failed');
    });

    it('should handle area-based reverse geocoding with bbox', async () => {
      const mockAddressData = [
        {
          name: 'Westminster Abbey, London',
          description: 'Westminster Abbey, London, England, UK',
          coordinates: [-0.1276, 51.4994] as [number, number],
        },
      ];
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue(mockAddressData);

      const result = await (tool as any).run({
        in: {
          bbox: {
            west: -0.13,
            south: 51.495,
            east: -0.125,
            north: 51.505,
          },
        },
        locale: 'en',
        limit: 10,
      });

      expect(result.content[0].type).toBe('text');
      const data = JSON.parse(result.content[0].text);
      expect(data).toEqual(mockAddressData);
    });

    it('should handle path-based reverse geocoding with along parameter', async () => {
      const mockAddressData = [
        {
          name: 'Rest Stop, Highway A1',
          description: 'Rest Area, A1, Netherlands',
          coordinates: [4.5, 52.0] as [number, number],
        },
      ];
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue(mockAddressData);

      const result = await (tool as any).run({
        along: {
          polyline: 'encodedPolyline',
          coordinates: [
            [4.4, 51.9],
            [4.5, 52.0],
            [4.6, 52.1],
          ],
          radius: 500,
        },
        locale: 'en',
        limit: 3,
      });

      expect(result.content[0].type).toBe('text');
      const data = JSON.parse(result.content[0].text);
      expect(data).toHaveLength(1);
    });

    it('should handle circle-based area search', async () => {
      const mockAddressData = [
        {
          name: 'Central Park',
          description: 'Central Park, Manhattan, New York, USA',
          coordinates: [-73.9654, 40.7829] as [number, number],
        },
      ];
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue(mockAddressData);

      const result = await (tool as any).run({
        in: {
          circle: {
            center: { coordinates: { longitude: -73.968, latitude: 40.7722 } },
            radius: 2000,
          },
        },
        locale: 'en',
      });

      expect(result.content[0].type).toBe('text');
      const data = JSON.parse(result.content[0].text);
      expect(data[0].name).toBe('Central Park');
    });

    it('should handle circle-based area search with location input', async () => {
      const mockAddressData = [
        {
          name: 'Bryant Park',
          description: 'Bryant Park, Manhattan, New York, USA',
          coordinates: [-73.9832, 40.7536] as [number, number],
        },
      ];
      vi.mocked(reverseGeocode.getReverseGeocodeContent).mockResolvedValue(mockAddressData);

      const result = await (tool as any).run({
        in: {
          circle: {
            center: {
              location: {
                text: 'Times Square, New York',
                target: 'addresses',
                reference_location: {
                  coordinates: { longitude: -73.9855, latitude: 40.758 },
                },
                limit: 5,
                locale: 'en',
              },
            },
            radius: 1500,
          },
        },
        locale: 'en',
      });

      expect(result.content[0].type).toBe('text');
      const data = JSON.parse(result.content[0].text);
      expect(data[0].name).toBe('Bryant Park');
    });
  });
});
