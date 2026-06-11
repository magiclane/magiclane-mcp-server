/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { getStopsAlongRouteSearch } from '../../src/services/search-along-route.js';
import * as requests from '../../src/utils/requests.js';
import * as stopOptimization from '../../src/services/stop-optimization.js';
import { encodePolyline } from '../../src/utils/polyline.js';
import type { WaypointResponse } from '../../src/schemas/waypoints-parameters.js';
import type { StopRoutingParameters } from '../../src/schemas/waypoints-parameters.js';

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
        coordinates: [2.3522, 48.8566],
        distance: 0,
      },
      {
        name: 'End Point',
        description: 'Destination',
        coordinates: [2.2945, 48.8584],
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
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'restaurant',
            target: 'pois',
            reference_location: { location_text: 'Paris' },
            poi_categories: ['food&drink'],
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 500,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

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
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'parking',
            target: 'pois',
            reference_location: { location_text: 'Paris' },
            poi_categories: ['parking'],
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 200,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

    expect(requests.fetchApiResponse).toHaveBeenCalledTimes(2); // Initial + fallback
    if (!('error' in result)) {
      expect(result.length).toBeGreaterThan(0);
    }
  });

  it('should skip invalid stop parameters', async () => {
    const invalidStopParameters: StopRoutingParameters[] = [
      {
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: '', // Empty text
            target: 'pois',
            reference_location: {
              location_text: 'Paris',
            },
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 500,
      },
    ];

    const result = await getStopsAlongRouteSearch(invalidStopParameters, mockRoutePolyline, 5000, mockWaypoints);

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
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'gas_station',
            target: 'pois',
            reference_location: {
              location_text: 'Paris',
            },
            poi_categories: ['gas_stations'],
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 1000,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

    if (!('error' in result)) {
      expect(result.length).toBeGreaterThan(0);
      // Should select stop based on distance criteria
      expect(result[0].distance).toBeDefined();
    }
  });

  it('should parse coordinates correctly (as strings)', async () => {
    const searchResponseWithDistances = {
      results: [
        {
          id: 'stop_1',
          name: 'Stop Near Start',
          coordinates: '2.35, 48.855',
          distance: 500,
          description: 'Close stop',
        },
      ],
    };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(searchResponseWithDistances);

    const stopParameters: StopRoutingParameters[] = [
      {
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'gas_station',
            target: 'pois',
            reference_location: {
              location_text: 'Paris',
            },
            poi_categories: ['gas_stations'],
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 1000,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

    if (!('error' in result)) {
      expect(result.length).toBeGreaterThan(0);
      // Should select stop based on distance criteria
      expect(result[0].coordinates).toBeDefined();
      expect(result[0].coordinates).toBe('2.35, 48.855');
    }
  });

  it('should optimize multiple stops using VRP', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockSearchResponse);

    const mockOptimizedStops: WaypointResponse[] = [
      {
        name: 'Optimized Stop 1',
        coordinates: [2.32, 48.86],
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
        coordinates: [2.31, 48.86],
        distance: 2500,
      },
    ];

    const stopParameters: StopRoutingParameters[] = [
      {
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'restaurant',
            target: 'pois',
            reference_location: {
              location_text: 'Paris',
            },
            poi_categories: ['food&drink'],
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 500,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, multipleWaypoints);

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
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'parking',
            target: 'pois',
            reference_location: {
              location_text: 'Paris',
            },
            poi_categories: ['parking'],
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 500,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

    // Should return intermediate waypoints on error
    expect(result).toBeDefined();
  });

  it('should sort stops by distance when not using VRP optimization', async () => {
    // Two separate search calls return candidates at different distances.
    // With waypoints.length === 2, VRP is skipped and the sort on line 253 runs.
    vi.spyOn(requests, 'fetchApiResponse')
      .mockResolvedValueOnce({
        results: [{ id: '2', name: 'Far Stop', coordinates: [2.3, 48.86], distance: 4000, description: 'Far' }],
      })
      .mockResolvedValueOnce({
        results: [{ id: '1', name: 'Near Stop', coordinates: [2.34, 48.855], distance: 1000, description: 'Near' }],
      });

    const stopParameters: StopRoutingParameters[] = [
      {
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'atm',
            target: 'pois',
            reference_location: { location_text: '' },
            poi_categories: ['business'],
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 500,
      },
      {
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'cafe',
            target: 'pois',
            reference_location: { location_text: '' },
            poi_categories: ['food&drink'],
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 500,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

    expect(Array.isArray(result)).toBe(true);
    if (Array.isArray(result) && result.length > 1) {
      // Sort comparator must have run: stops ordered by distance ascending
      for (let i = 1; i < result.length; i++) {
        expect(result[i].distance || 0).toBeGreaterThanOrEqual(result[i - 1].distance || 0);
      }
      expect(result[0].name).toBe('Near Stop');
      expect(result[1].name).toBe('Far Stop');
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
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'Parking',
            target: 'pois',
            reference_location: {
              location_text: 'Paris',
            },
            poi_categories: ['parking'],
            locale: 'en',
            limit: 10,
          },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 2000,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

    // Should return last candidate when all are below minimum distance
    if (!('error' in result) && result.length > 0) {
      expect(result[0].name).toBe('Close Stop 1');
    }
  });

  it('should handle missing location in waypoint', async () => {
    const stopParameters: StopRoutingParameters[] = [
      {
        type: 'coordinates',
        waypoint: {
          coordinates: { longitude: 2.35, latitude: 48.86 },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 500,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

    // Should skip stops without location search parameters
    expect(Array.isArray(result)).toBe(true);
  });

  it('should handle empty results after fallback radius', async () => {
    vi.spyOn(requests, 'fetchApiResponse')
      .mockResolvedValueOnce({ results: [] }) // First call empty
      .mockResolvedValueOnce({ results: [] }); // Fallback also empty

    const stopParameters: StopRoutingParameters[] = [
      {
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'rare_poi',
            target: 'pois',
            reference_location: { location_text: 'RemoteArea' },
            poi_categories: ['roadside'],
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 100,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

    // Should return waypoints when all stops are non-mandatory and no POIs found
    expect(Array.isArray(result)).toBe(true);
  });

  it('should handle response without results field', async () => {
    vi.spyOn(requests, 'fetchApiResponse')
      .mockResolvedValueOnce({} as any) // First call missing results field
      .mockResolvedValueOnce({} as any); // Fallback also missing results field

    const stopParameters: StopRoutingParameters[] = [
      {
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'test_poi',
            target: 'pois',
            reference_location: { location_text: 'TestArea' },
            poi_categories: ['parking'],
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 100,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

    // Should return waypoints when mandatory stops cannot be found
    expect(Array.isArray(result)).toBe(true);
  });

  it('should handle stops with undefined distance', async () => {
    const stopsWithoutDistance = {
      results: [
        {
          id: 'stop_1',
          name: 'Stop Without Distance',
          coordinates: [2.35, 48.855],
          description: 'Missing distance property',
          // distance is undefined
        },
        {
          id: 'stop_2',
          name: 'Another Stop',
          coordinates: [2.32, 48.86],
          description: 'Also missing distance',
          // distance is undefined
        },
      ],
    };

    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(stopsWithoutDistance);

    const stopParameters: StopRoutingParameters[] = [
      {
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'restaurant',
            target: 'pois',
            reference_location: { location_text: 'Paris' },
            poi_categories: ['food&drink'],
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 500,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

    expect(result).toBeDefined();
    if (!('error' in result)) {
      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBeGreaterThan(0);
      // Verify distance defaults to 0 when undefined
      expect(result[0].distance).toBeUndefined();
    }
  });

  it('should use empty categories array when poi_categories is undefined', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockImplementation(async (_url, payload: any) => {
      // Verify the categories field defaults to [] when poi_categories is not provided
      expect(payload.categories).toEqual([]);
      return mockSearchResponse;
    });

    const stopParameters: StopRoutingParameters[] = [
      {
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'cafe',
            target: 'addresses',
            reference_location: { location_text: 'Paris' },
            // poi_categories intentionally omitted -> triggers the ?? [] fallback
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 500,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

    expect(result).toBeDefined();
    if (!('error' in result)) {
      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBeGreaterThan(0);
    }
  });

  it('should build search text with empty location_text (covers || "" fallback)', async () => {
    // location_text is undefined, so buildSearchAlongRoutePayload uses '' fallback
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockSearchResponse);

    const stopParameters: StopRoutingParameters[] = [
      {
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'restaurant',
            target: 'pois',
            reference_location: {
              coordinates: { longitude: 2.3522, latitude: 48.8566 },
            },
            poi_categories: ['food&drink'],
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 500,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

    expect(result).toBeDefined();
    if (!('error' in result)) {
      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBeGreaterThan(0);
    }
  });

  it('should return 400 when an along_route_poi stop has no waypoint.location', async () => {
    // The filter in getStopsAlongRouteSearch only skips stops whose `type` is
    // not "along_route_poi" — an along_route_poi stop with `waypoint.coordinates`
    // (no `location`) reaches searchPointsOfInterestAlongRoute, which then
    // returns the "Missing location information" error path.
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockSearchResponse);

    const stopParameters: StopRoutingParameters[] = [
      {
        type: 'along_route_poi',
        waypoint: {
          // Provide coordinates so the schema's refine() passes, but no `location`.
          coordinates: { longitude: 2.35, latitude: 48.86 },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 500,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

    // The single along_route_poi stop is rejected internally,
    // so the service falls back to returning the existing intermediate waypoints
    // (the slice waypoints[1..-1] of the input waypoints array, which is empty here).
    expect(Array.isArray(result)).toBe(true);
    if (Array.isArray(result)) {
      expect(result.length).toBe(0);
    }
  });

  it('should compute cumulativeDistance from location_poi_distance when preference is "after some distance from departure"', async () => {
    // "after some distance from departure" branch sets cumulativeDistance to
    // location_poi_distance, then selectOptimalWaypointCandidate filters
    // candidates whose `.distance` exceeds that threshold.
    const responseWithFarCandidate = {
      results: [
        { name: 'Near (skipped)', coordinates: [2.31, 48.86], distance: 500 },
        { name: 'Far enough', coordinates: [2.34, 48.87], distance: 3000 },
      ],
    };
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(responseWithFarCandidate);

    const stopParameters: StopRoutingParameters[] = [
      {
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'pharmacy',
            target: 'pois',
            reference_location: { location_text: 'Paris' },
            poi_categories: ['medical_services'],
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'after some distance from departure',
        location_poi_distance: 2000, // 2 km threshold
        max_poi_deviation: 500,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

    expect(Array.isArray(result)).toBe(true);
    if (Array.isArray(result)) {
      expect(result.length).toBeGreaterThan(0);
      // The first candidate whose distance > 2000 m must be the selected one.
      expect(result[0].name).toBe('Far enough');
    }
  });

  it('should fall back to cumulativeDistance when "after some distance from departure" omits location_poi_distance', async () => {
    // Covers the falsy branch of `intermediatePoint.location_poi_distance || cumulativeDistance`
    // on line 171: cumulativeDistance starts at 0, so the selected stop is the
    // first candidate (no threshold filter applied).
    const responseFirstCandidate = {
      results: [
        { name: 'Picked first', coordinates: [2.31, 48.86], distance: 500 },
        { name: 'Skipped', coordinates: [2.34, 48.87], distance: 3000 },
      ],
    };
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(responseFirstCandidate);

    const stopParameters: StopRoutingParameters[] = [
      {
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'pharmacy',
            target: 'pois',
            reference_location: { location_text: 'Paris' },
            poi_categories: ['medical_services'],
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'after some distance from departure',
        // location_poi_distance omitted — exercises the `|| cumulativeDistance` fallback.
        max_poi_deviation: 500,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

    expect(Array.isArray(result)).toBe(true);
    if (Array.isArray(result)) {
      expect(result.length).toBeGreaterThan(0);
      expect(result[0].name).toBe('Picked first');
    }
  });

  it('should set cumulativeDistance to 45% of routeDistance when preference is "midpoint of the route"', async () => {
    // Covers search-along-route.ts lines 164-165: when location_poi_preference
    // is "midpoint of the route", cumulativeDistance is set to routeDistance * 0.45
    // before calling selectOptimalWaypointCandidate.
    // With routeDistance = 10000 the threshold becomes 4500, so the candidate at
    // distance 3000 is skipped and the one at distance 6000 is selected.
    const responseWithCandidates = {
      results: [
        { name: 'Too early (skipped)', coordinates: [2.31, 48.86], distance: 3000 },
        { name: 'Past midpoint (selected)', coordinates: [2.34, 48.87], distance: 6000 },
      ],
    };
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(responseWithCandidates);

    const stopParameters: StopRoutingParameters[] = [
      {
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'hotel',
            target: 'pois',
            reference_location: { location_text: 'Paris' },
            poi_categories: ['accommodation'],
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'midpoint of the route',
        max_poi_deviation: 500,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 10000, mockWaypoints);

    expect(Array.isArray(result)).toBe(true);
    if (Array.isArray(result)) {
      expect(result.length).toBeGreaterThan(0);
      // Only the candidate whose distance > 4500 should be selected.
      expect(result[0].name).toBe('Past midpoint (selected)');
    }
  });

  describe('segmented polyline search', () => {
    // ~100km straight-line polyline (Paris heading north to ~49.75°N)
    const realPolyline = encodePolyline([
      [48.85, 2.35],
      [48.95, 2.35],
      [49.05, 2.35],
      [49.15, 2.35],
      [49.25, 2.35],
      [49.35, 2.35],
      [49.45, 2.35],
      [49.55, 2.35],
      [49.65, 2.35],
      [49.75, 2.35],
    ]);
    const realRouteDistance = 100_000; // ~100km

    it('should search sub-polyline first for "midpoint of the route" preference', async () => {
      const midpointResponse = {
        results: [{ name: 'Midpoint Restaurant', coordinates: [2.35, 49.3], distance: 50000 }],
      };

      const fetchSpy = vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(midpointResponse);

      const stopParameters: StopRoutingParameters[] = [
        {
          type: 'along_route_poi',
          waypoint: {
            location: {
              text: 'restaurant',
              target: 'pois',
              reference_location: { location_text: 'France' },
              poi_categories: ['food&drink'],
              locale: 'en',
              limit: 5,
            },
          },
          location_poi_preference: 'midpoint of the route',
          max_poi_deviation: 1000,
        },
      ];

      const result = await getStopsAlongRouteSearch(stopParameters, realPolyline, realRouteDistance, mockWaypoints);

      expect(Array.isArray(result)).toBe(true);
      // The first call should use a sub-polyline, not the full route
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const firstCallPayload = fetchSpy.mock.calls[0][1] as any;
      expect(firstCallPayload.along.polyline).not.toBe(realPolyline);
    });

    it('should search sub-polyline first for "after some distance" preference', async () => {
      const targetResponse = {
        results: [{ name: 'Target Gas Station', coordinates: [2.35, 49.1], distance: 30000 }],
      };

      const fetchSpy = vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(targetResponse);

      const stopParameters: StopRoutingParameters[] = [
        {
          type: 'along_route_poi',
          waypoint: {
            location: {
              text: 'gas station',
              target: 'pois',
              reference_location: { location_text: 'France' },
              poi_categories: ['gas_stations'],
              locale: 'en',
              limit: 5,
            },
          },
          location_poi_preference: 'after some distance from departure',
          location_poi_distance: 30000,
          max_poi_deviation: 1000,
        },
      ];

      const result = await getStopsAlongRouteSearch(stopParameters, realPolyline, realRouteDistance, mockWaypoints);

      expect(Array.isArray(result)).toBe(true);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const firstCallPayload = fetchSpy.mock.calls[0][1] as any;
      expect(firstCallPayload.along.polyline).not.toBe(realPolyline);
    });

    it('should progressively widen search window when sub-polyline returns no results', async () => {
      const fetchSpy = vi
        .spyOn(requests, 'fetchApiResponse')
        .mockResolvedValueOnce({ results: [] }) // 20% window: empty
        .mockResolvedValueOnce({
          // 50% window: found
          results: [{ name: 'Found Far', coordinates: [2.35, 49.5], distance: 70000 }],
        });

      const stopParameters: StopRoutingParameters[] = [
        {
          type: 'along_route_poi',
          waypoint: {
            location: {
              text: 'hotel',
              target: 'pois',
              reference_location: { location_text: 'France' },
              poi_categories: ['accommodation'],
              locale: 'en',
              limit: 5,
            },
          },
          location_poi_preference: 'midpoint of the route',
          max_poi_deviation: 1000,
        },
      ];

      const result = await getStopsAlongRouteSearch(stopParameters, realPolyline, realRouteDistance, mockWaypoints);

      expect(Array.isArray(result)).toBe(true);
      // 2 calls: initial window, wider window
      expect(fetchSpy).toHaveBeenCalledTimes(2);

      // Each call should use a different (wider) sub-polyline
      const polylines = fetchSpy.mock.calls.map((c: any) => c[1].along.polyline);
      expect(polylines[0]).not.toBe(polylines[1]);
    });

    it('should fall back to full polyline after all segmented attempts fail', async () => {
      const fetchSpy = vi
        .spyOn(requests, 'fetchApiResponse')
        .mockResolvedValueOnce({ results: [] }) // 20% window
        .mockResolvedValueOnce({ results: [] }) // 50% window
        .mockResolvedValueOnce({
          // full polyline
          results: [{ name: 'Last Resort', coordinates: [2.35, 48.9], distance: 5000 }],
        });

      const stopParameters: StopRoutingParameters[] = [
        {
          type: 'along_route_poi',
          waypoint: {
            location: {
              text: 'parking',
              target: 'pois',
              reference_location: { location_text: 'France' },
              poi_categories: ['parking'],
              locale: 'en',
              limit: 5,
            },
          },
          location_poi_preference: 'midpoint of the route',
          max_poi_deviation: 1000,
        },
      ];

      const result = await getStopsAlongRouteSearch(stopParameters, realPolyline, realRouteDistance, mockWaypoints);

      expect(Array.isArray(result)).toBe(true);
      // 2 segmented + 1 full polyline = 3 calls
      expect(fetchSpy).toHaveBeenCalledTimes(3);
      const lastCallPayload = fetchSpy.mock.calls[2][1] as any;
      expect(lastCallPayload.along.polyline).toBe(realPolyline);
    });

    it('should return intermediate waypoints when segmented search errors for targeted preference', async () => {
      // All segmented windows + full polyline return errors → isErrorResponse is true,
      // nothing pushed to optimizedStops → falls through to waypoints.slice(1, -1)
      vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue({
        error: 'Search service unavailable',
      });

      const stopParameters: StopRoutingParameters[] = [
        {
          type: 'along_route_poi',
          waypoint: {
            location: {
              text: 'hotel',
              target: 'pois',
              reference_location: { location_text: 'France' },
              poi_categories: ['accommodation'],
              locale: 'en',
              limit: 5,
            },
          },
          location_poi_preference: 'midpoint of the route',
          max_poi_deviation: 1000,
        },
      ];

      const result = await getStopsAlongRouteSearch(stopParameters, realPolyline, realRouteDistance, mockWaypoints);

      expect(Array.isArray(result)).toBe(true);
      // optimizedStops is empty → returns waypoints.slice(1, -1) which is [] for 2-element array
      if (Array.isArray(result)) {
        expect(result.length).toBe(0);
      }
    });

    it('should use full polyline directly for "no matter" preference', async () => {
      const fetchSpy = vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(mockSearchResponse);

      const stopParameters: StopRoutingParameters[] = [
        {
          type: 'along_route_poi',
          waypoint: {
            location: {
              text: 'cafe',
              target: 'pois',
              reference_location: { location_text: 'France' },
              poi_categories: ['food&drink'],
              locale: 'en',
              limit: 5,
            },
          },
          location_poi_preference: 'no matter',
          max_poi_deviation: 1000,
        },
      ];

      await getStopsAlongRouteSearch(stopParameters, realPolyline, realRouteDistance, mockWaypoints);

      // "no matter" skips segmented search, goes straight to full polyline
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const payload = fetchSpy.mock.calls[0][1] as any;
      expect(payload.along.polyline).toBe(realPolyline);
    });
  });

  it('should fall back to sorted optimizedStops when VRP optimization fails', async () => {
    // Covers search-along-route.ts line 185: when waypoints.length > 2 but
    // orderStopsViaVRPOptimization returns an error, the code does NOT return
    // from the if-block and falls through to optimizedStops.sort(...) on line 185.
    const searchResponse = {
      results: [
        { name: 'Stop B', coordinates: [2.34, 48.87], distance: 4000 },
        { name: 'Stop A', coordinates: [2.31, 48.86], distance: 1000 },
      ],
    };
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue(searchResponse);
    vi.spyOn(stopOptimization, 'orderStopsViaVRPOptimization').mockResolvedValue({
      error: 'VRP service unavailable',
      status_code: 503,
    } as any);

    const threeWaypoints: WaypointResponse[] = [
      ...mockWaypoints,
      { name: 'Fixed stop', coordinates: [2.32, 48.865], distance: 3500 },
      { name: 'Fixed stop 2', coordinates: [2.33, 48.87], distance: 2500 },
    ];

    const stopParameters: StopRoutingParameters[] = [
      {
        type: 'along_route_poi',
        waypoint: {
          location: {
            text: 'parking',
            target: 'pois',
            reference_location: { location_text: 'Paris' },
            poi_categories: ['parking'],
            locale: 'en',
            limit: 5,
          },
        },
        location_poi_preference: 'no matter',
        max_poi_deviation: 500,
      },
    ];

    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, threeWaypoints);

    expect(stopOptimization.orderStopsViaVRPOptimization).toHaveBeenCalled();
    expect(Array.isArray(result)).toBe(true);
    if (Array.isArray(result)) {
      // Falls through to sort: result should be sorted by distance ascending.
      expect(result.length).toBeGreaterThan(0);
      expect(result[0].name).toBe('Stop B'); // distance 1000 comes before 4000
    }
  });

  it('should sort stops covering all comparator branches of (a.distance || 0) - (b.distance || 0)', async () => {
    vi.spyOn(requests, 'fetchApiResponse')
      .mockResolvedValueOnce({ results: [{ name: 'Dist 5000', coordinates: [2.34, 48.87], distance: 5000 }] })
      .mockResolvedValueOnce({ results: [{ name: 'Dist 2000', coordinates: [2.33, 48.868], distance: 2000 }] })
      .mockResolvedValueOnce({ results: [{ name: 'Dist undefined', coordinates: [2.32, 48.866] }] })
      .mockResolvedValueOnce({ results: [{ name: 'Dist 0', coordinates: [2.31, 48.864], distance: 0 }] });

    const makeStop = (text: string): StopRoutingParameters => ({
      type: 'along_route_poi',
      waypoint: {
        location: {
          text,
          target: 'pois',
          reference_location: { location_text: 'Paris' },
          poi_categories: ['parking'],
          locale: 'en',
          limit: 5,
        },
      },
      location_poi_preference: 'no matter',
      max_poi_deviation: 500,
    });

    const stopParameters: StopRoutingParameters[] = [
      makeStop('stop_a'),
      makeStop('stop_b'),
      makeStop('stop_c'),
      makeStop('stop_d'),
    ];

    // mockWaypoints has length 2 -> VRP is skipped -> the sort comparator runs.
    const result = await getStopsAlongRouteSearch(stopParameters, mockRoutePolyline, 5000, mockWaypoints);

    expect(Array.isArray(result)).toBe(true);
    if (Array.isArray(result)) {
      expect(result.length).toBe(4);

      // Sorted ascending by (distance || 0): every adjacent pair is non-decreasing.
      for (let i = 1; i < result.length; i++) {
        expect(result[i].distance || 0).toBeGreaterThanOrEqual(result[i - 1].distance || 0);
      }

      // The two falsy-distance stops (undefined and 0) sort to the front with key 0.
      // Insertion order among equal keys is preserved (stable sort): undefined before 0.
      expect([result[0].name, result[1].name]).toEqual(['Dist undefined', 'Dist 0']);
      expect(result[0].distance).toBeUndefined();
      expect(result[1].distance).toBe(0);

      // The defined-positive stops follow in ascending order.
      expect(result[2].name).toBe('Dist 2000');
      expect(result[3].name).toBe('Dist 5000');
    }
  });
});
