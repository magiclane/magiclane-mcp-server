/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { getIsochroneContent, getIsochroneFrame } from '../../src/services/isochrone.js';
import type { IsochroneParameters, IsochroneResponse } from '../../src/schemas/isochrone-parameters.js';
import * as requests from '../../src/utils/requests.js';

// Mock the requests module
const originalFetchApiResponse = requests.fetchApiResponse;
let mockApiResponse: any = null;

vi.spyOn(requests, 'fetchApiResponse').mockImplementation(async (url: string, payload: any): Promise<any> => {
  if (mockApiResponse) {
    return mockApiResponse;
  }
  return originalFetchApiResponse(url, payload);
});

describe('Isochrone Service', () => {
  beforeEach(() => {
    mockApiResponse = null;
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
        type: 'free_text',
        text: 'Paris',
        reference_location: {
          coordinates: { longitude: 2.3522, latitude: 48.8566 },
          location_text: 'France',
        },
        is_country_reference: true,
        locale: 'en',
        max_results: 5,
        estimate_hno: true,
      },
      ranges: [300, 600, 900],
      avoid: [],
      fitness: 0.5,
      emergency: false,
      locale: 'en',
      should_render_polygons: false,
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
        type: 'free_text',
        text: 'Vienna',
        reference_location: {
          coordinates: { longitude: 16.373819, latitude: 48.208176 },
          location_text: 'Austria',
        },
        is_country_reference: true,
        locale: 'en',
        max_results: 5,
        estimate_hno: true,
      },
      ranges: [600, 1200],
      avoid: [],
      fitness: 0.8,
      emergency: false,
      locale: 'en',
      should_render_polygons: false,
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
        type: 'free_text',
        text: 'London',
        reference_location: {
          coordinates: { longitude: -0.127765, latitude: 51.507446 },
          location_text: 'UK',
        },
        is_country_reference: true,
        locale: 'en',
        max_results: 5,
        estimate_hno: true,
      },
      ranges: [300, 600],
      avoid: [],
      fitness: 0.6,
      emergency: false,
      locale: 'en',
      should_render_polygons: false,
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
        type: 'free_text',
        text: 'Invalid Location',
        reference_location: {
          coordinates: { longitude: 0, latitude: 0 },
          location_text: 'Nowhere',
        },
        is_country_reference: false,
        locale: 'en',
        max_results: 5,
        estimate_hno: true,
      },
      ranges: [300],
      avoid: [],
      fitness: 0.5,
      emergency: false,
      locale: 'en',
      should_render_polygons: false,
    };

    const result = await getIsochroneContent(parameters);

    expect(result).toHaveProperty('error');
    if ('error' in result) {
      expect(
        result.error.includes('No isochrone data returned') || result.error.includes('Isochrone API request failed')
      ).toBe(true);
    }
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
        type: 'free_text',
        text: 'Paris',
        reference_location: {
          coordinates: { longitude: 2.3522, latitude: 48.8566 },
          location_text: 'France',
        },
        is_country_reference: true,
        locale: 'en',
        max_results: 5,
        estimate_hno: true,
      },
      ranges: [900],
      avoid: ['highway', 'toll'],
      fitness: 0.5,
      emergency: false,
      locale: 'en',
      should_render_polygons: false,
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

  it('should handle errors in isochrone frame generation', async () => {
    mockApiResponse = {
      error: 'Unable to generate an isochrone, the departure coordinate or location was not found.',
    };

    const parameters: IsochroneParameters = {
      departure: {
        type: 'free_text',
        text: 'Rome',
        reference_location: { location_text: 'Italy' },
        is_country_reference: false,
        locale: 'en',
        max_results: 5,
        estimate_hno: true,
      },
      type: 'fastest',
      transport: 'car',
      ranges: [300],
      avoid: [],
      fitness: 0.5,
      emergency: false,
      locale: 'en',
      should_render_polygons: false,
    };

    const result = await getIsochroneFrame(parameters);

    if ('error' in result) {
      expect(result.error).toContain(
        'Unable to generate an isochrone, the departure coordinate or location was not found.'
      );
    }
  });

  it('should handle departure location not found (empty results)', async () => {
    // Mock search returning empty results
    const searchModule = await import('../../src/services/search.js');
    const originalGetSearchContent = searchModule.getSearchContent;

    vi.spyOn(searchModule, 'getSearchContent').mockResolvedValue([]);

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        type: 'free_text',
        text: 'NonexistentPlace12345',
        reference_location: { location_text: 'Nowhere' },
        is_country_reference: false,
        locale: 'en',
        max_results: 5,
        estimate_hno: true,
      },
      ranges: [300],
      avoid: [],
      fitness: 0.5,
      emergency: false,
      locale: 'en',
      should_render_polygons: false,
    };

    const result = await getIsochroneContent(parameters);

    expect(result).toHaveProperty('error');
    if ('error' in result) {
      expect(result.error).toBe('Departure location not found.');
    }

    // Restore original
    vi.mocked(searchModule.getSearchContent).mockRestore();
  });

  it('should handle departure location not specified (no coordinates or text)', async () => {
    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        type: 'free_text',
        text: '',
        reference_location: {},
        is_country_reference: false,
        locale: 'en',
        max_results: 5,
        estimate_hno: true,
      },
      ranges: [300],
      avoid: [],
      fitness: 0.5,
      emergency: false,
      locale: 'en',
      should_render_polygons: false,
    };

    const result = await getIsochroneContent(parameters);

    expect(result).toHaveProperty('error');
    if ('error' in result) {
      expect(result.error).toBe('Departure location not specified - provide coordinates or location text');
    }
  });

  it('should handle waypoints resolution failure (empty waypoints array)', async () => {
    // Mock search to return error
    const searchModule = await import('../../src/services/search.js');

    vi.spyOn(searchModule, 'getSearchContent').mockResolvedValue({ error: 'Search failed' });

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        type: 'free_text',
        text: 'Paris',
        reference_location: { location_text: 'France' },
        is_country_reference: false,
        locale: 'en',
        max_results: 5,
        estimate_hno: true,
      },
      ranges: [300],
      avoid: [],
      fitness: 0.5,
      emergency: false,
      locale: 'en',
      should_render_polygons: false,
    };

    const result = await getIsochroneContent(parameters);

    expect(result).toHaveProperty('error');
    if ('error' in result) {
      expect(result.error).toContain('Unable to resolve departure location');
    }

    vi.mocked(searchModule.getSearchContent).mockRestore();
  });

  it('should handle API returning routes with length 0', async () => {
    mockApiResponse = { routes: [] };

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        type: 'free_text',
        text: 'Paris',
        reference_location: {
          coordinates: { longitude: 2.3522, latitude: 48.8566 },
          location_text: 'France',
        },
        is_country_reference: true,
        locale: 'en',
        max_results: 5,
        estimate_hno: true,
      },
      ranges: [300],
      avoid: [],
      fitness: 0.5,
      emergency: false,
      locale: 'en',
      should_render_polygons: false,
    };

    const result = await getIsochroneContent(parameters);

    expect(result).toHaveProperty('error');
    if ('error' in result) {
      expect(result.error).toBe('No isochrone data returned for this location and parameters');
    }
  });

  it('should handle API returning undefined routes', async () => {
    mockApiResponse = {};

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        type: 'free_text',
        text: 'Berlin',
        reference_location: {
          coordinates: { longitude: 13.405, latitude: 52.52 },
          location_text: 'Germany',
        },
        is_country_reference: true,
        locale: 'en',
        max_results: 5,
        estimate_hno: true,
      },
      ranges: [600],
      avoid: [],
      fitness: 0.5,
      emergency: false,
      locale: 'en',
      should_render_polygons: false,
    };

    const result = await getIsochroneContent(parameters);

    expect(result).toHaveProperty('error');
    if ('error' in result) {
      expect(result.error).toBe('No isochrone data returned for this location and parameters');
    }
  });

  it('should handle successful isochrone frame generation', async () => {
    const mockIsochroneResponse = {
      routes: [
        {
          distance: 10000,
          time: 600,
          bbox: [2.2, 48.7, 2.5, 49.0],
          points: {
            type: 'lineString',
            polyline: 'encoded_polyline',
            coordinates: [
              [2.3, 48.8, 0],
              [2.4, 48.85, 0],
              [2.35, 48.9, 0],
            ],
          },
        },
      ],
    };

    mockApiResponse = mockIsochroneResponse;

    // Mock getRenderedFrame
    const renderingModule = await import('../../src/services/map-rendering.js');
    const mockFrameResponse = {
      data: Buffer.from('fake-image-data'),
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {},
    };

    vi.spyOn(renderingModule, 'getRenderedFrame').mockResolvedValue(mockFrameResponse as any);

    const parameters: IsochroneParameters = {
      transport: 'car',
      type: 'fastest',
      departure: {
        type: 'free_text',
        text: 'Paris',
        reference_location: {
          coordinates: { longitude: 2.3522, latitude: 48.8566 },
          location_text: 'France',
        },
        is_country_reference: true,
        locale: 'en',
        max_results: 5,
        estimate_hno: true,
      },
      ranges: [600],
      avoid: [],
      fitness: 0.5,
      emergency: false,
      locale: 'en',
      should_render_polygons: true,
    };

    const result = await getIsochroneFrame(parameters);

    expect(result).not.toHaveProperty('error');
    if ('data' in result) {
      expect(result.status).toBe(200);
    }

    vi.mocked(renderingModule.getRenderedFrame).mockRestore();
  });
});
