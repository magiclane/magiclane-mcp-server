/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { getIsochroneContent, getIsochroneFrame } from '../../src/services/isochrone.js';
import type { IsochroneParameters, IsochroneResponse } from '../../src/schemas/isochrone-parameters.js';
import * as requests from '../../src/utils/requests.js';
import * as search from '../../src/services/search.js';

// Mock the requests module
let mockApiResponse: any = null;

vi.spyOn(requests, 'fetchApiResponse').mockImplementation(async (url: string, _payload: any): Promise<any> => {
  if (mockApiResponse) {
    return mockApiResponse;
  }
  // Hermetic guard: never fall through to the live API from tests.
  return { error: `Unmocked fetchApiResponse call in test: ${url}`, status_code: 599 };
});

// Mock search service so coordinate/text departure resolution never hits real APIs
vi.spyOn(search, 'getLocation').mockResolvedValue({
  name: 'Test Location',
  coordinates: [2.3522, 48.8566],
} as any);

describe('Isochrone Service', () => {
  beforeEach(() => {
    mockApiResponse = null;
    vi.mocked(search.getLocation).mockResolvedValue({
      name: 'Test Location',
      coordinates: [2.3522, 48.8566],
    } as any);
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('should calculate car isochrone', async () => {
    const mockIsochroneResponse = {
      routes: [
        {
          distance: 15000,
          time: 900,
          bbox: [2.2, 48.7, 2.5, 49.0],
          points: {
            type: 'polyline',
            polyline: 'u{~vFswjM_@_@_@_@_@_@_@_@',
            coordinates: [
              [2.3, 48.8, 0],
              [2.4, 48.8, 0],
              [2.4, 48.9, 0],
              [2.3, 48.9, 0],
              [2.3, 48.8, 0],
            ],
          },
        },
      ],
    };

    mockApiResponse = mockIsochroneResponse;

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      ranges: [300, 600, 900],
      avoid: [],
      locale: 'en',
    };

    const result = await getIsochroneContent(parameters);

    expect(result).not.toHaveProperty('error');
    if ('error' in result) {
      throw new Error(`Isochrone failed: ${result.error}`);
    }
    expect(result.isochrones[0].points).toBeDefined();
    expect(result.isochrones[0].points.coordinates).toBeDefined();
    expect(result.isochrones[0].bbox).toBeDefined();
    expect(result.isochrones[0].bbox).toHaveLength(4);
  });

  it('should calculate bike isochrone with fitness', async () => {
    const mockBikeIsochroneResponse = {
      routes: [
        {
          distance: 8000,
          time: 1200,
          bbox: [16.3, 48.2, 16.4, 48.3],
          points: {
            type: 'lineString',
            polyline: 'o}dpFqvjpAaBcBcBaB',
            coordinates: [
              [16.3, 48.2, 0],
              [16.4, 48.2, 0],
              [16.4, 48.3, 0],
              [16.3, 48.3, 0],
              [16.3, 48.2, 0],
            ],
          },
        } as IsochroneResponse,
      ],
    };

    mockApiResponse = mockBikeIsochroneResponse;

    const parameters: IsochroneParameters = {
      transport: 'bike',
      type: 'fastest',
      departure: {
        coordinates: { longitude: 16.373819, latitude: 48.208176 },
      },
      ranges: [600, 1200],
      avoid: [],
      locale: 'en',
    };

    const result = await getIsochroneContent(parameters);

    expect(result).not.toHaveProperty('error');
    if ('error' in result) {
      throw new Error(`Isochrone failed: ${result.error}`);
    }
    expect(result.isochrones[0].distance).toBeGreaterThan(0);
    expect(result.isochrones[0].time).toBeGreaterThan(0);
    expect(result.isochrones[0].distance).toBeLessThanOrEqual(15000);
  });

  it('should calculate pedestrian isochrone', async () => {
    const mockPedestrianResponse = {
      routes: [
        {
          distance: 3000,
          time: 600,
          bbox: [-0.1, 51.5, -0.05, 51.52],
          points: {
            type: 'polyline',
            polyline: 'gfh~Fj`a@cBmAqAmB',
            coordinates: [
              [-0.1, 51.5, 0],
              [-0.05, 51.5, 0],
              [-0.05, 51.52, 0],
              [-0.1, 51.52, 0],
              [-0.1, 51.5, 0],
            ],
          },
        },
      ],
    };

    mockApiResponse = mockPedestrianResponse;

    const parameters: IsochroneParameters = {
      transport: 'pedestrian',
      type: 'fastest',
      departure: {
        coordinates: { longitude: -0.127765, latitude: 51.507446 },
      },
      ranges: [300, 600],
      avoid: [],
      locale: 'en',
    };

    const result = await getIsochroneContent(parameters);

    expect(result).not.toHaveProperty('error');
    if ('error' in result) {
      throw new Error(`Isochrone failed: ${result.error}`);
    }
    expect(result.isochrones[0].distance).toBeLessThanOrEqual(5000);
    expect(result.isochrones[0].time).toBeLessThanOrEqual(900);
    expect(result.isochrones[0].points).toBeDefined();
    expect(result.isochrones[0].bbox).toBeDefined();
  });

  it('should handle empty isochrone response', async () => {
    mockApiResponse = { result: null };

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        location: {
          text: 'Invalid Location',
          reference_location: {
            coordinates: { longitude: 0, latitude: 0 },
          },
          target: 'addresses',
          locale: 'en',
          limit: 5,
        },
      },
      ranges: [300],
      avoid: [],
      locale: 'en',
    };

    const result = await getIsochroneContent(parameters);

    expect(result).toHaveProperty('error');
    expect(
      (result as any).error.includes('Unable to resolve location') ||
        (result as any).error.includes('Unable to compute isochrone using these input parameters.') ||
        (result as any).error.includes('Isochrone API request failed')
    ).toBe(true);
    expect((result as any).status_code).toBe(404);
  });

  it('should handle isochrone with avoidance parameters', async () => {
    const mockAvoidanceResponse = {
      routes: [
        {
          distance: 900,
          time: 700,
          bbox: [2.2, 48.7, 2.6, 49.1],
          points: {
            type: 'lineString',
            polyline: 'w{~vFmwjMaBcBcBaBaBcB',
            coordinates: [
              [2.2, 48.7, 0],
              [2.6, 48.7, 0],
              [2.6, 49.1, 0],
              [2.2, 49.1, 0],
              [2.2, 48.7, 0],
            ],
          },
        },
      ],
    };

    mockApiResponse = mockAvoidanceResponse;

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      ranges: [900],
      avoid: ['highway', 'toll'],
      locale: 'en',
    };

    const result = await getIsochroneContent(parameters);

    expect(result).not.toHaveProperty('error');
    if ('error' in result) {
      throw new Error(`Isochrone failed: ${result.error}`);
    }
    expect(result.isochrones[0].distance).toBeGreaterThanOrEqual(850);
    expect(result.isochrones[0].time).toBeGreaterThanOrEqual(650);
    expect(result.isochrones[0].bbox).toBeDefined();
    expect(result.isochrones[0].bbox).toHaveLength(4);
  });

  it('should generate isochrone frame successfully', async () => {
    const mockIsochroneResponse = {
      routes: [
        {
          distance: 15000,
          time: 900,
          bbox: [2.2, 48.7, 2.5, 49.0],
          points: {
            type: 'polyline',
            polyline: 'u{~vFswjM_@_@_@_@_@_@_@_@',
            coordinates: [
              [2.3, 48.8, 0],
              [2.4, 48.8, 0],
              [2.4, 48.9, 0],
              [2.3, 48.9, 0],
              [2.3, 48.8, 0],
            ],
          },
        },
      ],
    };

    mockApiResponse = mockIsochroneResponse;

    // Mock the getRenderedPath function
    const mockRenderResult = new Uint8Array([0x89, 0x50, 0x4e, 0x47]); // PNG header bytes

    vi.spyOn(await import('../../src/services/static-map-render.js'), 'getRenderedPath').mockResolvedValue(
      mockRenderResult
    );

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      ranges: [300, 600, 900],
      avoid: [],
      locale: 'en',
    };

    const result = await getIsochroneFrame(parameters, 'png');

    expect(result).toBeDefined();
    expect(result).not.toHaveProperty('error');
    if (!('error' in result)) {
      // getIsochroneFrame now returns the rendered image plus the isochrone details.
      expect(result.image).toBeInstanceOf(Uint8Array);
      expect(result.image.length).toBeGreaterThan(0);
      expect(result.info).toBeDefined();
      expect(result.info.isochrones[0].points).toBeDefined();
    }
  });

  it('should propagate rendering errors from getIsochroneFrame', async () => {
    mockApiResponse = {
      routes: [
        {
          distance: 15000,
          time: 900,
          bbox: [2.2, 48.7, 2.5, 49.0],
          points: {
            type: 'polyline',
            polyline: 'u{~vFswjM_@_@_@_@',
            coordinates: [
              [2.3, 48.8, 0],
              [2.4, 48.9, 0],
              [2.3, 48.8, 0],
            ],
          },
        },
      ],
    };

    vi.spyOn(await import('../../src/services/static-map-render.js'), 'getRenderedPath').mockResolvedValue({
      error: 'Rendering service unavailable',
      status_code: 502,
    } as any);

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      ranges: [900],
      avoid: [],
      locale: 'en',
    };

    const result = await getIsochroneFrame(parameters, 'png');

    expect(result).toHaveProperty('error');
    expect((result as any).error).toBe('Rendering service unavailable');
    expect((result as any).status_code).toBe(502);
  });

  it('should handle errors in isochrone frame generation', async () => {
    mockApiResponse = {
      error: 'Unable to generate an isochrone, the departure coordinate or location was not found.',
      status_code: 404,
    };

    const parameters: IsochroneParameters = {
      departure: {
        location: {
          text: 'Rome',
          reference_location: { location_text: 'Italy' },
          target: 'cities',
          locale: 'en',
          limit: 5,
        },
      },
      type: 'fastest',
      transport: 'car',
      ranges: [300],
      avoid: [],
      locale: 'en',
    };

    const result = await getIsochroneFrame(parameters, 'png');

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain(
      'Unable to generate an isochrone, the departure coordinate or location was not found.'
    );
    expect((result as any).status_code).toBe(404);
  });

  it('should handle departure location not found (empty results)', async () => {
    mockApiResponse = { routes: [] };

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        coordinates: { longitude: 0, latitude: 0 },
      },
      ranges: [300],
      avoid: [],
      locale: 'en',
    };

    const result = await getIsochroneContent(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toBe('Unable to compute isochrone using these input parameters.');
    expect((result as any).status_code).toBe(404);
  });

  it('should handle departure location not specified (no coordinates or text)', async () => {
    vi.mocked(search.getLocation).mockResolvedValueOnce({
      error: 'Location text is empty',
      status_code: 400,
    } as any);

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        location: {
          text: '',
          reference_location: { location_text: 'France' },
          target: 'addresses',
          locale: 'en',
          limit: 5,
        },
      },
      ranges: [300],
      avoid: [],
      locale: 'en',
    };

    const result = await getIsochroneContent(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toBe('Location text is empty');
    expect((result as any).status_code).toBe(400);
  });

  it('should handle waypoints resolution failure (empty waypoints array)', async () => {
    mockApiResponse = { routes: [] };

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      ranges: [300],
      avoid: [],
      locale: 'en',
    };

    const result = await getIsochroneContent(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toBe('Unable to compute isochrone using these input parameters.');
    expect((result as any).status_code).toBe(404);
  });

  it('should handle API returning routes with length 0', async () => {
    mockApiResponse = { routes: [] };

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        location: {
          text: 'Paris',
          reference_location: {
            coordinates: { longitude: 2.3522, latitude: 48.8566 },
          },
          target: 'cities',
          locale: 'en',
          limit: 5,
        },
      },
      ranges: [300],
      avoid: [],
      locale: 'en',
    };

    const result = await getIsochroneContent(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toBe('Unable to compute isochrone using these input parameters.');
    expect((result as any).status_code).toBe(404);
  });

  it('should handle API returning undefined routes', async () => {
    mockApiResponse = {};

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        coordinates: { longitude: 13.405, latitude: 52.52 },
      },
      ranges: [600],
      avoid: [],
      locale: 'en',
    };

    const result = await getIsochroneContent(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toBe('Unable to compute isochrone using these input parameters.');
    expect((result as any).status_code).toBe(404);
  });

  it('should handle API returning empty routes array', async () => {
    mockApiResponse = { routes: [] };

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        coordinates: { longitude: 0, latitude: 0 },
      },
      ranges: [600],
      avoid: [],
      locale: 'en',
    };

    const result = await getIsochroneContent(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toBe('Unable to compute isochrone using these input parameters.');
    expect((result as any).status_code).toBe(404);
  });

  it('should handle error response from isochrone API', async () => {
    mockApiResponse = { error: 'Invalid parameters', status_code: 400 };

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        coordinates: { longitude: 13.405, latitude: 52.52 },
      },
      ranges: [600],
      avoid: [],
      locale: 'en',
    };

    const result = await getIsochroneContent(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toBe('Isochrone API request failed: Invalid parameters');
    expect((result as any).status_code).toBe(400);
  });

  it('should flatten truck vehicle profile (dimensions, weight, axle) into the API payload', async () => {
    const mockIsochroneResponse = {
      routes: [
        {
          distance: 5000,
          time: 600,
          bbox: [2.2, 48.7, 2.5, 49.0],
          points: { type: 'polyline', polyline: 'abc', coordinates: [[2.3, 48.8, 0]] },
        },
      ],
    };

    // Capture the payload that reaches fetchApiResponse so we can assert vehicle flattening.
    let capturedPayload: any = null;
    vi.spyOn(requests, 'fetchApiResponse').mockImplementationOnce(async (_url, payload: any) => {
      capturedPayload = payload;
      return mockIsochroneResponse;
    });

    const parameters: IsochroneParameters = {
      transport: 'truck',
      type: 'shortest',
      departure: { coordinates: { longitude: 4.4777, latitude: 51.9244 } },
      ranges: [10000],
      avoid: ['unpaved'],
      locale: 'en',
      vehicle: {
        mass: 38000,
        axle: 11500,
        height: 410,
        length: 2400,
        width: 255,
        fuel: 'diesel',
      },
    } as IsochroneParameters;

    const result = await getIsochroneContent(parameters);

    expect(result).not.toHaveProperty('error');
    expect(capturedPayload).toBeDefined();
    expect(capturedPayload.vehicle).toBeDefined();
    expect(capturedPayload.vehicle.mass).toBe(38000);
    expect(capturedPayload.vehicle.axle).toBe(11500);
    expect(capturedPayload.vehicle.height).toBe(410);
    expect(capturedPayload.vehicle.length).toBe(2400);
    expect(capturedPayload.vehicle.width).toBe(255);
    expect(capturedPayload.vehicle.fuel).toBe('diesel');
    // ev fields must be undefined when no `ev` block was provided.
    expect(capturedPayload.vehicle.range).toBeUndefined();
    expect(capturedPayload.vehicle.departure_soc).toBeUndefined();
  });

  it('should flatten EV vehicle.ev block (range, SoC thresholds) into the API payload', async () => {
    const mockIsochroneResponse = {
      routes: [
        {
          distance: 200000,
          time: 7200,
          bbox: [2.0, 48.0, 3.0, 49.5],
          points: { type: 'polyline', polyline: 'def', coordinates: [[2.5, 48.5, 0]] },
        },
      ],
    };

    let capturedPayload: any = null;
    vi.spyOn(requests, 'fetchApiResponse').mockImplementationOnce(async (_url, payload: any) => {
      capturedPayload = payload;
      return mockIsochroneResponse;
    });

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
      ranges: [3600],
      avoid: [],
      locale: 'en',
      vehicle: {
        mass: 2100,
        fuel: 'electric',
        ev: {
          range: 350000,
          departure_soc: 0.8,
          destination_soc: 0.2,
        },
      },
    } as IsochroneParameters;

    const result = await getIsochroneContent(parameters);

    expect(result).not.toHaveProperty('error');
    expect(capturedPayload).toBeDefined();
    expect(capturedPayload.vehicle).toBeDefined();
    expect(capturedPayload.vehicle.fuel).toBe('electric');
    expect(capturedPayload.vehicle.range).toBe(350000);
    expect(capturedPayload.vehicle.departure_soc).toBe(0.8);
    expect(capturedPayload.vehicle.destination_soc).toBe(0.2);
  });

  it('should omit the vehicle block entirely when parameters.vehicle is undefined', async () => {
    const mockIsochroneResponse = {
      routes: [
        {
          distance: 1000,
          time: 300,
          bbox: [2.3, 48.8, 2.4, 48.9],
          points: { type: 'polyline', polyline: 'ghi', coordinates: [[2.35, 48.85, 0]] },
        },
      ],
    };

    let capturedPayload: any = null;
    vi.spyOn(requests, 'fetchApiResponse').mockImplementationOnce(async (_url, payload: any) => {
      capturedPayload = payload;
      return mockIsochroneResponse;
    });

    const parameters: IsochroneParameters = {
      transport: 'pedestrian',
      type: 'fastest',
      departure: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
      ranges: [600],
      avoid: [],
      locale: 'en',
    };

    const result = await getIsochroneContent(parameters);

    expect(result).not.toHaveProperty('error');
    expect(capturedPayload).toBeDefined();
    expect('vehicle' in capturedPayload).toBe(false);
  });

  describe('request fields', () => {
    const mockResponse = {
      routes: [
        {
          distance: 5000,
          time: 5000,
          bbox: [5.0, 52.0, 5.2, 52.2],
          points: { type: 'LineString', coordinates: [[5.1, 52.1]] },
        },
      ],
    };

    async function capture(parameters: IsochroneParameters): Promise<any> {
      let payload: any = null;
      vi.spyOn(requests, 'fetchApiResponse').mockImplementationOnce(async (_url, body: any) => {
        payload = body;
        return mockResponse;
      });
      const result = await getIsochroneContent(parameters);
      expect(result).not.toHaveProperty('error');
      return payload;
    }

    const base = {
      transport: 'car',
      type: 'fastest',
      departure: { coordinates: { longitude: 5.1214, latitude: 52.0907 } },
      ranges: [5000],
      avoid: [],
      locale: 'en',
    } as IsochroneParameters;

    it('sends an electric energy isochrone with its battery and consumption', async () => {
      const payload = await capture({
        ...base,
        type: 'economic',
        vehicle: {
          fuel: 'electric',
          ev: {
            batt_capacity: 78000,
            consumption: 154,
            departure_soc: 0.8,
            destination_soc: 0.2,
            battery_health: 0.9,
            outside_temperature: -5,
            heat_pump: true,
            // Routing-only: the Isochrones API rejects it, so it is never sent.
            dc_max_power: 170000,
          } as any,
        },
      });

      expect(payload.type).toBe('economic');
      expect(payload.vehicle).toMatchObject({
        fuel: 'electric',
        batt_capacity: 78000,
        consumption: 154,
        departure_soc: 0.8,
        destination_soc: 0.2,
        battery_health: 0.9,
        outside_temperature: -5,
        heat_pump: true,
      });
      expect(payload.vehicle).not.toHaveProperty('dc_max_power');
    });

    it('sends the top-level profile as vehicle.profile, the vehicle one first', async () => {
      const bike = { ...base, transport: 'bike' } as IsochroneParameters;

      expect((await capture({ ...bike, profile: 'mountain' })).vehicle).toEqual({ profile: 'mountain' });
      const both = await capture({ ...bike, profile: 'mountain', vehicle: { fuel: 'petrol', profile: 'road' } });
      expect(both.vehicle.profile).toBe('road');
    });

    it('sends the isochrone options only when they are set', async () => {
      const set = await capture({
        ...base,
        fitness_factor: 0.7,
        emergency: true,
        avoid_geofence_areas: ['token-a'],
        avoid_geofence_anti_areas: ['token-b'],
        unreliable_maneuver_penalty: 0.2,
      });
      expect(set).toMatchObject({
        fitness: 0.7,
        emergency: true,
        avoid_geofence_areas: ['token-a'],
        avoid_geofence_anti_areas: ['token-b'],
        unreliable_maneuver_penalty: 0.2,
      });

      const unset = JSON.parse(JSON.stringify(await capture(base)));
      for (const key of [
        'fitness',
        'emergency',
        'avoid_geofence_areas',
        'avoid_geofence_anti_areas',
        'unreliable_maneuver_penalty',
      ]) {
        expect(unset).not.toHaveProperty(key);
      }
    });
  });

  describe('several ranges', () => {
    const area = (range: number, lon: number) => ({
      distance: range,
      time: range,
      bbox: [lon, 48.8, lon + 0.1, 48.9],
      points: { type: 'LineString', coordinates: [[lon, 48.8]] },
    });
    /** An area about 7 km wide and 11 km high. */
    const wide = (range: number, lon: number) => ({
      ...area(range, lon),
      points: {
        type: 'LineString',
        coordinates: [
          [lon, 48.8],
          [lon + 0.1, 48.8],
          [lon + 0.1, 48.9],
          [lon, 48.8],
        ],
      },
    });
    const parameters = {
      transport: 'car',
      type: 'fastest',
      departure: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
      ranges: [600, 1800, 1200],
      avoid: [],
      locale: 'en',
    } as IsochroneParameters;

    it('returns every isochrone, in the order of the ranges', async () => {
      const areas = [wide(600, 2.1), wide(1800, 2.2), wide(1200, 2.3)];
      mockApiResponse = { routes: areas };

      const result = await getIsochroneContent(parameters);

      expect(result).toEqual({ isochrones: areas });
    });

    it('renders the outermost isochrone and returns all of them', async () => {
      mockApiResponse = { routes: [area(600, 2.1), area(1800, 2.2), area(1200, 2.3)] };
      const render = vi
        .spyOn(await import('../../src/services/static-map-render.js'), 'getRenderedPath')
        .mockResolvedValue(new Uint8Array([1]));

      const result = await getIsochroneFrame(parameters, 'png');

      expect(render).toHaveBeenCalledWith([[2.2, 48.8]], 'png');
      expect(result).toMatchObject({
        info: { isochrones: [{ distance: 600 }, { distance: 1800 }, { distance: 1200 }] },
      });
    });
  });

  describe('a departure on a road the vehicle cannot leave', () => {
    /** An area around [lon, lat], `size` degrees wide and high (0.0005 is about 50 m). */
    const areaAt = (range: number, [lon, lat]: number[], size: number) => ({
      distance: range,
      time: range,
      bbox: [lon, lat, lon + size, lat + size],
      points: {
        type: 'LineString',
        coordinates: [
          [lon, lat],
          [lon + size, lat],
          [lon + size, lat + size],
          [lon, lat],
        ],
      },
    });
    const departure = [24.15192, 45.797391];
    const parameters = {
      transport: 'car',
      type: 'shortest',
      departure: { coordinates: { longitude: departure[0], latitude: departure[1] } },
      ranges: [5000, 10000],
      avoid: [],
      locale: 'en',
    } as IsochroneParameters;
    const tiny = areaAt(5000, departure, 0.0005);

    beforeEach(() => {
      vi.mocked(search.getLocation).mockResolvedValue({ name: 'Sibiu', coordinates: departure } as any);
    });

    it('computes the areas again from nearby points and returns the widest, with a note', async () => {
      const south = [24.15192, 45.795145];
      const fetchMock = vi.mocked(requests.fetchApiResponse).mockImplementation(async (_url, payload: any) => {
        const [lon, lat] = payload.departure;
        if (lon === departure[0] && lat === departure[1]) return { routes: [tiny] } as any;
        // East of the departure: no route at all. North: still closed in. South and west: open road.
        if (lon > departure[0]) return { error: 'HTTP error: 422', status_code: 422 } as any;
        if (lat > departure[1]) return { routes: [areaAt(5000, [lon, lat], 0.0008)] } as any;
        const size = lat < departure[1] ? 0.1 : 0.05;
        return { routes: [areaAt(5000, [lon, lat], size), areaAt(10000, [lon, lat], size * 2)] } as any;
      });

      const result = (await getIsochroneContent(parameters)) as any;

      expect(fetchMock).toHaveBeenCalledTimes(5);
      expect(fetchMock.mock.calls.slice(1).map((call: any) => call[1].departure)).toEqual([
        [24.155141, 45.797391],
        [24.15192, 45.799637],
        [24.148699, 45.797391],
        south,
      ]);
      expect(fetchMock.mock.calls[4][1]).toMatchObject({ transport: 'car', type: 'shortest', ranges: [5000, 10000] });
      expect(result.isochrones.map((iso: any) => iso.distance)).toEqual([5000, 10000]);
      expect(result.isochrones[0].points.coordinates[0]).toEqual(south);
      expect(result.departure).toEqual(south);
      expect(result.note).toContain('"car" cannot leave');
      expect(result.note).toContain('250 m away: 45.795145, 24.15192');
    });

    it('returns the small area with a note when no nearby point does better', async () => {
      const fetchMock = vi
        .mocked(requests.fetchApiResponse)
        .mockImplementation(async (_url, payload: any) =>
          payload.departure[0] === departure[0] && payload.departure[1] === departure[1]
            ? ({ routes: [tiny] } as any)
            : ({ error: 'HTTP error: 422', status_code: 422 } as any)
        );

      const result = (await getIsochroneContent(parameters)) as any;

      expect(fetchMock).toHaveBeenCalledTimes(5);
      expect(result.isochrones).toEqual([tiny]);
      expect(result).not.toHaveProperty('departure');
      expect(result.note).toMatch(/only about \d+ m wide/);
      expect(result.note).toContain('Try a departure on a nearby open road');
    });

    it('accepts a small area for a short range, an energy range below the check, or an unknown type', async () => {
      const fetchMock = vi
        .mocked(requests.fetchApiResponse)
        .mockImplementation(async () => ({ routes: [tiny] }) as any);

      const short = await getIsochroneContent({ ...parameters, ranges: [400] });
      const walk = await getIsochroneContent({ ...parameters, transport: 'pedestrian', type: 'fastest', ranges: [60] });

      expect(short).toEqual({ isochrones: [tiny] });
      expect(walk).toEqual({ isochrones: [tiny] });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('treats an area without geometry as empty', async () => {
      const fetchMock = vi
        .mocked(requests.fetchApiResponse)
        .mockImplementation(async () => ({ routes: [{ distance: 5000, time: 5000, bbox: [] }] }) as any);

      const result = (await getIsochroneContent(parameters)) as any;

      expect(fetchMock).toHaveBeenCalledTimes(5);
      expect(result.note).toContain('only about 0 m wide');
    });
  });
});
