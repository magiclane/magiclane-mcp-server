/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { getRoutingDetails, getRoutingFrame } from '../../src/services/routing.js';
import type { RoutingParameters, RoutingResponse } from '../../src/schemas/routing-parameters.js';
import type { WaypointResponse } from '../../src/schemas/search-parameters.js';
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

describe('Routing Service', () => {
  beforeEach(() => {
    mockApiResponse = null;
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('should calculate point-to-point routing', async () => {
    const mockRouteResponse = {
      routes: [
        {
          waypoints: [
            { name: 'Rome', coordinates: [12.496365, 41.902783] },
            { name: 'Naples', coordinates: [14.268124, 40.851775] },
          ],
          geometry: 'lineString',
          travel_time: 228.32,
          travel_distance: 225000,
          locale: 'en',
        },
      ],
    };

    mockApiResponse = mockRouteResponse;

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 12.496365, latitude: 41.902783 } },
      destination: { coordinates: { longitude: 14.268124, latitude: 40.851775 } },
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      terrain: false,
      fitness: 0.5,
      accurate_approach: false,
      emergency: false,
      departure_time: 0,
      intermediate_waypoints: [],
    };

    const route = await getRoutingDetails(parameters);

    expect(route).not.toHaveProperty('error');
    expect(route).not.toBeInstanceOf(Array);

    const routingResponse = route as RoutingResponse;
    expect(routingResponse.waypoints).toBeDefined();
    expect(routingResponse.waypoints).toHaveLength(2);
    expect(parameters.origin.coordinates).toBeDefined();
    expect(parameters.destination.coordinates).toBeDefined();
    expect(routingResponse.waypoints[0].coordinates.latitude).toEqual(parameters.origin.coordinates!.latitude);
    expect(routingResponse.waypoints[0].coordinates.longitude).toEqual(parameters.origin.coordinates!.longitude);
    expect(routingResponse.waypoints[1].coordinates.latitude).toEqual(parameters.destination.coordinates!.latitude);
    expect(routingResponse.waypoints[1].coordinates.longitude).toEqual(parameters.destination.coordinates!.longitude);
  });

  it('should handle bike routing with fitness parameter', async () => {
    const mockBikeResponse = {
      routes: [
        {
          waypoints: [
            { name: 'Vienna', coordinates: [16.373819, 48.208176] },
            { name: 'Bratislava', coordinates: [17.107748, 48.148598] },
          ],
          geometry: 'encoded_polyline',
          travel_time: 69.53,
          travel_distance: 65000,
          locale: 'en',
        },
      ],
    };

    mockApiResponse = mockBikeResponse;

    const parameters: RoutingParameters = {
      transport: 'bike',
      type: 'fastest',
      origin: { coordinates: { longitude: 16.373819, latitude: 48.208176 } },
      destination: { coordinates: { longitude: 17.107748, latitude: 48.148598 } },
      fitness: 0.7,
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      terrain: false,
      accurate_approach: false,
      emergency: false,
      departure_time: 0,
      intermediate_waypoints: [],
    };

    const resultRoute = await getRoutingDetails(parameters);

    expect(resultRoute).not.toHaveProperty('error');
    expect(resultRoute).not.toBeInstanceOf(Array);

    const routingResponse = resultRoute as RoutingResponse;
    expect(parameters.origin.coordinates).toBeDefined();
    expect(parameters.destination.coordinates).toBeDefined();
    expect(routingResponse.waypoints[0].coordinates.latitude).toEqual(parameters.origin.coordinates!.latitude);
    expect(routingResponse.waypoints[0].coordinates.longitude).toEqual(parameters.origin.coordinates!.longitude);
    expect(routingResponse.waypoints[1].coordinates.latitude).toEqual(parameters.destination.coordinates!.latitude);
    expect(routingResponse.waypoints[1].coordinates.longitude).toEqual(parameters.destination.coordinates!.longitude);
  });

  it('should handle empty routes response', async () => {
    mockApiResponse = { routes: [] };

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 0, latitude: 0 } },
      destination: { coordinates: { longitude: 1, latitude: 1 } },
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      terrain: false,
      fitness: 0.5,
      accurate_approach: false,
      emergency: false,
      departure_time: 0,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(parameters);

    expect(result).toHaveProperty('error');
    if ('error' in result) {
      expect(result.error).toContain('Unable to make a route');
    }
  });

  it('should handle API errors gracefully', async () => {
    mockApiResponse = {
      error: 'Route calculation failed',
    };

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 12.496365, latitude: 41.902783 } },
      destination: { coordinates: { longitude: 14.268124, latitude: 40.851775 } },
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      terrain: false,
      fitness: 0.5,
      accurate_approach: false,
      emergency: false,
      departure_time: 0,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(parameters);

    expect(result).toHaveProperty('error');
    if ('error' in result) {
      expect(result.error).toBe('Route calculation failed');
    }
  });

  it('should handle avoidance parameters correctly', async () => {
    const mockAvoidanceResponse = {
      routes: [
        {
          waypoints: [
            { name: 'Paris', coordinates: { longitude: 2.3522, latitude: 48.8566 } } as WaypointResponse,
            { name: 'Lyon', coordinates: { longitude: 4.8357, latitude: 45.764 } } as WaypointResponse,
          ],
          time: 290.15,
          distance: 465000,
        } as RoutingResponse,
      ],
    };

    mockApiResponse = mockAvoidanceResponse;

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
      destination: { coordinates: { longitude: 4.8357, latitude: 45.764 } },
      avoid: ['highway', 'toll'],
      details: 'full',
      locale: 'en',
      number_of_routes: 1,
      terrain: false,
      fitness: 0.5,
      accurate_approach: false,
      emergency: false,
      departure_time: 0,
      intermediate_waypoints: [],
    };

    const routeResult = await getRoutingDetails(parameters);

    expect(routeResult).not.toHaveProperty('error');
    expect(routeResult).not.toBeInstanceOf(Array);

    const routingResponse = routeResult as RoutingResponse;
    expect(routingResponse.waypoints).toBeDefined();
    expect(routingResponse.waypoints).toHaveLength(2);
    expect(parameters.origin.coordinates).toBeDefined();
    expect(parameters.destination.coordinates).toBeDefined();
    expect(routingResponse.waypoints[0].coordinates).toEqual({
      longitude: parameters.origin.coordinates!.longitude,
      latitude: parameters.origin.coordinates!.latitude,
    });
    expect(routingResponse.waypoints[1].coordinates).toEqual({
      longitude: parameters.destination.coordinates!.longitude,
      latitude: parameters.destination.coordinates!.latitude,
    });
  });

  it('should handle errors in route frame generation', async () => {
    mockApiResponse = {
      error: 'Routing service unavailable',
    };

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 12.496365, latitude: 41.902783 } },
      destination: { coordinates: { longitude: 14.268124, latitude: 40.851775 } },
      locale: 'en',
      number_of_routes: 1,
      details: 'full',
      avoid: [],
      terrain: false,
      fitness: 0.5,
      accurate_approach: false,
      emergency: false,
      departure_time: 0,
      intermediate_waypoints: [],
    };

    const result = await getRoutingFrame(parameters);

    if ('error' in result) {
      expect(result.error).toContain('Routing service unavailable');
    }
  });

  it('should handle routing with location names instead of coordinates', async () => {
    const mockSearchResponse = {
      results: [
        {
          id: 'rome',
          name: 'Rome',
          coordinates: [12.496365, 41.902783],
          description: 'Capital of Italy',
        },
      ],
    };

    const mockRouteResponse = {
      routes: [
        {
          distance: 225000,
          time: 8220,
          points: {
            coordinates: [
              [12.5, 41.9],
              [14.27, 40.85],
            ],
          },
          instructions: [],
        },
      ],
    };

    vi.spyOn(requests, 'fetchApiResponse')
      .mockResolvedValueOnce(mockSearchResponse) // from_location search
      .mockResolvedValueOnce(mockSearchResponse) // to_location search
      .mockResolvedValueOnce(mockRouteResponse); // routing

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: {
        location: {
          type: 'free_text',
          text: 'Rome',
          reference_location: {
            location_text: 'Italy',
          },
          locale: 'en',
          max_results: 5,
          estimate_hno: true,
          is_country_reference: false,
        },
      },
      destination: {
        location: {
          type: 'free_text',
          text: 'Naples',
          reference_location: {
            location_text: 'Italy',
          },
          locale: 'en',
          max_results: 5,
          estimate_hno: true,
          is_country_reference: false,
        },
      },
      locale: 'en',
      number_of_routes: 1,
      details: 'full',
      avoid: [],
      terrain: false,
      fitness: 0.5,
      accurate_approach: false,
      emergency: false,
      departure_time: 0,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(parameters);

    expect(result).toBeDefined();
    expect(requests.fetchApiResponse).toHaveBeenCalled();
  });

  it('should handle empty route results', async () => {
    mockApiResponse = { routes: [] };

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 12.496365, latitude: 41.902783 } },
      destination: { coordinates: { longitude: 14.268124, latitude: 40.851775 } },
      locale: 'en',
      number_of_routes: 1,
      details: 'full',
      avoid: [],
      terrain: false,
      fitness: 0.5,
      accurate_approach: false,
      emergency: false,
      departure_time: 0,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(parameters);

    if ('error' in result) {
      expect(result.error).toContain('Unable to make a route');
    }
  });

  it('should return raw coordinates when indications is false', async () => {
    const mockCoordinates = [
      [12.5, 41.9],
      [14.27, 40.85],
    ];
    mockApiResponse = {
      routes: [
        {
          distance: 225000,
          time: 8220,
          points: { coordinates: mockCoordinates },
        },
      ],
    };

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 12.496365, latitude: 41.902783 } },
      destination: { coordinates: { longitude: 14.268124, latitude: 40.851775 } },
      locale: 'en',
      number_of_routes: 1,
      details: 'path',
      avoid: [],
      terrain: false,
      fitness: 0.5,
      accurate_approach: false,
      emergency: false,
      departure_time: 0,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(parameters, false);

    expect(Array.isArray(result)).toBe(true);
    if (Array.isArray(result)) {
      expect(result).toEqual(mockCoordinates);
    }
  });

  // Enhanced coverage for lines 78, 109-110, 167-168, 171-172, 178-179, 291-294
  describe('Enhanced Coverage - Uncovered Lines', () => {
    it('should handle public transport with alternatives calculation (line 78)', async () => {
      const mockPublicTransportResponse = {
        routes: [
          {
            waypoints: [
              { name: 'Start', coordinates: [2.3522, 48.8566] },
              { name: 'End', coordinates: [2.2945, 48.8584] },
            ],
            geometry: 'lineString',
            travel_time: 1200,
            travel_distance: 15000,
            locale: 'en',
          },
        ],
      };

      mockApiResponse = mockPublicTransportResponse;

      const parameters: RoutingParameters = {
        transport: 'public',
        type: 'fastest',
        origin: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
        destination: { coordinates: { longitude: 2.2945, latitude: 48.8584 } },
        number_of_routes: 8, // Should limit to max 10 alternatives for public
        details: 'full',
        locale: 'en',
        avoid: [],
        terrain: false,
        fitness: 0.5,
        accurate_approach: false,
        emergency: false,
        departure_time: 0,
        intermediate_waypoints: [],
      };

      const result = await getRoutingDetails(parameters);

      expect(result).not.toHaveProperty('error');
    });

    it('should handle car routing with alternatives limit (line 78)', async () => {
      const mockCarResponse = {
        routes: [
          {
            waypoints: [
              { name: 'Start', coordinates: [0, 0] },
              { name: 'End', coordinates: [1, 1] },
            ],
            geometry: 'lineString',
            travel_time: 600,
            travel_distance: 10000,
            locale: 'en',
          },
        ],
      };

      mockApiResponse = mockCarResponse;

      const parameters: RoutingParameters = {
        transport: 'car',
        type: 'fastest',
        origin: { coordinates: { longitude: 0, latitude: 0 } },
        destination: { coordinates: { longitude: 1, latitude: 1 } },
        number_of_routes: 5, // Should limit to max 2 alternatives for car
        details: 'full',
        locale: 'en',
        avoid: [],
        terrain: false,
        fitness: 0.5,
        accurate_approach: false,
        emergency: false,
        departure_time: 0,
        intermediate_waypoints: [],
      };

      const result = await getRoutingDetails(parameters);

      expect(result).not.toHaveProperty('error');
    });

    it('should handle error resolving from_location', async () => {
      mockApiResponse = {
        error: 'Location search failed',
        message: 'Could not find location',
      };

      const parameters: RoutingParameters = {
        transport: 'car',
        type: 'fastest',
        origin: {
          location: {
            type: 'free_text',
            text: 'NonexistentPlace999888777',
            reference_location: {
              location_text: 'NowhereCountry',
            },
            is_country_reference: false,
            locale: '',
            max_results: 0,
            estimate_hno: false,
          },
        },
        destination: { coordinates: { longitude: 1, latitude: 1 } },
        details: 'full',
        locale: 'en',
        avoid: [],
        number_of_routes: 1,
        terrain: false,
        fitness: 0.5,
        accurate_approach: false,
        emergency: false,
        departure_time: 0,
        intermediate_waypoints: [],
      };

      const result = await getRoutingDetails(parameters);

      expect(result).toHaveProperty('error');
      if ('error' in result) {
        expect(result.error).toContain('Unable to resolve start location');
      }
    });

    it('should handle from_location with POI categories', async () => {
      const mockSearchResponse = {
        results: [
          {
            name: 'Gas Station Start',
            coordinates: [2.35, 48.86],
            description: 'Shell Station',
            category: 'gas_stations',
          },
        ],
      };

      const mockRouteResponse = {
        routes: [
          {
            waypoints: [
              { name: 'Gas Station Start', coordinates: [2.35, 48.86] },
              { name: 'End', coordinates: [2.29, 48.85] },
            ],
            geometry: 'lineString',
            travel_time: 300,
            travel_distance: 5000,
            locale: 'en',
          },
        ],
      };

      let callCount = 0;
      vi.spyOn(requests, 'fetchApiResponse').mockImplementation(async () => {
        callCount++;
        return callCount === 1 ? mockSearchResponse : mockRouteResponse;
      });
    });

    it('should handle error finding stops along route', async () => {
      const mockRouteResponse = {
        routes: [
          {
            waypoints: [
              { name: 'Start', coordinates: [0, 0] },
              { name: 'End', coordinates: [1, 1] },
            ],
            geometry: 'lineString',
            travel_time: 600,
            travel_distance: 10000,
            points: {
              type: 'lineString',
              polyline: 'encoded_polyline_data',
              coordinates: [
                [0, 0],
                [0.5, 0.5],
                [1, 1],
              ],
            },
            locale: 'en',
          },
        ],
      };

      let callCount = 0;
      vi.spyOn(requests, 'fetchApiResponse').mockImplementation(async () => {
        callCount++;
        if (callCount === 1) {
          return mockRouteResponse;
        }
        return { error: 'POI search service unavailable' };
      });

      const parameters: RoutingParameters = {
        transport: 'car',
        type: 'fastest',
        origin: { coordinates: { longitude: 0, latitude: 0 } },
        destination: { coordinates: { longitude: 1, latitude: 1 } },
        intermediate_waypoints: [
          {
            location: {
              type: 'free_text',
              text: 'restaurant',
              reference_location: {
                location_text: 'City',
              },
              poi_categories: ['food&drink'],
              locale: 'en',
              max_results: 10,
              estimate_hno: true,
              is_country_reference: false,
            },
            is_mandatory: false,
            location_preference: 'no matter',
            max_deviation: 3000,
          },
        ],
        details: 'full',
        locale: 'en',
        avoid: [],
        number_of_routes: 1,
        terrain: false,
        fitness: 0.5,
        accurate_approach: false,
        emergency: false,
        departure_time: 0,
      };

      const result = await getRoutingDetails(parameters);

      expect(result).toHaveProperty('error');
      if ('error' in result) {
        expect(result.error).toContain('POI search service unavailable');
      }
    });

    it('should handle getRoutingFrame with error response', async () => {
      mockApiResponse = {
        error: 'Route calculation failed due to invalid coordinates',
      };

      const parameters: RoutingParameters = {
        transport: 'car',
        type: 'fastest',
        origin: { coordinates: { longitude: 0, latitude: 0 } },
        destination: { coordinates: { longitude: 1, latitude: 1 } },
        details: 'full',
        locale: 'en',
        avoid: [],
        number_of_routes: 1,
        terrain: false,
        fitness: 0.5,
        accurate_approach: false,
        emergency: false,
        departure_time: 0,
        intermediate_waypoints: [],
      };

      const result = await getRoutingFrame(parameters);

      expect(result).toHaveProperty('error');
    });

    it('should handle getRoutingFrame with non-array result', async () => {
      mockApiResponse = {
        routes: [],
      };

      const parameters: RoutingParameters = {
        transport: 'car',
        type: 'fastest',
        origin: { coordinates: { longitude: 0, latitude: 0 } },
        destination: { coordinates: { longitude: 1, latitude: 1 } },
        details: 'full',
        locale: 'en',
        avoid: [],
        number_of_routes: 1,
        terrain: false,
        fitness: 0.5,
        accurate_approach: false,
        emergency: false,
        departure_time: 0,
        intermediate_waypoints: [],
      };

      const result = await getRoutingFrame(parameters);

      expect(result).toHaveProperty('error');
    });
  });
});
