/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import {
  getRoundTripApiResponse,
  getRoundTripDetails,
  getRoundTripCoordinates,
  getRoundTripFrame,
} from '../../src/services/round-trip.js';
import type { RoundTripParameters } from '../../src/schemas/round-trip-parameters.js';
import * as requests from '../../src/utils/requests.js';
import * as search from '../../src/services/search.js';
import * as staticMapRender from '../../src/services/static-map-render.js';
import type { Coordinates, WaypointResponse } from '../../src/schemas/waypoints-parameters.js';

// Mock the modules
const originalFetchApiResponse = requests.fetchApiResponse;
let mockApiResponse: any = null;

vi.spyOn(requests, 'fetchApiResponse').mockImplementation(async (url: string, payload: any): Promise<any> => {
  if (mockApiResponse) {
    return mockApiResponse;
  }
  return originalFetchApiResponse(url, payload);
});
const mockRenderResult = {
  data: Buffer.from('base64_encoded_image_data'),
  status: 200,
  statusText: 'OK',
  headers: { 'content-type': 'image/jpeg' },
  config: {} as any,
} as any;

vi.spyOn(search, 'getLocation').mockResolvedValue({
  name: 'Berlin',
  coordinates: [13.405, 52.52] as Coordinates,
} as WaypointResponse);
vi.spyOn(staticMapRender, 'getRenderedPath').mockResolvedValue(new Uint8Array(Buffer.from('image')));

describe('Round Trip Service', () => {
  beforeEach(() => {
    mockApiResponse = null;
    vi.clearAllMocks();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  describe('getRoundTripApiResponse', () => {
    it('should calculate round trip with coordinates', async () => {
      const mockRouteResponse = {
        routes: [
          {
            waypoints: [
              { name: 'Berlin', coordinates: [13.405, 52.52] },
              { name: 'Potsdam', coordinates: [13.0644, 52.3906] },
              { name: 'Berlin', coordinates: [13.405, 52.52] },
            ],
            points: {
              coordinates: [
                [13.405, 52.52],
                [13.35, 52.48],
                [13.0644, 52.3906],
                [13.2, 52.45],
                [13.405, 52.52],
              ],
            },
            travel_time: 3600,
            travel_distance: 50000,
            locale: 'en',
          },
        ],
      };

      mockApiResponse = mockRouteResponse;

      const parameters: RoundTripParameters = {
        transport: 'car',
        type: 'fastest',
        departure: { coordinates: { longitude: 13.405, latitude: 52.52 } },
        range: 3600,
        locale: 'en',
        avoid: [],
        profile: 'city',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripApiResponse(parameters);

      expect(result).not.toHaveProperty('error');
      expect(result).toHaveProperty('route');
      expect(result).toHaveProperty('waypoints');
    });

    it('should handle location search for departure point', async () => {
      const mockRouteResponse = {
        routes: [
          {
            waypoints: [{ name: 'Amsterdam', coordinates: [4.9041, 52.3676] }],
            points: {
              coordinates: [
                [4.9041, 52.3676],
                [4.85, 52.35],
              ],
            },
            travel_time: 1800,
            travel_distance: 25000,
            locale: 'en',
          },
        ],
      };

      mockApiResponse = mockRouteResponse;

      const parameters: RoundTripParameters = {
        transport: 'bike',
        type: 'fastest',
        departure: {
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
        range: 1800,
        locale: 'en',
        avoid: [],
        profile: 'city',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripApiResponse(parameters);

      expect(search.getLocation).toHaveBeenCalled();
      expect(result).not.toHaveProperty('error');
    });

    it('should return error when location cannot be resolved', async () => {
      vi.mocked(search.getLocation).mockResolvedValueOnce({
        error: 'Location not found',
        status_code: 404,
      } as any);

      const parameters: RoundTripParameters = {
        transport: 'car',
        type: 'fastest',
        departure: {
          location: {
            text: 'NonExistentCity',
            target: 'cities',
            reference_location: {
              location_text: 'NonExistentCountry',
            },
            locale: 'en',
            limit: 1,
          },
        },
        range: 3600,
        locale: 'en',
        avoid: [],
        profile: 'city',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripApiResponse(parameters);

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Unable to resolve departure location for round-trip route');
      expect((result as any).status_code).toBe(404);
    });

    it('should return error when no routes available', async () => {
      mockApiResponse = { routes: [] };

      const parameters: RoundTripParameters = {
        transport: 'car',
        type: 'fastest',
        departure: { coordinates: { longitude: 0, latitude: 0 } },
        range: 1000,
        locale: 'en',
        avoid: [],
        profile: 'city',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripApiResponse(parameters);

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Unable to compute round trip route');
      expect((result as any).status_code).toBe(404);
    });

    it('should handle response without routes field', async () => {
      mockApiResponse = {}; // Missing routes field

      const parameters: RoundTripParameters = {
        transport: 'car',
        type: 'fastest',
        departure: { coordinates: { longitude: 0, latitude: 0 } },
        range: 1000,
        locale: 'en',
        avoid: [],
        profile: 'city',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripApiResponse(parameters);

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Unable to compute round trip route');
      expect((result as any).status_code).toBe(404);
    });

    it('should handle API errors', async () => {
      mockApiResponse = {
        error: 'Invalid parameters',
        status_code: 400,
      };

      const parameters: RoundTripParameters = {
        transport: 'car',
        type: 'fastest',
        departure: { coordinates: { longitude: 10, latitude: 50 } },
        range: 3600,
        locale: 'en',
        avoid: [],
        profile: 'city',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripApiResponse(parameters);

      expect(result).toHaveProperty('error');
      expect((result as any).error).toBe('Invalid parameters');
      expect((result as any).status_code).toBe(400);
    });
  });

  describe('getRoundTripDetails', () => {
    it('should return formatted round trip details', async () => {
      const mockRouteResponse = {
        routes: [
          {
            waypoints: [{ name: 'Start', coordinates: [10.0, 50.0] }],
            points: {
              coordinates: [
                [10.0, 50.0],
                [10.1, 50.1],
                [10.0, 50.0],
              ],
            },
            instructions: [
              { text: 'Start at origin', distance: 0, time: 0 },
              { text: 'Turn right', distance: 1000, time: 60 },
            ],
            travel_time: 1200,
            travel_distance: 15000,
            locale: 'en',
          },
        ],
      };

      mockApiResponse = mockRouteResponse;

      const parameters: RoundTripParameters = {
        transport: 'bike',
        type: 'scenic',
        departure: { coordinates: { longitude: 10.0, latitude: 50.0 } },
        range: 1800,
        locale: 'en',
        avoid: [],
        profile: 'mountain',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 42,
      };

      const result = await getRoundTripDetails(parameters);

      expect(result).not.toHaveProperty('error');
      expect(result).toHaveProperty('waypoints');
    });

    it('should return error when getRoundTripApiResponse fails', async () => {
      mockApiResponse = {
        error: 'Round trip API failed',
        status_code: 500,
      };

      const parameters: RoundTripParameters = {
        transport: 'car',
        type: 'fastest',
        departure: { coordinates: { longitude: 10.0, latitude: 50.0 } },
        range: 3600,
        locale: 'en',
        avoid: [],
        profile: 'city',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripDetails(parameters);

      expect(result).toHaveProperty('error');
      expect((result as any).error).toBe('Round trip API failed');
      expect((result as any).status_code).toBe(500);
    });
  });

  describe('getRoundTripCoordinates', () => {
    it('should return coordinate path for round trip', async () => {
      const mockRouteResponse = {
        routes: [
          {
            points: {
              coordinates: [
                [10.0, 50.0, 100],
                [10.1, 50.1, 105],
                [10.0, 50.0, 100],
              ],
            },
            travel_time: 900,
            travel_distance: 10000,
          },
        ],
      };

      mockApiResponse = mockRouteResponse;

      const parameters: RoundTripParameters = {
        transport: 'pedestrian',
        type: 'shortest',
        departure: { coordinates: { longitude: 10.0, latitude: 50.0 } },
        range: 5000,
        locale: 'en',
        avoid: [],
        profile: 'walk',
        number_of_routes: 1,
        terrain: true,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripCoordinates(parameters);

      expect(result).not.toHaveProperty('error');
      expect(Array.isArray(result)).toBe(true);

      const coords = result as [number, number][];
      expect(coords).toHaveLength(3);
      expect(coords[0]).toEqual([10.0, 50.0]);
      expect(coords[2]).toEqual([10.0, 50.0]); // Round trip returns to start
    });

    it('should return error when coordinates not available', async () => {
      const mockRouteResponse = {
        routes: [
          {
            travel_time: 900,
            travel_distance: 10000,
          },
        ],
      };

      mockApiResponse = mockRouteResponse;

      const parameters: RoundTripParameters = {
        transport: 'car',
        type: 'fastest',
        departure: { coordinates: { longitude: 10.0, latitude: 50.0 } },
        range: 3600,
        locale: 'en',
        avoid: [],
        profile: 'city',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripCoordinates(parameters);

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Round trip coordinates are not available.');
      expect((result as any).status_code).toBe(500);
    });
  });

  describe('getRoundTripFrame', () => {
    it('should generate map frame for round trip', async () => {
      const mockRouteResponse = {
        routes: [
          {
            points: {
              coordinates: [
                [10.0, 50.0],
                [10.1, 50.1],
                [10.0, 50.0],
              ],
            },
            travel_time: 1200,
            travel_distance: 15000,
          },
        ],
      };

      mockApiResponse = mockRouteResponse;

      const parameters: RoundTripParameters = {
        transport: 'bike',
        type: 'fastest',
        departure: { coordinates: { longitude: 10.0, latitude: 50.0 } },
        range: 1800,
        locale: 'en',
        avoid: [],
        profile: 'city',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripFrame(parameters, 'png');

      expect(staticMapRender.getRenderedPath).toHaveBeenCalled();
      expect(result).toBeInstanceOf(Uint8Array);
    });

    it('should propagate coordinate errors to frame rendering', async () => {
      mockApiResponse = { routes: [] };

      const parameters: RoundTripParameters = {
        transport: 'car',
        type: 'fastest',
        departure: { coordinates: { longitude: 0, latitude: 0 } },
        range: 1000,
        locale: 'en',
        avoid: [],
        profile: 'city',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripFrame(parameters, 'png');

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Unable to compute round trip route');
      expect((result as any).status_code).toBe(404);
    });
  });

  describe('parameter conversion', () => {
    it('should include all round trip parameters in request payload', async () => {
      const mockRouteResponse = {
        routes: [
          {
            points: { coordinates: [[10.0, 50.0]] },
            travel_time: 1800,
            travel_distance: 20000,
          },
        ],
      };

      mockApiResponse = mockRouteResponse;

      const parameters: RoundTripParameters = {
        transport: 'bike',
        type: 'scenic',
        departure: { coordinates: { longitude: 10.0, latitude: 50.0 } },
        range: 7200,
        locale: 'de',
        avoid: ['highway', 'toll'],
        profile: 'road',
        number_of_routes: 2,
        terrain: true,
        departure_time: 1640000000,
        random_seed: 123,
      };

      await getRoundTripApiResponse(parameters);

      expect(requests.fetchApiResponse).toHaveBeenCalled();
      const callArgs = vi.mocked(requests.fetchApiResponse).mock.calls[0];
      const payload = callArgs[1] as any;

      expect(payload).toHaveProperty('transport', 'bike');
      expect(payload).toHaveProperty('type', 'scenic');
      expect(payload).toHaveProperty('avoid', ['highway', 'toll']);
      expect(payload).toHaveProperty('profile', 'road');
      expect(payload).toHaveProperty('alternatives', 1); // number_of_routes - 1
      expect(payload).toHaveProperty('locale', 'de');
      expect(payload).toHaveProperty('departure_time', 1640000000);
      expect(payload).toHaveProperty('roundtrip');
      expect(payload.roundtrip).toHaveProperty('range', 7200);
      expect(payload.roundtrip).toHaveProperty('random', 123);
    });
  });

  describe('getRoundTripDetails edge cases', () => {
    it('should handle missing points.coordinates gracefully', async () => {
      const mockRouteResponse = {
        routes: [
          {
            waypoints: [{ name: 'Start', coordinates: [10.0, 50.0] }],
            travel_time: 1800,
            travel_distance: 20000,
            locale: 'en',
          },
        ],
      };

      mockApiResponse = mockRouteResponse;

      const parameters: RoundTripParameters = {
        transport: 'car',
        type: 'fastest',
        departure: { coordinates: { longitude: 10.0, latitude: 50.0 } },
        range: 1800,
        locale: 'en',
        avoid: [],
        profile: 'city',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripDetails(parameters);

      expect(result).not.toHaveProperty('error');
      // Should handle missing coordinates without crashing
    });

    it('should handle points without coordinates property', async () => {
      const mockRouteResponse = {
        routes: [
          {
            waypoints: [{ name: 'Start', coordinates: [10.0, 50.0] }],
            points: {}, // No coordinates
            travel_time: 1800,
            travel_distance: 20000,
            locale: 'en',
          },
        ],
      };

      mockApiResponse = mockRouteResponse;

      const parameters: RoundTripParameters = {
        transport: 'car',
        type: 'fastest',
        departure: { coordinates: { longitude: 10.0, latitude: 50.0 } },
        range: 1800,
        locale: 'en',
        avoid: [],
        profile: 'city',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripDetails(parameters);

      expect(result).not.toHaveProperty('error');
    });
  });
});
