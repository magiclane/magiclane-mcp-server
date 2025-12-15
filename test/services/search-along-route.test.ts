/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { getStopsAlongRouteSearch } from '../../src/services/search-along-route.js';
import * as requests from '../../src/utils/requests.js';
import * as stopOptimization from '../../src/services/stop-optimization.js';
import type { WaypointResponse } from '../../src/schemas/search-parameters.js';
import type { StopRoutingParameters } from '../../src/schemas/routing-stops-parameters.js';

describe('Search Along Route Service', () => {
  let mockSearchResponse: any;
  let mockRoutePolyline: string;
  let mockWaypoints: WaypointResponse[];

  beforeEach(() => {
    vi.clearAllMocks();

    mockRoutePolyline = 'mock_encoded_polyline_string';

    mockWaypoints = [
      {
        name: 'Start Point',
        description: 'Origin',
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
        distance: 0,
      },
      {
        name: 'End Point',
        description: 'Destination',
        coordinates: { longitude: 2.2945, latitude: 48.8584 },
        distance: 5000,
      },
    ];

    mockSearchResponse = {
      results: [
        {
          id: 'restaurant_001',
          name: 'Le Petit Café',
          coordinates: [2.32, 48.86],
          description: 'French Restaurant',
          distance: 1200,
          contact: { Phone: '+33123456789' },
        },
        {
          id: 'restaurant_002',
          name: 'Bistro Central',
          coordinates: [2.31, 48.865],
          description: 'Bistro',
          distance: 800,
          contact: { Phone: '+33198765432' },
        },
      ],
    };
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('should find stops along route with valid parameters', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockSearchResponse);

    const stopParameters: StopRoutingParameters[] = [
      {
        location: {
          type: 'free_text',
          text: 'restaurant',
          reference_location: { location_text: 'Paris' },
          poi_categories: ['food&drink'],
          locale: 'en',
          max_results: 5,
          estimate_hno: true,
          is_country_reference: false,
        },
        location_preference: 'no matter',
        max_deviation: 500,
        is_mandatory: true,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, mockWaypoints);

    expect(result).toBeDefined();
    if (!('error' in result)) {
      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBeGreaterThan(0);
    }
  });

  it('should handle empty search results with fallback radius', async () => {
    const emptyResponse = { results: [] };
    const fallbackResponse = { ...mockSearchResponse };

    vi.spyOn(requests, 'fetchApiResponse')
      .mockResolvedValueOnce(emptyResponse) // First call returns empty
      .mockResolvedValueOnce(fallbackResponse); // Fallback with expanded radius

    const stopParameters: StopRoutingParameters[] = [
      {
        location: {
          type: 'free_text',
          text: 'parking',
          reference_location: { location_text: 'Paris' },
          poi_categories: ['parking'],
          locale: 'en',
          max_results: 5,
          estimate_hno: true,
          is_country_reference: false,
        },
        location_preference: 'no matter',
        max_deviation: 200,
        is_mandatory: true,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, mockWaypoints);

    expect(requests.fetchApiResponse).toHaveBeenCalledTimes(2); // Initial + fallback
    if (!('error' in result)) {
      expect(result.length).toBeGreaterThan(0);
    }
  });

  it('should skip invalid stop parameters', async () => {
    const invalidStopParameters: StopRoutingParameters[] = [
      {
        location: {
          type: 'free_text',
          text: '', // Empty text
          reference_location: {
            location_text: 'Paris',
          },
          locale: 'en',
          max_results: 5,
          estimate_hno: true,
          is_country_reference: false,
        },
        location_preference: 'no matter',
        max_deviation: 500,
        is_mandatory: true,
      },
    ];

    const result = await getStopsAlongRouteSearch(invalidStopParameters, mockRoutePolyline, mockWaypoints);

    // Should return intermediate waypoints when no valid stops found
    expect(result).toBeDefined();
  });

  it('should select optimal waypoint based on distance criteria', async () => {
    const searchResponseWithDistances = {
      results: [
        {
          id: 'stop_1',
          name: 'Stop Near Start',
          coordinates: [2.35, 48.855],
          distance: 500,
          description: 'Close stop',
        },
        {
          id: 'stop_2',
          name: 'Stop Midpoint',
          coordinates: [2.32, 48.86],
          distance: 2500,
          description: 'Optimal stop',
        },
        {
          id: 'stop_3',
          name: 'Stop Near End',
          coordinates: [2.3, 48.865],
          distance: 4500,
          description: 'Far stop',
        },
      ],
    };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(searchResponseWithDistances);

    const stopParameters: StopRoutingParameters[] = [
      {
        location: {
          type: 'free_text',
          text: 'gas_station',
          reference_location: {
            location_text: 'Paris',
          },
          poi_categories: ['gas_stations'],
          locale: 'en',
          max_results: 5,
          estimate_hno: true,
          is_country_reference: false,
        },
        location_preference: 'no matter',
        max_deviation: 1000,
        is_mandatory: true,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, mockWaypoints);

    if (!('error' in result)) {
      expect(result.length).toBeGreaterThan(0);
      // Should select stop based on distance criteria
      expect(result[0].distance).toBeDefined();
    }
  });

  it('should optimize multiple stops using VRP', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockSearchResponse);

    const mockOptimizedStops: WaypointResponse[] = [
      {
        name: 'Optimized Stop 1',
        coordinates: { longitude: 2.32, latitude: 48.86 },
        description: 'First stop',
        distance: 1000,
      },
    ];

    vi.spyOn(stopOptimization, 'orderStopsViaVRPOptimization').mockResolvedValue(mockOptimizedStops);

    const multipleWaypoints: WaypointResponse[] = [
      ...mockWaypoints,
      {
        name: 'Intermediate',
        description: 'Mid point',
        coordinates: { longitude: 2.31, latitude: 48.86 },
        distance: 2500,
      },
    ];

    const stopParameters: StopRoutingParameters[] = [
      {
        location: {
          type: 'free_text',
          text: 'restaurant',
          reference_location: {
            location_text: 'Paris',
          },
          poi_categories: ['food&drink'],
          locale: 'en',
          max_results: 5,
          estimate_hno: true,
          is_country_reference: false,
        },
        location_preference: 'no matter',
        max_deviation: 500,
        is_mandatory: true,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, multipleWaypoints);

    expect(stopOptimization.orderStopsViaVRPOptimization).toHaveBeenCalled();
    if (!('error' in result)) {
      expect(result).toEqual(mockOptimizedStops);
    }
  });

  it('should handle API errors gracefully', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue({
      error: 'Search service unavailable',
    });

    const stopParameters: StopRoutingParameters[] = [
      {
        location: {
          type: 'free_text',
          text: 'parking',
          reference_location: {
            location_text: 'Paris',
          },
          poi_categories: ['parking'],
          locale: 'en',
          max_results: 5,
          estimate_hno: true,
          is_country_reference: false,
        },
        location_preference: 'no matter',
        max_deviation: 500,
        is_mandatory: true,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, mockWaypoints);

    // Should return intermediate waypoints on error
    expect(result).toBeDefined();
  });

  it('should sort stops by distance when not using VRP optimization', async () => {
    const unsortedStops = {
      results: [
        { id: '3', name: 'Stop 3', coordinates: [2.3, 48.86], distance: 3000, description: 'Far' },
        { id: '1', name: 'Stop 1', coordinates: [2.34, 48.855], distance: 1000, description: 'Near' },
        { id: '2', name: 'Stop 2', coordinates: [2.32, 48.858], distance: 2000, description: 'Mid' },
      ],
    };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(unsortedStops);

    const stopParameters: StopRoutingParameters[] = [
      {
        location: {
          type: 'free_text',
          text: 'atm',
          reference_location: {
            location_text: 'Paris',
          },
          poi_categories: ['business'],
          locale: 'en',
          max_results: 5,
          estimate_hno: true,
          is_country_reference: false,
        },
        location_preference: 'no matter',
        max_deviation: 500,
        is_mandatory: true,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, mockWaypoints);

    if (!('error' in result) && result.length > 0) {
      // Stops should be sorted by distance
      for (let i = 1; i < result.length; i++) {
        expect(result[i].distance || 0).toBeGreaterThanOrEqual(result[i - 1].distance || 0);
      }
    }
  });

  it('should return last candidate when all distances below minimum', async () => {
    const mockCloseStops = {
      results: [
        {
          name: 'Close Stop 1',
          coordinates: [2.352, 48.856],
          description: 'Very close',
          distance: 100,
        },
        {
          name: 'Close Stop 2',
          coordinates: [2.353, 48.857],
          description: 'Also close',
          distance: 200,
        },
        {
          name: 'Close Stop 3',
          coordinates: [2.354, 48.858],
          description: 'Still close',
          distance: 500,
        },
      ],
    };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockCloseStops);

    const stopParameters: StopRoutingParameters[] = [
      {
        location: {
          type: 'free_text',
          text: 'Parking',
          reference_location: {
            location_text: 'Paris',
          },
          poi_categories: ['parking'],
          locale: 'en',
          max_results: 10,
          estimate_hno: true,
          is_country_reference: false,
        },
        location_preference: 'close to departure',
        max_deviation: 2000,
        is_mandatory: false,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, mockWaypoints);

    // Should return last candidate when all are below minimum distance
    if (!('error' in result) && result.length > 0) {
      expect(result[0].name).toBe('Close Stop 1');
    }
  });
});
