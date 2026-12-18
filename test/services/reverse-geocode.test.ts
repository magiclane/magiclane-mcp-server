/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { getReverseGeocodeContent } from '../../src/services/reverse-geocode.js';
import type { ReverseGeocodeParameters } from '../../src/schemas/reverse-geocode-parameters.js';
import type { WaypointResponse } from '../../src/schemas/waypoints-parameters.js';
import * as requests from '../../src/utils/requests.js';

// Mock the requests module
let mockApiResponse: any = null;
// Records each fetchApiResponse call so tests can assert the built payload.
let capturedCalls: { url: string; payload: any }[] = [];

vi.spyOn(requests, 'fetchApiResponse').mockImplementation(async (url: string, payload: any): Promise<any> => {
  capturedCalls.push({ url, payload });
  if (mockApiResponse) {
    return mockApiResponse;
  }
  // Hermetic guard: never fall through to the live API from tests.
  return { error: `Unmocked fetchApiResponse call in test: ${url}`, status_code: 599 };
});

describe('Reverse Geocode Service', () => {
  beforeEach(() => {
    mockApiResponse = null;
    capturedCalls = [];
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('should reverse geocode coordinates using at parameter', async () => {
    const mockResults: WaypointResponse[] = [
      {
        name: 'Via dei Fori Imperiali, Rome, Italy',
        description: 'Via dei Fori Imperiali, Rome, Metropolitan City of Rome, Lazio, Italy',
        coordinates: [12.4858, 41.8919],
        address: {
          'street name': 'Via dei Fori Imperiali',
          city: 'Rome',
          state: 'Lazio',
          country: 'Italy',
          'postal code': '00186',
        },
      },
    ];

    mockApiResponse = { results: mockResults };

    const parameters: ReverseGeocodeParameters = {
      coordinates: { longitude: 12.4858, latitude: 41.8919 },
      locale: 'en',
      limit: 1,
    };

    const result = await getReverseGeocodeContent(parameters);

    expect(result).not.toHaveProperty('error');
    expect(Array.isArray(result)).toBe(true);

    const waypointArray = result as WaypointResponse[];
    expect(waypointArray).toHaveLength(1);
    expect(waypointArray[0].name).toContain('Rome');
    expect(waypointArray[0].coordinates[0]).toBeCloseTo(12.4858, 3);
    expect(waypointArray[0].coordinates[1]).toBeCloseTo(41.8919, 3);
  });

  it('should reverse geocode area using in parameter with circle', async () => {
    const mockResults: WaypointResponse[] = [
      {
        name: 'Central Park, New York',
        description: 'Central Park, Manhattan, New York, NY, USA',
        coordinates: [-73.9654, 40.7829],
      },
      {
        name: '5th Avenue, New York',
        description: '5th Avenue, Manhattan, New York, NY, USA',
        coordinates: [-73.9702, 40.7614],
      },
    ];

    mockApiResponse = { results: mockResults };

    const parameters: ReverseGeocodeParameters = {
      insideArea: {
        circle: {
          center: { coordinates: { longitude: -73.968, latitude: 40.7722 } },
          radius: 2000,
        },
      },
      locale: 'en',
      limit: 5,
    };

    const result = await getReverseGeocodeContent(parameters);

    expect(result).not.toHaveProperty('error');
    expect(Array.isArray(result)).toBe(true);

    const waypointArray = result as WaypointResponse[];
    expect(waypointArray.length).toBeGreaterThan(0);
  });

  it('should resolve a circle center given as a place name', async () => {
    // The circle center is a `location` to resolve: it is searched first (the mocked answer
    // gives its coordinates), then sent as the [longitude, latitude] center of the circle.
    mockApiResponse = {
      results: [
        {
          name: 'Some Place',
          coordinates: [2.3522, 48.8566],
        },
      ],
    };

    const parameters: ReverseGeocodeParameters = {
      insideArea: {
        circle: {
          center: {
            location: {
              text: 'Paris',
              target: 'cities',
              reference_location: { location_text: 'France' },
              locale: 'en',
              limit: 5,
            },
          },
          radius: 1500,
        },
      },
      locale: 'en',
      limit: 5,
    };

    const result = await getReverseGeocodeContent(parameters);

    expect(result).not.toHaveProperty('error');
    expect(Array.isArray(result)).toBe(true);
    expect((result as WaypointResponse[]).length).toBe(1);
    const sent = capturedCalls[capturedCalls.length - 1].payload;
    expect(sent.in.circle).toEqual({ center: [2.3522, 48.8566], radius: 1500 });
  });

  it('should reverse geocode area using in parameter with bbox', async () => {
    const mockResults: WaypointResponse[] = [
      {
        name: 'Westminster Abbey, London',
        description: 'Westminster Abbey, London, England, UK',
        coordinates: [-0.1276, 51.4994],
      },
    ];

    mockApiResponse = { results: mockResults };

    const parameters: ReverseGeocodeParameters = {
      insideArea: {
        bbox: {
          west: -0.13,
          south: 51.495,
          east: -0.125,
          north: 51.505,
        },
      },
      locale: 'en',
      limit: 10,
    };

    const result = await getReverseGeocodeContent(parameters);

    expect(result).not.toHaveProperty('error');
    expect(Array.isArray(result)).toBe(true);

    const waypointArray = result as WaypointResponse[];
    expect(waypointArray).toHaveLength(1);
    expect(waypointArray[0].name).toContain('Westminster Abbey');
  });

  it('should reverse geocode area using in parameter with polygon', async () => {
    const mockResults: WaypointResponse[] = [
      {
        name: 'Eiffel Tower, Paris',
        description: 'Eiffel Tower, Paris, France',
        coordinates: [2.2945, 48.8584],
      },
    ];

    mockApiResponse = { results: mockResults };

    const parameters: ReverseGeocodeParameters = {
      insideArea: {
        polygon: {
          polyline: 'encodedPolylineString',
          coordinates: [
            [2.29, 48.855],
            [2.3, 48.855],
            [2.3, 48.865],
            [2.29, 48.865],
            [2.29, 48.855],
          ],
        },
      },
      locale: 'en',
      limit: 5,
    };

    const result = await getReverseGeocodeContent(parameters);

    expect(result).not.toHaveProperty('error');
    expect(Array.isArray(result)).toBe(true);

    const waypointArray = result as WaypointResponse[];
    expect(waypointArray).toHaveLength(1);
    expect(waypointArray[0].name).toContain('Eiffel Tower');
  });

  it('should reverse geocode along a path using along parameter', async () => {
    const mockResults: WaypointResponse[] = [
      {
        name: 'Rest Stop, Highway A1',
        description: 'Rest Area, A1, Netherlands',
        coordinates: [4.5, 52.0],
      },
    ];

    mockApiResponse = { results: mockResults };

    const parameters: ReverseGeocodeParameters = {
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
    };

    const result = await getReverseGeocodeContent(parameters);

    expect(result).not.toHaveProperty('error');
    expect(Array.isArray(result)).toBe(true);

    const waypointArray = result as WaypointResponse[];
    expect(waypointArray.length).toBeGreaterThan(0);
  });

  it('should return error when no results found', async () => {
    mockApiResponse = { results: [] };

    const parameters: ReverseGeocodeParameters = {
      coordinates: { longitude: 0, latitude: 0 },
      locale: 'en',
      limit: 1,
    };

    const result = await getReverseGeocodeContent(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('No address found');
    expect((result as any).status_code).toBe(404);
  });

  it('should handle response without results field', async () => {
    mockApiResponse = {}; // Missing results field

    const parameters: ReverseGeocodeParameters = {
      coordinates: { longitude: 0, latitude: 0 },
      locale: 'en',
      limit: 1,
    };

    const result = await getReverseGeocodeContent(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('No address found');
    expect((result as any).status_code).toBe(404);
  });

  it('should handle API errors', async () => {
    mockApiResponse = {
      error: 'Invalid coordinates provided',
      status_code: 400,
    };

    const parameters: ReverseGeocodeParameters = {
      coordinates: { longitude: 200, latitude: 100 },
      locale: 'en',
      limit: 1,
    };

    const result = await getReverseGeocodeContent(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Invalid coordinates');
    expect((result as any).status_code).toBe(400);
  });

  it('should handle network errors', async () => {
    vi.mocked(requests.fetchApiResponse).mockRejectedValueOnce(new Error('Network timeout'));

    const parameters: ReverseGeocodeParameters = {
      coordinates: { longitude: 10.0, latitude: 50.0 },
      locale: 'en',
      limit: 1,
    };

    await expect(getReverseGeocodeContent(parameters)).rejects.toThrow('Network timeout');
  });

  it('should return error when no location parameters provided', async () => {
    const parameters: ReverseGeocodeParameters = {
      locale: 'en',
      limit: 1,
    } as any; // Missing coordinates, insideArea, and along

    const result = await getReverseGeocodeContent(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain("At least one of 'coordinates', 'insideArea', or 'along' must be provided");
    expect((result as any).status_code).toBe(400);
  });
});

describe('Reverse geocode area inputs', () => {
  const lastPayload = () => JSON.parse(JSON.stringify(capturedCalls[capturedCalls.length - 1].payload));
  const square = [
    [25.585, 45.64],
    [25.6, 45.64],
    [25.6, 45.65],
    [25.585, 45.65],
  ];

  beforeEach(() => {
    capturedCalls = [];
    mockApiResponse = { results: [{ name: 'Faculty of Letters', coordinates: [25.592481, 45.644943] }] };
    // The suite above restores every mock when it ends, so the API mock is installed again.
    vi.spyOn(requests, 'fetchApiResponse').mockImplementation(async (url: string, payload: any): Promise<any> => {
      capturedCalls.push({ url, payload });
      return mockApiResponse;
    });
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('sends a polygon given as coordinates as { coords }', async () => {
    const result = await getReverseGeocodeContent({
      insideArea: { polygon: { coordinates: square } },
      locale: 'en',
      limit: 3,
    });

    expect(result).not.toHaveProperty('error');
    expect(lastPayload().in).toEqual({ polygon: { coords: square } });
  });

  it('sends a polygon given as a polyline as { polyline }, and prefers the coordinates when both are given', async () => {
    await getReverseGeocodeContent({ insideArea: { polygon: { polyline: 'encoded' } }, locale: 'en', limit: 3 });
    expect(lastPayload().in).toEqual({ polygon: { polyline: 'encoded' } });

    await getReverseGeocodeContent({
      insideArea: { polygon: { polyline: 'encoded', coordinates: square } },
      locale: 'en',
      limit: 3,
    });
    expect(lastPayload().in).toEqual({ polygon: { coords: square } });
  });

  it('sends a circle with its center as [longitude, latitude]', async () => {
    await getReverseGeocodeContent({
      insideArea: { circle: { center: { coordinates: { longitude: 25.5887, latitude: 45.6427 } }, radius: 300 } },
      locale: 'en',
      limit: 3,
    });

    expect(lastPayload().in).toEqual({ circle: { center: [25.5887, 45.6427], radius: 300 } });
  });

  it('reports a circle center that cannot be resolved, without calling the reverse geocoder', async () => {
    const result = await getReverseGeocodeContent({
      insideArea: { circle: { center: {}, radius: 300 } },
      locale: 'en',
      limit: 3,
    } as any);

    expect(result).toMatchObject({ status_code: 400 });
    expect((result as any).error).toContain('Unable to resolve the center of the circle');
    expect(capturedCalls).toHaveLength(0);
  });

  it('lists a place once when the API returns it several times, and names the nameless ones', async () => {
    const gate = { name: 'Brandenburg Gate', address: { city: 'Berlin' } };
    mockApiResponse = {
      results: [
        { ...gate, coordinates: [13.377696, 52.516302], distance: 1 },
        { ...gate, coordinates: [13.377703, 52.51627], distance: 3 },
        { name: 'brandenburg gate ', address: { city: 'Berlin' }, coordinates: [13.3777, 52.5163], distance: 3 },
        // Same name, but a different kind of place, another address or another spot: kept.
        { ...gate, category: 'Tourist Information', coordinates: [13.3777, 52.5163], distance: 4 },
        { name: 'Brandenburg Gate', coordinates: [13.3777, 52.5163], distance: 4 },
        { ...gate, coordinates: [-80.1, 35.2], distance: 7000000 },
        { coordinates: [13.38, 52.51], address: { 'street name': 'Pariser Platz' } },
      ],
    };

    const result = (await getReverseGeocodeContent({
      coordinates: { longitude: 13.3777, latitude: 52.5163 },
      limit: 10,
      locale: 'en',
    })) as WaypointResponse[];

    expect(result.map((place) => [place.name, place.distance])).toEqual([
      ['Brandenburg Gate', 1],
      ['Brandenburg Gate', 4],
      ['Brandenburg Gate', 4],
      ['Brandenburg Gate', 7000000],
      ['Pariser Platz', undefined],
    ]);
  });
});
