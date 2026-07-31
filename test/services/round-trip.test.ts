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
let mockApiResponse: any = null;

vi.spyOn(requests, 'fetchApiResponse').mockImplementation(async (url: string, _payload: any): Promise<any> => {
  if (mockApiResponse) {
    return mockApiResponse;
  }
  // Hermetic guard: never fall through to the live API from tests.
  return { error: `Unmocked fetchApiResponse call in test: ${url}`, status_code: 599 };
});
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
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripCoordinates(parameters);

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Round trip coordinates are not available.');
      expect((result as any).status_code).toBe(500);
    });

    it('should propagate API errors from getRoundTripCoordinates', async () => {
      mockApiResponse = { error: 'Round trip service unavailable', status_code: 503 };

      const parameters: RoundTripParameters = {
        transport: 'car',
        type: 'fastest',
        departure: { coordinates: { longitude: 10.0, latitude: 50.0 } },
        range: 3600,
        locale: 'en',
        avoid: [],
        profile: 'city',
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripCoordinates(parameters);

      expect(result).toHaveProperty('error');
      expect((result as any).error).toBe('Round trip service unavailable');
      expect((result as any).status_code).toBe(503);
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
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripFrame(parameters, 'png');

      expect(staticMapRender.getRenderedPath).toHaveBeenCalled();
      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        // getRoundTripFrame now returns the rendered image plus the route details.
        expect(result.image).toBeInstanceOf(Uint8Array);
        expect(result.info).toBeDefined();
        expect(result.info.waypoints).toBeDefined();
      }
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
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripFrame(parameters, 'png');

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Unable to compute round trip route');
      expect((result as any).status_code).toBe(404);
    });

    it('should return an error when the round trip route has no coordinates', async () => {
      mockApiResponse = {
        routes: [
          {
            waypoints: [{ name: 'Start', coordinates: [10.0, 50.0] }],
            // no points.coordinates
            travel_time: 1200,
            travel_distance: 15000,
          },
        ],
      };

      const parameters: RoundTripParameters = {
        transport: 'bike',
        type: 'fastest',
        departure: { coordinates: { longitude: 10.0, latitude: 50.0 } },
        range: 1800,
        locale: 'en',
        avoid: [],
        profile: 'city',
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripFrame(parameters, 'png');

      expect(result).toHaveProperty('error');
      expect((result as any).error).toBe('Round trip coordinates are not available.');
      expect((result as any).status_code).toBe(500);
    });

    it('should propagate rendering errors from getRoundTripFrame', async () => {
      mockApiResponse = {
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
      vi.mocked(staticMapRender.getRenderedPath).mockResolvedValueOnce({
        error: 'Rendering service unavailable',
        status_code: 502,
      } as any);

      const parameters: RoundTripParameters = {
        transport: 'bike',
        type: 'fastest',
        departure: { coordinates: { longitude: 10.0, latitude: 50.0 } },
        range: 1800,
        locale: 'en',
        avoid: [],
        profile: 'city',
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripFrame(parameters, 'png');

      expect(result).toHaveProperty('error');
      expect((result as any).error).toBe('Rendering service unavailable');
      expect((result as any).status_code).toBe(502);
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
        // Use car + scenic so the sanitizer keeps `type` unchanged
        // (bike + scenic would be downgraded to "fastest" by sanitizeRoutingType).
        transport: 'car',
        type: 'scenic',
        departure: { coordinates: { longitude: 10.0, latitude: 50.0 } },
        range: 7200,
        locale: 'de',
        avoid: ['highway', 'toll'],
        profile: 'road',
        terrain: true,
        departure_time: 1640000000,
        random_seed: 123,
      };

      await getRoundTripApiResponse(parameters);

      expect(requests.fetchApiResponse).toHaveBeenCalled();
      const callArgs = vi.mocked(requests.fetchApiResponse).mock.calls[0];
      const payload = callArgs[1] as any;

      expect(payload).toHaveProperty('transport', 'car');
      expect(payload).toHaveProperty('type', 'scenic');
      expect(payload).toHaveProperty('avoid', ['highway', 'toll']);
      expect(payload).toHaveProperty('profile', 'road');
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
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripDetails(parameters);

      expect(result).not.toHaveProperty('error');
    });
  });

  describe('vehicle profile flattening', () => {
    const mockRouteResponse = {
      routes: [
        {
          waypoints: [
            { name: 'Berlin', coordinates: [13.405, 52.52] },
            { name: 'Berlin', coordinates: [13.405, 52.52] },
          ],
          points: { coordinates: [[13.405, 52.52]] },
          travel_time: 3600,
          travel_distance: 50000,
          locale: 'en',
        },
      ],
    };

    it('should flatten truck vehicle profile into the API payload', async () => {
      let capturedPayload: any = null;
      vi.spyOn(requests, 'fetchApiResponse').mockImplementationOnce(async (_url, payload: any) => {
        capturedPayload = payload;
        return mockRouteResponse;
      });

      const parameters: RoundTripParameters = {
        departure: { coordinates: { longitude: 13.405, latitude: 52.52 } },
        transport: 'truck',
        type: 'shortest',
        range: 30000,
        locale: 'en',
        avoid: ['unpaved'],
        profile: 'city',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 0,
        vehicle: {
          mass: 38000,
          axle: 11500,
          height: 410,
          length: 2400,
          width: 255,
          fuel: 'diesel',
        },
      } as RoundTripParameters;

      const result = await getRoundTripApiResponse(parameters);

      expect(result).not.toHaveProperty('error');
      expect(capturedPayload).toBeDefined();
      expect(capturedPayload.vehicle).toBeDefined();
      expect(capturedPayload.vehicle.mass).toBe(38000);
      expect(capturedPayload.vehicle.axle).toBe(11500);
      expect(capturedPayload.vehicle.height).toBe(410);
      expect(capturedPayload.vehicle.length).toBe(2400);
      expect(capturedPayload.vehicle.width).toBe(255);
      expect(capturedPayload.vehicle.fuel).toBe('diesel');
      // ev fields are absent because no `ev` block was provided.
      expect(capturedPayload.vehicle.range).toBeUndefined();
    });

    it('should flatten EV vehicle.ev block (range + SoC) into the API payload', async () => {
      let capturedPayload: any = null;
      vi.spyOn(requests, 'fetchApiResponse').mockImplementationOnce(async (_url, payload: any) => {
        capturedPayload = payload;
        return mockRouteResponse;
      });

      const parameters: RoundTripParameters = {
        departure: { coordinates: { longitude: 13.405, latitude: 52.52 } },
        transport: 'car',
        type: 'fastest',
        range: 3600,
        locale: 'en',
        avoid: [],
        profile: 'city',
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 0,
        vehicle: {
          mass: 2100,
          fuel: 'electric',
          ev: {
            range: 350000,
            departure_soc: 0.8,
            destination_soc: 0.2,
            chargerArrival_soc: 0.1,
            chargerDeparture_soc: 0.8,
            charger_overhead: 7,
          },
        },
      } as RoundTripParameters;

      const result = await getRoundTripApiResponse(parameters);

      expect(result).not.toHaveProperty('error');
      expect(capturedPayload).toBeDefined();
      expect(capturedPayload.vehicle).toBeDefined();
      expect(capturedPayload.vehicle.fuel).toBe('electric');
      expect(capturedPayload.vehicle.range).toBe(350000);
      expect(capturedPayload.vehicle.departure_soc).toBe(0.8);
      expect(capturedPayload.vehicle.destination_soc).toBe(0.2);
      expect(capturedPayload.vehicle.chargerArrival_soc).toBe(0.1);
      expect(capturedPayload.vehicle.chargerDeparture_soc).toBe(0.8);
      expect(capturedPayload.vehicle.charger_overhead).toBe(7);
    });

    it('should let vehicle.profile override the top-level profile in the payload', async () => {
      let capturedPayload: any = null;
      vi.spyOn(requests, 'fetchApiResponse').mockImplementationOnce(async (_url, payload: any) => {
        capturedPayload = payload;
        return mockRouteResponse;
      });

      const parameters: RoundTripParameters = {
        departure: { coordinates: { longitude: 13.405, latitude: 52.52 } },
        transport: 'bike',
        type: 'economic',
        range: 3600,
        locale: 'en',
        avoid: [],
        profile: 'city', // top-level
        number_of_routes: 1,
        terrain: false,
        departure_time: 0,
        random_seed: 0,
        vehicle: {
          profile: 'city_pedelec', // overrides top-level
          fuel: 'electric', // required by VehicleSpecSchema
        },
      } as RoundTripParameters;

      const result = await getRoundTripApiResponse(parameters);

      expect(result).not.toHaveProperty('error');
      expect(capturedPayload).toBeDefined();
      // Top-level `profile` resolved to the vehicle override.
      expect(capturedPayload.profile).toBe('city_pedelec');
      expect(capturedPayload.vehicle).toBeDefined();
      expect(capturedPayload.vehicle.profile).toBe('city_pedelec');
    });

    it('should omit the vehicle block entirely when parameters.vehicle is undefined', async () => {
      let capturedPayload: any = null;
      vi.spyOn(requests, 'fetchApiResponse').mockImplementationOnce(async (_url, payload: any) => {
        capturedPayload = payload;
        return mockRouteResponse;
      });

      const parameters: RoundTripParameters = {
        departure: { coordinates: { longitude: 13.405, latitude: 52.52 } },
        transport: 'pedestrian',
        type: 'fastest',
        range: 1800,
        locale: 'en',
        avoid: [],
        profile: 'walk',
        terrain: false,
        departure_time: 0,
        random_seed: 0,
      };

      const result = await getRoundTripApiResponse(parameters);

      expect(result).not.toHaveProperty('error');
      expect(capturedPayload).toBeDefined();
      expect('vehicle' in capturedPayload).toBe(false);
      // Top-level `profile` is unchanged when no vehicle.profile is provided.
      expect(capturedPayload.profile).toBe('walk');
    });
  });
});
