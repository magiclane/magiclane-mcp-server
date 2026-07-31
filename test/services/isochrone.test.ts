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
    expect(result.points).toBeDefined();
    expect(result.points.coordinates).toBeDefined();
    expect(result.bbox).toBeDefined();
    expect(result.bbox).toHaveLength(4);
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
    expect(result.distance).toBeGreaterThan(0);
    expect(result.time).toBeGreaterThan(0);
    expect(result.distance).toBeLessThanOrEqual(15000);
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
    expect(result.distance).toBeLessThanOrEqual(5000);
    expect(result.time).toBeLessThanOrEqual(900);
    expect(result.points).toBeDefined();
    expect(result.bbox).toBeDefined();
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
    expect(result.distance).toBeGreaterThanOrEqual(850);
    expect(result.time).toBeGreaterThanOrEqual(650);
    expect(result.bbox).toBeDefined();
    expect(result.bbox).toHaveLength(4);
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
      expect(result.info.points).toBeDefined();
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
        plate: 'BB-123-CC',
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
    expect(capturedPayload.vehicle.plate).toBe('BB-123-CC');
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
          chargerArrival_soc: 0.1,
          chargerDeparture_soc: 0.8,
          charger_overhead: 7,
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
    expect(capturedPayload.vehicle.chargerArrival_soc).toBe(0.1);
    expect(capturedPayload.vehicle.chargerDeparture_soc).toBe(0.8);
    expect(capturedPayload.vehicle.charger_overhead).toBe(7);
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
});
