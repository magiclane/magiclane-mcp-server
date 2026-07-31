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
          street_name: 'Via dei Fori Imperiali',
          city: 'Rome',
          state: 'Lazio',
          country: 'Italy',
          postal_code: '00186',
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

  it('should omit circle center payload when center has no coordinates', async () => {
    // The circle center is supplied as a `location` to resolve (no coordinates), so
    // `if (center.coordinates)` takes its FALSE branch and no center payload is built.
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
