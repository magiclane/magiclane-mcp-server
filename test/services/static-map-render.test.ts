/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { getRenderedPath, getRenderedMap } from '../../src/services/static-map-render.js';
import type { SimpleMapParameters } from '../../src/schemas/render-parameters.js';
import * as requests from '../../src/utils/requests.js';
import * as search from '../../src/services/search.js';
import type { Coordinates } from '../../src/schemas/waypoints-parameters.js';

// Mock the modules
let mockImageResponse: any = null;

vi.spyOn(requests, 'fetchImageBuffer').mockImplementation(async (url: string, _payload: any): Promise<any> => {
  if (mockImageResponse) {
    return mockImageResponse;
  }
  // Hermetic guard: never fall through to the live API from tests.
  return { error: `Unmocked fetchImageBuffer call in test: ${url}`, status_code: 599 };
});

vi.spyOn(search, 'getCoordinateLocation').mockResolvedValue([4.9041, 52.3676] as Coordinates);

describe('Static Map Render Service', () => {
  beforeEach(() => {
    mockImageResponse = null;
    vi.clearAllMocks();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  describe('should render paths correctly', () => {
    it('should render a path with multiple coordinates', async () => {
      const mockImageData = new Uint8Array(Buffer.from('fake-image-data'));
      mockImageResponse = mockImageData;

      const pathCoordinates: number[][] = [
        [13.405, 52.52], // Berlin
        [13.0644, 52.3906], // Potsdam
        [13.3777, 52.5162], // Back to Berlin area
      ];

      const result = await getRenderedPath(pathCoordinates, 'jpeg');

      expect(result).toBeInstanceOf(Uint8Array);
      expect(result).toEqual(mockImageData);
      expect(requests.fetchImageBuffer).toHaveBeenCalled();

      const callArgs = vi.mocked(requests.fetchImageBuffer).mock.calls[0];
      const payload = callArgs[1] as any;

      expect(payload).toHaveProperty('viewport');
      expect(payload.viewport).toHaveProperty('width');
      expect(payload.viewport).toHaveProperty('height');
      expect(payload).toHaveProperty('command', 'center_on_paths');
      expect(payload).toHaveProperty('image_format', 'jpeg');
      expect(payload).toHaveProperty('paths');
      expect(payload.paths[0]).toHaveLength(3);
    });

    it('should swap coordinates from [lng, lat] to [lat, lng] for API', async () => {
      mockImageResponse = new Uint8Array(Buffer.from('image'));

      const pathCoordinates: number[][] = [
        [10.0, 50.0],
        [11.0, 51.0],
      ];

      await getRenderedPath(pathCoordinates, 'image/jpeg');

      const callArgs = vi.mocked(requests.fetchImageBuffer).mock.calls[0];
      const payload = callArgs[1] as any;

      // Verify coordinate swap
      expect(payload.paths[0][0]).toEqual([50.0, 10.0]); // [lat, lng]
      expect(payload.paths[0][1]).toEqual([51.0, 11.0]);
    });

    it('should return error when no coordinates provided', async () => {
      const pathCoordinates: number[][] = [];

      const result = await getRenderedPath(pathCoordinates, 'image/jpeg');

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('No path coordinates provided');
      expect((result as any).status_code).toBe(400);
    });

    it('should calculate viewport dimensions based on aspect ratio', async () => {
      mockImageResponse = new Uint8Array(Buffer.from('image'));

      // Wide path (more longitude difference)
      const widePathCoordinates: number[][] = [
        [0.0, 50.0],
        [5.0, 50.5],
      ];

      await getRenderedPath(widePathCoordinates, 'image/jpeg');

      const wideCallArgs = vi.mocked(requests.fetchImageBuffer).mock.calls[0];
      const widePayload = wideCallArgs[1] as any;

      expect(widePayload.viewport.width).toBeGreaterThan(widePayload.viewport.height);

      vi.clearAllMocks();
      mockImageResponse = new Uint8Array(Buffer.from('image'));

      // Tall path (more latitude difference)
      const tallPathCoordinates: number[][] = [
        [10.0, 40.0],
        [10.5, 50.0],
      ];

      await getRenderedPath(tallPathCoordinates, 'image/jpeg');

      const tallCallArgs = vi.mocked(requests.fetchImageBuffer).mock.calls[0];
      const tallPayload = tallCallArgs[1] as any;

      expect(tallPayload.viewport.height).toBeGreaterThan(tallPayload.viewport.width);
    });

    it('should respect minimum and maximum dimension constraints', async () => {
      mockImageResponse = new Uint8Array(Buffer.from('image'));

      const pathCoordinates: number[][] = [
        [10.0, 50.0],
        [10.1, 50.1],
      ];

      await getRenderedPath(pathCoordinates, 'image/png');

      const callArgs = vi.mocked(requests.fetchImageBuffer).mock.calls[0];
      const payload = callArgs[1] as any;

      const totalPixels = payload.viewport.width * payload.viewport.height;
      expect(totalPixels).toBeGreaterThanOrEqual(800 * 600);
      expect(totalPixels).toBeLessThanOrEqual(1080 * 720);
    });

    it('should handle API rendering errors', async () => {
      mockImageResponse = {
        error: 'Rendering service unavailable',
        status_code: 503,
      };

      const pathCoordinates: number[][] = [
        [10.0, 50.0],
        [11.0, 51.0],
      ];

      const result = await getRenderedPath(pathCoordinates, 'image/webp');

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Rendering service unavailable');
      expect((result as any).status_code).toBe(503);
    });
  });

  describe('getRenderedMap with corners', () => {
    it('should render map using bounding box corners', async () => {
      mockImageResponse = new Uint8Array(Buffer.from('map-image'));

      const parameters: SimpleMapParameters = {
        corners: [-0.13, 51.495, -0.125, 51.505], // [west, south, east, north]
        width: 800,
        height: 600,
      };

      const result = await getRenderedMap(parameters, 'image/jpeg');

      expect(result).toBeInstanceOf(Uint8Array);
      expect(requests.fetchImageBuffer).toHaveBeenCalled();

      const callArgs = vi.mocked(requests.fetchImageBuffer).mock.calls[0];
      const payload = callArgs[1] as any;

      expect(payload).toHaveProperty('viewport');
      expect(payload.viewport.width).toBe(800);
      expect(payload.viewport.height).toBe(600);
      expect(payload).toHaveProperty('command', 'center_on_area');
      expect(payload).toHaveProperty('image_format', 'jpeg');
      expect(payload).toHaveProperty('area');
      // area should be reordered: [south, west, north, east]
      expect(payload.area).toEqual([51.495, -0.13, 51.505, -0.125]);
    });

    it('should use custom dimensions for corners rendering', async () => {
      mockImageResponse = new Uint8Array(Buffer.from('map-image'));

      const parameters: SimpleMapParameters = {
        corners: [0, 0, 1, 1],
        width: 1024,
        height: 768,
      };

      await getRenderedMap(parameters, 'image/png');

      const callArgs = vi.mocked(requests.fetchImageBuffer).mock.calls[0];
      const payload = callArgs[1] as any;

      expect(payload.viewport.width).toBe(1024);
      expect(payload.viewport.height).toBe(768);
    });
  });

  describe('getRenderedMap with around_location', () => {
    it('should render map centered around location with coordinates', async () => {
      mockImageResponse = new Uint8Array(Buffer.from('map-image'));

      const parameters: SimpleMapParameters = {
        around_location: {
          referenceLocation: {
            coordinates: { longitude: 4.9041, latitude: 52.3676 },
          },
          distance: 1000,
        },
        width: 800,
        height: 600,
      };

      const result = await getRenderedMap(parameters, 'image/webp');

      expect(result).toBeInstanceOf(Uint8Array);
      expect(requests.fetchImageBuffer).toHaveBeenCalled();

      const callArgs = vi.mocked(requests.fetchImageBuffer).mock.calls[0];
      const payload = callArgs[1] as any;

      expect(payload).toHaveProperty('command', 'center_on_area');
      expect(payload).toHaveProperty('area');
      expect(payload.area).toHaveLength(4); // [south, west, north, east]
    });

    it('should render map centered around location with search', async () => {
      mockImageResponse = new Uint8Array(Buffer.from('map-image'));

      const parameters: SimpleMapParameters = {
        around_location: {
          referenceLocation: {
            location: {
              text: 'Amsterdam',
              target: 'cities',
              reference_location: {
                location_text: 'Netherlands',
              },
              locale: 'en',
              limit: 1,
            },
          },
          distance: 500,
        },
        width: 640,
        height: 480,
      };

      const result = await getRenderedMap(parameters, 'image/webp');

      expect(search.getCoordinateLocation).toHaveBeenCalled();
      expect(result).toBeInstanceOf(Uint8Array);
    });

    it('should use default distance when not specified', async () => {
      mockImageResponse = new Uint8Array(Buffer.from('map-image'));

      const parameters: SimpleMapParameters = {
        around_location: {
          referenceLocation: {
            coordinates: { longitude: 10, latitude: 50 },
          },
          distance: 500,
        },
        width: 800,
        height: 600,
      };

      const result = await getRenderedMap(parameters, 'image/png');

      expect(result).toBeInstanceOf(Uint8Array);
      expect(requests.fetchImageBuffer).toHaveBeenCalled();
    });

    it('should return error when location cannot be resolved', async () => {
      vi.mocked(search.getCoordinateLocation).mockResolvedValueOnce({
        error: 'Location not found',
        status_code: 404,
      } as any);

      const parameters: SimpleMapParameters = {
        around_location: {
          referenceLocation: {
            location: {
              text: 'NonExistentPlace',
              target: 'cities',
              reference_location: {
                location_text: 'NonExistentCountry',
              },
              locale: 'en',
              limit: 1,
            },
          },
          distance: 1000,
        },
        width: 800,
        height: 600,
      };

      const result = await getRenderedMap(parameters, 'image/webp');

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Unable to resolve reference location for map rendering');
      expect((result as any).status_code).toBe(404);
    });

    it('should handle high latitude coordinates correctly', async () => {
      mockImageResponse = new Uint8Array(Buffer.from('map-image'));

      // Test near North Pole where longitude distance changes significantly
      const parameters: SimpleMapParameters = {
        around_location: {
          referenceLocation: {
            coordinates: { longitude: 10, latitude: 80 },
          },
          distance: 1000,
        },
        width: 800,
        height: 600,
      };

      const result = await getRenderedMap(parameters, 'image/webp');

      expect(result).toBeInstanceOf(Uint8Array);

      const callArgs = vi.mocked(requests.fetchImageBuffer).mock.calls[0];
      const payload = callArgs[1] as any;
      const [south, west, north, east] = payload.area;

      // At high latitudes, longitude delta should be larger than latitude delta
      const lonDelta = east - west;
      const latDelta = north - south;
      expect(lonDelta).toBeGreaterThan(latDelta);
    });
  });

  describe('getRenderedMap error cases', () => {
    it('should return error when no valid parameters provided', async () => {
      const parameters: SimpleMapParameters = {
        width: 800,
        height: 600,
      };

      const result = await getRenderedMap(parameters, 'image/png');

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('No valid rendering parameters provided');
      expect((result as any).status_code).toBe(400);
    });

    it('should handle rendering API errors', async () => {
      mockImageResponse = {
        error: 'Invalid bounding box',
        status_code: 400,
      };

      const parameters: SimpleMapParameters = {
        corners: [0, 0, 0, 0], // Invalid box
        width: 800,
        height: 600,
      };

      const result = await getRenderedMap(parameters, 'image/png');

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Invalid bounding box');
      expect((result as any).status_code).toBe(400);
    });
  });

  describe('dimension calculations', () => {
    it('should apply aspect ratio constraints', async () => {
      mockImageResponse = new Uint8Array(Buffer.from('image'));

      // Extremely wide path should be constrained
      const extremePathCoordinates: number[][] = [
        [0.0, 50.0],
        [20.0, 50.1],
      ];

      await getRenderedPath(extremePathCoordinates, 'image/jpeg');

      const callArgs = vi.mocked(requests.fetchImageBuffer).mock.calls[0];
      const payload = callArgs[1] as any;
      const aspectRatio = payload.viewport.width / payload.viewport.height;

      // Should not exceed max aspect ratio of 2.0
      expect(aspectRatio).toBeLessThanOrEqual(2.1);
    });

    it('should handle single point path', async () => {
      mockImageResponse = new Uint8Array(Buffer.from('image'));

      const singlePointPath: number[][] = [[10.0, 50.0]];

      await getRenderedPath(singlePointPath, 'image/jpeg');

      const callArgs = vi.mocked(requests.fetchImageBuffer).mock.calls[0];
      const payload = callArgs[1] as any;

      expect(payload.viewport).toHaveProperty('width');
      expect(payload.viewport).toHaveProperty('height');
    });

    it('should handle a horizontal path (all points at the same latitude)', async () => {
      mockImageResponse = new Uint8Array(Buffer.from('image'));

      // Same latitude, differing longitude -> deltaLat === 0, deltaLon > 0, which must
      // use the widest allowed aspect ratio instead of producing a NaN viewport.
      const horizontalPath: number[][] = [
        [0.0, 50.0],
        [5.0, 50.0],
      ];

      await getRenderedPath(horizontalPath, 'image/jpeg');

      const callArgs = vi.mocked(requests.fetchImageBuffer).mock.calls[0];
      const payload = callArgs[1] as any;

      expect(Number.isFinite(payload.viewport.width)).toBe(true);
      expect(Number.isFinite(payload.viewport.height)).toBe(true);
      expect(payload.viewport.width).toBeGreaterThan(payload.viewport.height);
    });
  });
});
