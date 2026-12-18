/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { getRoutingCoordinates, getRoutingDetails, getRoutingFrame } from '../../src/services/routing.js';
import { decodePolyline } from '../../src/utils/polyline.js';
import type { RoutingParameters, RoutingResponse } from '../../src/schemas/routing-parameters.js';
import type { WaypointResponse } from '../../src/schemas/waypoints-parameters.js';
import * as requests from '../../src/utils/requests.js';
import * as searchAlongRoute from '../../src/services/search-along-route.js';
import * as staticMapRender from '../../src/services/static-map-render.js';
import * as search from '../../src/services/search.js';
// Mock the requests module
let mockApiResponse: any = null;

// Shared base implementation for the fetchApiResponse spy. When `mockApiResponse`
// is set, it is returned; otherwise the real request is delegated.
const baseFetchApiResponse = async (url: string, _payload: any): Promise<any> => {
  if (mockApiResponse) {
    return mockApiResponse;
  }
  // Hermetic guard: never fall through to the live API from tests.
  return { error: `Unmocked fetchApiResponse call in test: ${url}`, status_code: 599 };
};

vi.spyOn(requests, 'fetchApiResponse').mockImplementation(baseFetchApiResponse);

// Applies to every test in this file. Re-establish the shared base implementation
// before each test. Individual tests override the spy with their own
// `mockResolvedValueOnce`/`mockImplementation` sequences, and the "Routing Service"
// block's `afterAll(vi.restoreAllMocks)` fully restores the real function. Without
// this reset, later tests that rely solely on `mockApiResponse` would either leak
// a previous test's mock or hit the real network. Using `vi.spyOn` re-creates the
// spy even after it has been restored, and `mockReset` clears any leftover
// once-implementations before we reinstall the base behaviour.
beforeEach(() => {
  mockApiResponse = null;
  const spy = vi.spyOn(requests, 'fetchApiResponse');
  spy.mockReset();
  spy.mockImplementation(baseFetchApiResponse);
});

describe('Routing Service', () => {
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
      fitness_factor: 0.5,
      emergency: false,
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
    const waypoint0 = routingResponse.waypoints[0];
    const waypoint1 = routingResponse.waypoints[1];
    if (!Array.isArray(waypoint0) && !Array.isArray(waypoint1)) {
      expect(waypoint0.coordinates[1]).toEqual(parameters.origin.coordinates!.latitude);
      expect(waypoint0.coordinates[0]).toEqual(parameters.origin.coordinates!.longitude);
      expect(waypoint1.coordinates[1]).toEqual(parameters.destination.coordinates!.latitude);
      expect(waypoint1.coordinates[0]).toEqual(parameters.destination.coordinates!.longitude);
    }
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
      fitness_factor: 0.7,
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      emergency: false,
      intermediate_waypoints: [],
    };

    const resultRoute = await getRoutingDetails(parameters);

    expect(resultRoute).not.toHaveProperty('error');
    expect(resultRoute).not.toBeInstanceOf(Array);

    const routingResponse = resultRoute as RoutingResponse;
    expect(parameters.origin.coordinates).toBeDefined();
    expect(parameters.destination.coordinates).toBeDefined();
    const waypoint0 = routingResponse.waypoints[0];
    const waypoint1 = routingResponse.waypoints[1];
    if (!Array.isArray(waypoint0) && !Array.isArray(waypoint1)) {
      expect(waypoint0.coordinates[1]).toEqual(parameters.origin.coordinates!.latitude);
      expect(waypoint0.coordinates[0]).toEqual(parameters.origin.coordinates!.longitude);
      expect(waypoint1.coordinates[1]).toEqual(parameters.destination.coordinates!.latitude);
      expect(waypoint1.coordinates[0]).toEqual(parameters.destination.coordinates!.longitude);
    }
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
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Unable to compute route using these input parameters.');
    expect((result as any).status_code).toBe(500);
  });

  it('should handle API errors gracefully', async () => {
    mockApiResponse = {
      error: 'Route calculation failed',
      status_code: 500,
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
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toBe('Route calculation failed');
    expect((result as any).status_code).toBe(500);
  });

  it('should handle vehicle parameters', async () => {
    const mockVehicleResponse = {
      routes: [
        {
          waypoints: [
            { name: 'Berlin', coordinates: [13.405, 52.52] },
            { name: 'Munich', coordinates: [11.582, 48.1351] },
          ],
          geometry: 'lineString',
          travel_time: 21600,
          travel_distance: 585000,
          locale: 'en',
          points: {
            coordinates: [
              [13.405, 52.52],
              [13.41, 52.51],
              [11.582, 48.1351],
            ],
          },
        },
      ],
    };

    mockApiResponse = mockVehicleResponse;

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 13.405, latitude: 52.52 } },
      destination: { coordinates: { longitude: 11.582, latitude: 48.1351 } },
      details: 'full',
      locale: 'en',
      avoid: ['toll', 'highway'],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
      vehicle: {
        profile: 'road',
        mass: 1500,
        speed: 27.78,
        fuel: 'electric',
        height: 150,
        length: 450,
        width: 180,
        axle: 800,
        plate: 'AB-123-CD',
        ev: {
          batt_capacity: 75000,
          departure_soc: 0.8,
          chargerArrival_soc: 0.2,
          chargerDeparture_soc: 0.8,
          destination_soc: 0.3,
          charger_overhead: 10,
          range: 300000,
        },
      },
    };

    const result = await getRoutingDetails(parameters);

    expect(result).not.toHaveProperty('error');
    expect(result).not.toBeInstanceOf(Array);

    const routingResponse = result as RoutingResponse;
    expect(routingResponse.waypoints).toBeDefined();
    expect(routingResponse.waypoints).toHaveLength(2);
  });

  it('should handle avoidance parameters correctly', async () => {
    const mockAvoidanceResponse = {
      routes: [
        {
          waypoints: [
            { name: 'Paris', coordinates: [2.3522, 48.8566] } as WaypointResponse,
            { name: 'Lyon', coordinates: [4.8357, 45.764] } as WaypointResponse,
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
      fitness_factor: 0.5,
      emergency: false,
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
    const waypoint0 = routingResponse.waypoints[0];
    const waypoint1 = routingResponse.waypoints[1];
    if (!Array.isArray(waypoint0) && !Array.isArray(waypoint1)) {
      expect(waypoint0.coordinates[0]).toEqual(parameters.origin.coordinates!.longitude);
      expect(waypoint0.coordinates[1]).toEqual(parameters.origin.coordinates!.latitude);
      expect(waypoint1.coordinates[0]).toEqual(parameters.destination.coordinates!.longitude);
      expect(waypoint1.coordinates[1]).toEqual(parameters.destination.coordinates!.latitude);
    }
  });

  it('should handle errors in route frame generation', async () => {
    mockApiResponse = {
      error: 'Routing service unavailable',
      status_code: 503,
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
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingFrame(parameters, 'png');

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Routing service unavailable');
    expect((result as any).status_code).toBe(503);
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
          text: 'Rome',
          target: 'addresses',
          reference_location: {
            location_text: 'Italy',
          },
          locale: 'en',
          limit: 5,
        },
      },
      destination: {
        location: {
          text: 'Naples',
          target: 'addresses',
          reference_location: {
            location_text: 'Italy',
          },
          locale: 'en',
          limit: 5,
        },
      },
      locale: 'en',
      number_of_routes: 1,
      details: 'full',
      avoid: [],
      fitness_factor: 0.5,
      emergency: false,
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
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Unable to compute route using these input parameters.');
    expect((result as any).status_code).toBe(500);
  });

  it('should return raw coordinates when indications is false', async () => {
    const mockCoordinates = [
      [12.5, 41.9],
      [14.27, 40.85],
    ];
    mockApiResponse = {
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
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(parameters);

    expect(result).not.toHaveProperty('error');
    expect(result).not.toBeInstanceOf(Array);

    const routingResponse = result as RoutingResponse;
    expect(routingResponse.waypoints).toBeDefined();
    expect(routingResponse.waypoints).toHaveLength(2);
  });

  it('should set destination waypoint name from location text when destination is resolved by search', async () => {
    const refLocationResponse = {
      results: [
        {
          name: 'France',
          coordinates: [2.2137, 46.2276],
          description: 'Countries',
        },
      ],
    };

    const fromSearchResponse = {
      results: [
        {
          name: 'Paris Gare du Nord',
          coordinates: [2.3553, 48.8809],
          description: 'Train Station',
        },
      ],
    };

    const toSearchResponse = {
      results: [
        {
          name: 'Lyon Part-Dieu',
          coordinates: [4.8591, 45.7602],
          description: 'Train Station',
        },
      ],
    };

    const mockRouteResponse = {
      routes: [
        {
          distance: 465000,
          time: 16200,
          points: {
            coordinates: [
              [2.3553, 48.8809],
              [4.8591, 45.7602],
            ],
          },
          instructions: [],
        },
      ],
    };

    vi.spyOn(requests, 'fetchApiResponse')
      .mockResolvedValueOnce(refLocationResponse)
      .mockResolvedValueOnce(fromSearchResponse)
      .mockResolvedValueOnce(toSearchResponse)
      .mockResolvedValueOnce(mockRouteResponse);

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: {
        location: {
          text: 'Paris',
          target: 'addresses',
          reference_location: { location_text: 'France' },
          locale: 'en',
          limit: 5,
        },
      },
      destination: {
        location: {
          text: 'Lyon',
          target: 'addresses',
          reference_location: { location_text: 'France' },
          locale: 'en',
          limit: 5,
        },
      },
      locale: 'en',
      number_of_routes: 1,
      details: 'full',
      avoid: [],
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(parameters);

    expect(result).not.toHaveProperty('error');
    const routingResponse = result as RoutingResponse;
    expect(routingResponse.waypoints).toHaveLength(2);

    // Verify the destination waypoint name is set from destination.location.text (line 158)
    const destinationWaypoint = routingResponse.waypoints[1] as WaypointResponse;
    expect(destinationWaypoint.name).toBe('Lyon');

    // Also verify origin name is set from origin.location.text
    const originWaypoint = routingResponse.waypoints[0] as WaypointResponse;
    expect(originWaypoint.name).toBe('Paris');
  });
});

describe('Parameters parsing', () => {
  it('should handle public transport with alternatives calculation', async () => {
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

    // Self-contained spy providing two sequential responses. Public-transport
    // routing with alternatives may issue more than one request, so we supply
    // two `mockResolvedValueOnce` responses instead of relying on the shared
    // `mockApiResponse` global.
    vi.spyOn(requests, 'fetchApiResponse')
      .mockResolvedValueOnce(mockPublicTransportResponse as any)
      .mockResolvedValueOnce(mockPublicTransportResponse as any);

    const parameters: RoutingParameters = {
      transport: 'public',
      type: 'fastest',
      origin: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
      destination: { coordinates: { longitude: 2.2945, latitude: 48.8584 } },
      number_of_routes: 10,
      details: 'full',
      locale: 'en',
      avoid: [],
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(parameters);

    expect(result).not.toHaveProperty('error');
  });

  it('should handle error resolving from_location', async () => {
    mockApiResponse = {
      error: "No results found for 'NonexistentPlace999888777' location.",
      status_code: 404,
    };

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: {
        location: {
          text: 'NonexistentPlace999888777',
          target: 'addresses',
          reference_location: {
            location_text: 'NowhereCountry',
          },
          locale: 'en',
          limit: 5,
        },
      },
      destination: { coordinates: { longitude: 1, latitude: 1 } },
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain(
      "Unable to resolve start location: No results found for 'NonexistentPlace999888777' location."
    );
    expect((result as any).status_code).toBe(404);
  });

  it('should handle error resolving to_location', async () => {
    mockApiResponse = {
      error: "No results found for 'NonexistentDestination123' location",
      status_code: 404,
    };

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 0, latitude: 0 } },
      destination: {
        location: {
          text: 'NonexistentDestination123',
          target: 'addresses',
          reference_location: {
            location_text: 'UnknownPlace',
          },
          locale: 'en',
          limit: 5,
        },
      },
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain(
      "Unable to resolve destination: No results found for 'NonexistentDestination123' location"
    );
    expect((result as any).status_code).toBe(404);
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

    // Dispatch by endpoint (not call order): resolving a POI origin may issue more
    // than one search call (e.g. geocoding the reference location text first).
    const calledUrls: string[] = [];
    vi.spyOn(requests, 'fetchApiResponse').mockImplementation(async (url: string) => {
      calledUrls.push(url);
      return url.includes('/locate') ? mockSearchResponse : mockRouteResponse;
    });

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: {
        location: {
          text: 'gas station',
          target: 'pois',
          poi_categories: ['gas_stations'],
          reference_location: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
          locale: 'en',
          limit: 5,
        },
      },
      destination: { coordinates: { longitude: 2.29, latitude: 48.85 } },
      locale: 'en',
      number_of_routes: 1,
      details: 'full',
      avoid: [],
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(parameters);

    // Origin resolved through the POI search, then the route is computed.
    expect(result).toBeDefined();
    expect(result).not.toHaveProperty('error');
    expect(calledUrls.some((u) => u.includes('/locate'))).toBe(true);
    expect(calledUrls.some((u) => u.includes('/routing'))).toBe(true);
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
      return { error: 'POI search service unavailable', status_code: 503 };
    });

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 0, latitude: 0 } },
      destination: { coordinates: { longitude: 1, latitude: 1 } },
      intermediate_waypoints: [
        {
          type: 'along_route_poi',
          waypoint: {
            location: {
              text: 'restaurant',
              target: 'pois',
              reference_location: {
                location_text: 'City',
              },
              poi_categories: ['food&drink'],
              locale: 'en',
              limit: 10,
            },
          },
          location_poi_preference: 'no matter',
          max_poi_deviation: 3000,
        },
      ],
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
    };

    const result = await getRoutingDetails(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('POI search service unavailable');
    expect((result as any).status_code).toBe(503);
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
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingFrame(parameters, 'png');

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
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingFrame(parameters, 'png');

    expect(result).toHaveProperty('error');
  });

  it('should handle intermediate waypoint errors in routing', async () => {
    let callCount = 0;
    vi.mocked(requests.fetchApiResponse).mockImplementation(async (_url: string, _payload: any): Promise<any> => {
      callCount++;
      // First call for initial route calculation
      if (callCount === 1) {
        return {
          routes: [
            {
              waypoints: [
                { name: 'Start', coordinates: [0, 0] },
                { name: 'End', coordinates: [1, 1] },
              ],
              points: {
                polyline: 'test_polyline',
                coordinates: [
                  [0, 0],
                  [1, 1],
                ],
              },
            },
          ],
        };
      }
      // Second call for intermediate stop search should fail
      return { error: 'Unable to compute route using these input parameters.', status_code: 500 };
    });

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 0, latitude: 0 } },
      destination: { coordinates: { longitude: 1, latitude: 1 } },
      intermediate_waypoints: [
        {
          type: 'along_route_poi',
          waypoint: {
            location: {
              text: 'gas station',
              target: 'pois',
              reference_location: { location_text: 'City' },
              poi_categories: ['gas_stations'],
              locale: 'en',
              limit: 5,
            },
          },
          location_poi_preference: 'midpoint of the route',
          max_poi_deviation: 2000,
        },
      ],
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
    };

    const result = await getRoutingDetails(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Unable to compute route using these input parameters.');
  });

  it('should handle empty routes array in routing API response', async () => {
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
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Unable to compute route using these input parameters.');
    expect((result as any).status_code).toBe(500);
  });

  it('should handle routing API error in intermediate stops', async () => {
    let callCount = 0;
    vi.mocked(requests.fetchApiResponse).mockImplementation(async (url: string, _payload: any): Promise<any> => {
      callCount++;
      if (callCount === 1) {
        // First call returns error
        return { error: 'Invalid route parameters', status_code: 400 };
      }
      return mockApiResponse || { error: `Unmocked fetchApiResponse call in test: ${url}`, status_code: 599 };
    });

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 0, latitude: 0 } },
      destination: { coordinates: { longitude: 1, latitude: 1 } },
      intermediate_waypoints: [
        {
          type: 'along_route_poi',
          waypoint: {
            location: {
              text: 'parking',
              target: 'pois',
              reference_location: { location_text: 'Downtown' },
              poi_categories: ['parking'],
              locale: 'en',
              limit: 3,
            },
          },
          location_poi_preference: 'no matter',
          max_poi_deviation: 1000,
        },
      ],
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
    };

    const result = await getRoutingDetails(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Route calculation failed: Invalid route parameters');
    expect((result as any).status_code).toBe(400);
  });

  it('should handle empty routes in intermediate stop calculation', async () => {
    let callCount = 0;
    vi.mocked(requests.fetchApiResponse).mockImplementation(async (url: string, _payload: any): Promise<any> => {
      callCount++;
      if (callCount === 1) {
        return { routes: [] };
      }
      return mockApiResponse || { error: `Unmocked fetchApiResponse call in test: ${url}`, status_code: 599 };
    });

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 0, latitude: 0 } },
      destination: { coordinates: { longitude: 1, latitude: 1 } },
      intermediate_waypoints: [
        {
          type: 'along_route_poi',
          waypoint: {
            location: {
              text: 'hotel',
              target: 'pois',
              reference_location: { coordinates: { longitude: 0.5, latitude: 0.5 } },
              poi_categories: ['accommodation'],
              locale: 'en',
              limit: 5,
            },
          },
          location_poi_preference: 'no matter',
          max_poi_deviation: 5000,
        },
      ],
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
    };

    const result = await getRoutingDetails(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Unable to find a route between these locations.');
    expect((result as any).status_code).toBe(404);
  });

  it('should handle error from getStopsAlongRouteSearch', async () => {
    // Mock the route calculation to succeed
    mockApiResponse = {
      routes: [
        {
          waypoints: [
            { name: 'Start', coordinates: [0, 0] },
            { name: 'End', coordinates: [1, 1] },
          ],
          points: {
            polyline: 'test_polyline_string',
            coordinates: [
              [0, 0],
              [0.5, 0.5],
              [1, 1],
            ],
          },
          travel_time: 3600,
          travel_distance: 100000,
        },
      ],
    };

    // Mock getStopsAlongRouteSearch to return an error
    vi.spyOn(searchAlongRoute, 'getStopsAlongRouteSearch').mockResolvedValue({
      error: 'POI search service failed',
      status_code: 503,
    } as any);

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 0, latitude: 0 } },
      destination: { coordinates: { longitude: 1, latitude: 1 } },
      intermediate_waypoints: [
        {
          type: 'along_route_poi',
          waypoint: {
            location: {
              text: 'restaurant',
              target: 'pois',
              reference_location: { location_text: 'City Center' },
              poi_categories: ['food&drink'],
              locale: 'en',
              limit: 5,
            },
          },
          location_poi_preference: 'midpoint of the route',
          max_poi_deviation: 3000,
        },
      ],
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
    };

    const result = await getRoutingDetails(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Unable to find stops along route: POI search service failed');
    expect((result as any).error).toContain('POI search service failed');
    expect((result as any).status_code).toBe(503);
  });

  it('should handle null points field in getRoutingCoordinates', async () => {
    // Mock API response with null points field
    mockApiResponse = {
      routes: [
        {
          waypoints: [
            { name: 'Start', coordinates: [0, 0] },
            { name: 'End', coordinates: [1, 1] },
          ],
          travel_time: 3600,
          travel_distance: 100000,
          points: null, // points is null
        },
      ],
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
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingCoordinates(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toBe('Routing coordinates are not available.');
    expect((result as any).status_code).toBe(500);
  });

  it('should handle undefined points field in getRoutingCoordinates', async () => {
    // Mock API response without points field (undefined)
    mockApiResponse = {
      routes: [
        {
          waypoints: [
            { name: 'Start', coordinates: [0, 0] },
            { name: 'End', coordinates: [1, 1] },
          ],
          travel_time: 3600,
          travel_distance: 100000,
          // points field is completely missing (undefined)
        },
      ],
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
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingCoordinates(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toBe('Routing coordinates are not available.');
    expect((result as any).status_code).toBe(500);
  });

  it('should successfully generate routing frame with rendered path', async () => {
    // Mock successful route calculation with coordinates
    mockApiResponse = {
      routes: [
        {
          waypoints: [
            { name: 'Start', coordinates: [2.35, 48.85] },
            { name: 'End', coordinates: [2.29, 48.86] },
          ],
          points: {
            coordinates: [
              [2.35, 48.85, 0],
              [2.32, 48.855, 0],
              [2.29, 48.86, 0],
            ],
            polyline: 'encoded_polyline_data',
          },
          travel_time: 1800,
          travel_distance: 50000,
        },
      ],
    };

    // Mock the getRenderedPath function to return a rendered image
    const mockRenderResult = new Uint8Array(Buffer.from('base64_encoded_image_data'));

    vi.spyOn(staticMapRender, 'getRenderedPath').mockResolvedValue(mockRenderResult);

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 2.35, latitude: 48.85 } },
      destination: { coordinates: { longitude: 2.29, latitude: 48.86 } },
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingFrame(parameters, 'png');

    expect(result).toBeDefined();
    expect(result).not.toHaveProperty('error');
    if (!('error' in result)) {
      // getRoutingFrame now returns the rendered image plus the route details.
      expect(result.image).toBeInstanceOf(Uint8Array);
      expect(result.info).toBeDefined();
      expect(result.info.waypoints).toBeDefined();
    }
    expect(staticMapRender.getRenderedPath).toHaveBeenCalledWith(
      [
        [2.35, 48.85],
        [2.32, 48.855],
        [2.29, 48.86],
      ],
      'png'
    );

    vi.restoreAllMocks();
  });

  it('should return coordinate pairs from getRoutingCoordinates on success', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue({
      routes: [
        {
          waypoints: [
            { name: 'Start', coordinates: [2.35, 48.85] },
            { name: 'End', coordinates: [2.29, 48.86] },
          ],
          points: {
            coordinates: [
              [2.35, 48.85, 0],
              [2.29, 48.86, 0],
            ],
          },
          distance: 5000,
          time: 600,
        },
      ],
    } as any);

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 2.35, latitude: 48.85 } },
      destination: { coordinates: { longitude: 2.29, latitude: 48.86 } },
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingCoordinates(parameters);

    expect(result).not.toHaveProperty('error');
    expect(result).toEqual([
      [2.35, 48.85],
      [2.29, 48.86],
    ]);

    vi.restoreAllMocks();
  });

  it('should propagate API errors from getRoutingCoordinates', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue({
      error: 'Routing service unavailable',
      status_code: 503,
    } as any);

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 0, latitude: 0 } },
      destination: { coordinates: { longitude: 1, latitude: 1 } },
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingCoordinates(parameters);

    expect(result).toHaveProperty('error');
    expect((result as any).status_code).toBe(503);

    vi.restoreAllMocks();
  });

  it('should return an error from getRoutingFrame when the route has no coordinates', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue({
      routes: [
        {
          waypoints: [
            { name: 'Start', coordinates: [0, 0] },
            { name: 'End', coordinates: [1, 1] },
          ],
          // no points.coordinates
          distance: 1000,
          time: 120,
        },
      ],
    } as any);

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 0, latitude: 0 } },
      destination: { coordinates: { longitude: 1, latitude: 1 } },
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingFrame(parameters, 'png');

    expect(result).toHaveProperty('error');
    expect((result as any).error).toBe('Routing coordinates are not available.');
    expect((result as any).status_code).toBe(500);

    vi.restoreAllMocks();
  });

  it('should propagate rendering errors from getRoutingFrame', async () => {
    vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue({
      routes: [
        {
          waypoints: [
            { name: 'Start', coordinates: [0, 0] },
            { name: 'End', coordinates: [1, 1] },
          ],
          points: {
            coordinates: [
              [0, 0],
              [1, 1],
            ],
          },
          distance: 1000,
          time: 120,
        },
      ],
    } as any);
    vi.spyOn(staticMapRender, 'getRenderedPath').mockResolvedValue({
      error: 'Rendering service unavailable',
      status_code: 502,
    } as any);

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 0, latitude: 0 } },
      destination: { coordinates: { longitude: 1, latitude: 1 } },
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const result = await getRoutingFrame(parameters, 'png');

    expect(result).toHaveProperty('error');
    expect((result as any).error).toBe('Rendering service unavailable');
    expect((result as any).status_code).toBe(502);

    vi.restoreAllMocks();
  });

  it('should accept an intermediate waypoint provided as raw coordinates (type="coordinates")', async () => {
    const finalRouteResponse = {
      routes: [
        {
          waypoints: [
            { name: 'Start', coordinates: [2.3522, 48.8566] },
            { name: 'Input waypoint coordinates', coordinates: [2.3, 48.87] },
            { name: 'End', coordinates: [2.337, 48.861] },
          ],
          geometry: 'lineString',
          travel_time: 600,
          travel_distance: 5000,
          points: {
            coordinates: [
              [2.3522, 48.8566],
              [2.3, 48.87],
              [2.337, 48.861],
            ],
          },
        },
      ],
    };

    // Only the routing API is called — no search step, because the intermediate
    // waypoint is supplied as raw coordinates.
    vi.spyOn(requests, 'fetchApiResponse').mockImplementationOnce(async (): Promise<any> => finalRouteResponse);

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
      destination: { coordinates: { longitude: 2.337, latitude: 48.861 } },
      intermediate_waypoints: [
        {
          type: 'coordinates',
          waypoint: {
            coordinates: { longitude: 2.3, latitude: 48.87 },
          },
          location_poi_preference: 'no matter',
          max_poi_deviation: 500,
        },
      ],
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
    };

    const result = await getRoutingDetails(parameters);

    expect(result).not.toHaveProperty('error');
    const routingResponse = result as RoutingResponse;
    expect(routingResponse.waypoints).toBeDefined();
    // origin + coordinate stop + destination = 3 waypoints
    expect((routingResponse.waypoints as any[]).length).toBe(3);
    // Middle waypoint should carry the raw coordinates we provided.
    const middle = (routingResponse.waypoints as any[])[1];
    const [lon, lat] = Array.isArray(middle) ? middle : middle.coordinates;
    expect(lon).toBe(2.3);
    expect(lat).toBe(48.87);
  });

  it('should dedupe consecutive waypoints with identical coordinates after stop resolution', async () => {
    // Triggers the dedup filter at the tail of getRouteIntermediateStops by
    // having `getStopsAlongRouteSearch` return TWO intermediate stops
    vi.spyOn(searchAlongRoute, 'getStopsAlongRouteSearch').mockResolvedValueOnce([
      { coordinates: [2.3, 48.86], name: 'Duplicate of origin' } as any, // == origin
      { coordinates: [2.3, 48.87], name: 'Same lon, different lat' } as any,
    ]);

    // The internal routing call inside getRouteIntermediateStops + the final
    // routing call both need to succeed.
    const dummyRouteResponse = {
      routes: [
        {
          waypoints: [],
          points: { coordinates: [], polyline: 'abc' },
          travel_time: 60,
          travel_distance: 100,
          locale: 'en',
          distance: 100,
          time: 60,
        },
      ],
    };
    vi.spyOn(requests, 'fetchApiResponse')
      .mockImplementationOnce(async (): Promise<any> => dummyRouteResponse) // inside getRouteIntermediateStops
      .mockImplementationOnce(async (): Promise<any> => dummyRouteResponse); // final routing call

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 2.3, latitude: 48.86 } },
      destination: { coordinates: { longitude: 2.4, latitude: 48.9 } },
      intermediate_waypoints: [
        {
          type: 'along_route_poi', // unresolved by getStaticWaypoints
          waypoint: {
            location: {
              text: 'gas station',
              target: 'pois',
              reference_location: { location_text: 'Paris' },
              poi_categories: ['gas_stations'],
              locale: 'en',
              limit: 5,
            },
          },
          location_poi_preference: 'no matter',
          max_poi_deviation: 500,
        },
      ],
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
    };

    const result = await getRoutingDetails(parameters);

    expect(result).not.toHaveProperty('error');
    const routingResponse = result as RoutingResponse;
    expect(routingResponse.waypoints).toBeDefined();
    // routePoints before dedup: [origin(2.3,48.86), stopA(2.3,48.86), stopB(2.3,48.87), destination(2.4,48.9)] = 4
    // After dedup of stopA (== origin): [origin, stopB, destination] = 3.
    expect((routingResponse.waypoints as any[]).length).toBe(3);
    const middle = (routingResponse.waypoints as any[])[1];
    const [lon, lat] = Array.isArray(middle) ? middle : middle.coordinates;
    expect(lon).toBe(2.3);
    expect(lat).toBe(48.87);
  });

  it('should resolve intermediate waypoint by text and include it in route', async () => {
    const intermediateSearchResponse = {
      results: [
        {
          name: 'Eiffel Tower',
          coordinates: [2.2945, 48.8584],
          description: 'Monument',
        },
      ],
    };

    const finalRouteResponse = {
      routes: [
        {
          waypoints: [
            { name: 'Start', coordinates: [2.3522, 48.8566] },
            { name: 'Eiffel Tower', coordinates: [2.2945, 48.8584] },
            { name: 'End', coordinates: [2.337, 48.861] },
          ],
          geometry: 'lineString',
          travel_time: 900,
          travel_distance: 8000,
          points: {
            coordinates: [
              [2.3522, 48.8566],
              [2.2945, 48.8584],
              [2.337, 48.861],
            ],
          },
        },
      ],
    };

    // Supply coordinates on reference_location to skip the extra searchCityByName call,
    // so only 2 fetchApiResponse calls are made: (1) Eiffel Tower search, (2) routing.
    vi.spyOn(requests, 'fetchApiResponse')
      .mockImplementationOnce(async (): Promise<any> => intermediateSearchResponse) // search
      .mockImplementationOnce(async (): Promise<any> => finalRouteResponse); // routing

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
      destination: { coordinates: { longitude: 2.337, latitude: 48.861 } },
      intermediate_waypoints: [
        {
          type: 'address',
          waypoint: {
            location: {
              text: 'Eiffel Tower',
              target: 'addresses',
              // Pre-supply coordinates so no extra searchCityByName call is needed
              reference_location: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
              locale: 'en',
              limit: 5,
              // no poi_categories - takes the text-resolution path
            },
          },
          location_poi_preference: 'no matter',
          max_poi_deviation: 500,
        },
      ],
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
    };

    const result = await getRoutingDetails(parameters);

    expect(result).not.toHaveProperty('error');
    const routingResponse = result as RoutingResponse;
    // Intermediate waypoint resolved by text must appear in the waypoints array
    expect(routingResponse.waypoints).toBeDefined();
    expect((routingResponse.waypoints as any[]).length).toBe(3);
  });

  it('should resolve intermediate waypoint with coordinates directly (no reverse geocoding)', async () => {
    // Covers routing.ts: a coordinates-type intermediate waypoint is added to
    // the static waypoints list directly without any reverse-geocode API call.
    // Only a single fetchApiResponse call (final routing) is made.
    const finalRouteResponse = {
      routes: [
        {
          waypoints: [
            { name: 'Start', coordinates: [2.3522, 48.8566] },
            { name: 'Input waypoint coordinates', coordinates: [2.2945, 48.8584] },
            { name: 'End', coordinates: [2.337, 48.861] },
          ],
          geometry: 'lineString',
          travel_time: 900,
          travel_distance: 8000,
          distance: 8000,
          time: 900,
          instructions: [],
          points: {
            coordinates: [
              [2.3522, 48.8566],
              [2.2945, 48.8584],
              [2.337, 48.861],
            ],
          },
        },
      ],
    };

    vi.spyOn(requests, 'fetchApiResponse').mockImplementationOnce(async (): Promise<any> => finalRouteResponse); // final routing call — no reverse-geocode call

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
      destination: { coordinates: { longitude: 2.337, latitude: 48.861 } },
      intermediate_waypoints: [
        {
          type: 'coordinates',
          waypoint: {
            coordinates: { longitude: 2.2945, latitude: 48.8584 },
          },
          location_poi_preference: 'no matter',
          max_poi_deviation: 500,
        },
      ],
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
    };

    const result = await getRoutingDetails(parameters);

    expect(result).not.toHaveProperty('error');
    const routingResponse = result as RoutingResponse;
    expect(routingResponse.waypoints).toBeDefined();
    expect((routingResponse.waypoints as any[]).length).toBe(3);

    // The intermediate waypoint uses the input coordinates and the default name
    const intermediateWaypoint = (routingResponse.waypoints as WaypointResponse[])[1];
    expect(intermediateWaypoint.name).toBe('Input waypoint coordinates');
    expect(intermediateWaypoint.coordinates).toEqual([2.2945, 48.8584]);
  });

  it('should use input coordinates directly for a coordinates-type intermediate waypoint', async () => {
    // Covers routing.ts: a coordinates-type intermediate waypoint is added to
    // the static waypoints list directly (name = 'Input waypoint coordinates')
    // without any reverse-geocode API call.
    const finalRouteResponse = {
      routes: [
        {
          waypoints: [
            { name: 'Start', coordinates: [0, 0] },
            { name: 'Input waypoint coordinates', coordinates: [0.5, 0.5] },
            { name: 'End', coordinates: [1, 1] },
          ],
          geometry: 'lineString',
          travel_time: 600,
          travel_distance: 10000,
          distance: 10000,
          time: 600,
          instructions: [],
          points: {
            coordinates: [
              [0, 0],
              [0.5, 0.5],
              [1, 1],
            ],
          },
        },
      ],
    };

    vi.spyOn(requests, 'fetchApiResponse').mockImplementationOnce(async (): Promise<any> => finalRouteResponse); // final routing call

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 0, latitude: 0 } },
      destination: { coordinates: { longitude: 1, latitude: 1 } },
      intermediate_waypoints: [
        {
          type: 'coordinates',
          waypoint: {
            // Raw coordinates over an unaddressed area to trigger the fallback
            coordinates: { longitude: 0.5, latitude: 0.5 },
          },
          location_poi_preference: 'no matter',
          max_poi_deviation: 1000,
        },
      ],
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
    };

    const result = await getRoutingDetails(parameters);
    expect(result).not.toHaveProperty('error');
    const routingResponse = result as RoutingResponse;
    expect(routingResponse.waypoints).toBeDefined();
    expect((routingResponse.waypoints as any[]).length).toBe(3);

    // The intermediate waypoint should use the fallback name and the original
    // input coordinates [longitude, latitude].
    const intermediateWaypoint = (routingResponse.waypoints as WaypointResponse[])[1];
    expect(intermediateWaypoint.name).toBe('Input waypoint coordinates');
    expect(intermediateWaypoint.coordinates).toEqual([0.5, 0.5]);
  });

  it('should skip origin resolution when origin.location has no usable text', async () => {
    // Origin has neither coordinates nor a non-empty location.text, so the
    // `if (fromLocationParams?.text)` guard takes its FALSE branch and no origin
    // waypoint is pushed. The waypoint-count mismatch then routes through
    // getRouteIntermediateStops, which we keep trivial via the spies below.
    vi.spyOn(searchAlongRoute, 'getStopsAlongRouteSearch').mockResolvedValue([]);

    const routeResponse = {
      routes: [
        {
          distance: 1000,
          time: 120,
          points: { polyline: 'p', coordinates: [[1, 1]] },
          instructions: [],
        },
      ],
    };
    vi.spyOn(requests, 'fetchApiResponse')
      .mockImplementationOnce(async (): Promise<any> => routeResponse) // routing inside getRouteIntermediateStops
      .mockImplementationOnce(async (): Promise<any> => routeResponse); // final routing

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: {
        location: {
          text: '', // falsy -> origin resolution is skipped
          target: 'addresses',
          reference_location: { location_text: 'Italy' },
          locale: 'en',
          limit: 5,
        },
      },
      destination: { coordinates: { longitude: 1, latitude: 1 } },
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    // getFirstSearchResult must NOT be called for the origin because text is empty.
    const searchSpy = vi.spyOn(search, 'getFirstSearchResult');

    const result = await getRoutingDetails(parameters);

    expect(result).not.toHaveProperty('error');
    expect(searchSpy).not.toHaveBeenCalled();
  });

  it('should skip destination resolution when destination.location has no usable text', async () => {
    // Mirror of the origin case for the destination branch: destination has no
    // coordinates and an empty location.text, so the `if (toLocationParams?.text)`
    // guard takes its FALSE branch and no destination waypoint is pushed.
    vi.spyOn(searchAlongRoute, 'getStopsAlongRouteSearch').mockResolvedValue([]);

    const routeResponse = {
      routes: [
        {
          distance: 1000,
          time: 120,
          points: { polyline: 'p', coordinates: [[0, 0]] },
          instructions: [],
        },
      ],
    };
    vi.spyOn(requests, 'fetchApiResponse')
      .mockImplementationOnce(async (): Promise<any> => routeResponse) // routing inside getRouteIntermediateStops
      .mockImplementationOnce(async (): Promise<any> => routeResponse); // final routing

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 0, latitude: 0 } },
      destination: {
        location: {
          text: '', // falsy -> destination resolution is skipped
          target: 'addresses',
          reference_location: { location_text: 'Italy' },
          locale: 'en',
          limit: 5,
        },
      },
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
      intermediate_waypoints: [],
    };

    const searchSpy = vi.spyOn(search, 'getFirstSearchResult');

    const result = await getRoutingDetails(parameters);

    expect(result).not.toHaveProperty('error');
    expect(searchSpy).not.toHaveBeenCalled();
  });

  it('should skip an intermediate address waypoint when its search fails', async () => {
    // An intermediate "address" waypoint is resolved through getFirstSearchResult.
    // When that search returns an ErrorResponse, the `if (!isErrorResponse(...))`
    // guard takes its FALSE branch and the waypoint is silently dropped, leaving
    // only origin + destination.
    vi.spyOn(search, 'getFirstSearchResult').mockResolvedValue({
      error: 'No results found for this location.',
      status_code: 404,
    } as any);
    vi.spyOn(searchAlongRoute, 'getStopsAlongRouteSearch').mockResolvedValue([]);

    const routeResponse = {
      routes: [
        {
          distance: 5000,
          time: 600,
          points: {
            polyline: 'p',
            coordinates: [
              [0, 0],
              [1, 1],
            ],
          },
          instructions: [],
        },
      ],
    };
    vi.spyOn(requests, 'fetchApiResponse')
      .mockImplementationOnce(async (): Promise<any> => routeResponse) // routing inside getRouteIntermediateStops
      .mockImplementationOnce(async (): Promise<any> => routeResponse); // final routing

    const parameters: RoutingParameters = {
      transport: 'car',
      type: 'fastest',
      origin: { coordinates: { longitude: 0, latitude: 0 } },
      destination: { coordinates: { longitude: 1, latitude: 1 } },
      intermediate_waypoints: [
        {
          type: 'address',
          waypoint: {
            location: {
              text: 'Unresolvable Place',
              target: 'addresses',
              reference_location: { coordinates: { longitude: 0.5, latitude: 0.5 } },
              locale: 'en',
              limit: 5,
            },
          },
          location_poi_preference: 'no matter',
          max_poi_deviation: 500,
        },
      ],
      details: 'full',
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
    };

    const result = await getRoutingDetails(parameters);

    expect(result).not.toHaveProperty('error');
    const routingResponse = result as RoutingResponse;
    // The failed intermediate is skipped: only origin + destination remain.
    expect((routingResponse.waypoints as any[]).length).toBe(2);
    expect(search.getFirstSearchResult).toHaveBeenCalledTimes(1);
  });
});

describe('Routing request and response fields', () => {
  const base: RoutingParameters = {
    transport: 'car',
    type: 'fastest',
    origin: { coordinates: { longitude: 6.5698, latitude: 53.226 } },
    destination: { coordinates: { longitude: 3.8964, latitude: 51.5001 } },
    number_of_routes: 1,
    details: 'full',
    locale: 'en',
    avoid: [],
    fitness_factor: 0.5,
    emergency: false,
    intermediate_waypoints: [],
  };
  const route = (distance: number, extra: Record<string, unknown> = {}) => ({
    distance,
    time: 3600,
    bbox: [3.8, 51.5, 6.6, 53.3],
    points: { type: 'LineString', coordinates: [[6.5698, 53.226, 0]] },
    instructions: [{ id: 1, turn: 'Head north', distance: 0, time: 0, point: 0, beginSoC: 0.5, endSoC: 0.49 }],
    ...extra,
  });

  async function call(parameters: RoutingParameters, routes: unknown[] = [route(1000)]) {
    let payload: any = null;
    vi.spyOn(requests, 'fetchApiResponse').mockImplementation(async (_url, body: any) => {
      payload = body;
      return { routes } as any;
    });
    const result = await getRoutingDetails(parameters);
    return { payload, result: result as RoutingResponse };
  }

  it('sends every EV field the user set, battery capacity included', async () => {
    const ev = {
      batt_capacity: 78000,
      consumption: 156,
      battery_health: 0.9,
      charge: 600,
      dc_max_power: 170000,
      ac_max_power: 11000,
      charging_curve: [
        [0.1, 170000],
        [0.8, 60000],
      ] as [number, number][],
      departure_soc: 0.5,
      destination_soc: 0.2,
      outside_temperature: 10,
      outside_temperature_fallback: 15,
      heat_pump: true,
      aux_power: 300,
      preheated_at_departure: true,
      min_charger_power: 50000,
      charge_stops_bias: 'fewer' as const,
      excluded_chargers: ['dotnl:NL*FAS*50758'],
      use_live_charger_status: true,
      use_opening_hours: false,
      charging_stops: true,
      charger_ports: ['ccs2' as const, 'type3c' as const, 'domestic_ef' as const],
    };

    const { payload } = await call({ ...base, vehicle: { fuel: 'electric', plate: 'B-12-ABC', ev } });

    expect(payload.vehicle).toEqual({ fuel: 'electric', plate: 'B-12-ABC', ...ev });
  });

  it('sends the requested sections and immutable roadblock avoidance', async () => {
    const { payload } = await call({
      ...base,
      avoid: ['immutable_roadblocks'],
      sections: ['restrictions', 'country'],
    });

    expect(payload.avoid).toEqual(['immutable_roadblocks']);
    expect(payload.sections).toEqual(['restrictions', 'country']);
  });

  it.each([
    ['public', 10, 9],
    ['public', 4, 3],
    ['car', 3, 2],
    ['bike', 1, 0],
  ] as const)(
    'asks %s routing for at most the alternatives the API computes (%i routes)',
    async (transport, n, alternatives) => {
      const { payload } = await call({ ...base, transport, number_of_routes: n });

      expect(payload.alternatives).toBe(alternatives);
    }
  );

  it('returns the alternatives after the main route', async () => {
    const { result } = await call({ ...base, number_of_routes: 3 }, [route(1000), route(1200), route(1500)]);

    expect(result.distance).toBe(1);
    expect(result.alternatives?.map((alternative) => alternative.distance)).toEqual([1.2, 1.5]);
    expect(result.alternatives?.[0]).not.toHaveProperty('waypoints');
    // Alternatives are brief: the main route keeps its instructions, they have none.
    expect(result.instructions).toHaveLength(1);
    expect(result.alternatives?.[0]).not.toHaveProperty('instructions');
  });

  it('leaves the transit stops out of the alternatives and keeps the legs', async () => {
    const pt = { fare: '3.80 EUR', legs: [{ type: 'railway', line: 'S3', stops: [{ name: 'Central Station' }] }] };

    const { result } = await call({ ...base, transport: 'public', number_of_routes: 2 }, [
      route(5400, { pt }),
      route(5600, { pt }),
      route(5700, { pt: { fare: '3.80 EUR' } }),
    ]);

    expect(result.pt).toEqual(pt);
    expect(result.alternatives?.[0].pt).toEqual({ fare: '3.80 EUR', legs: [{ type: 'railway', line: 'S3' }] });
    expect(result.alternatives?.[1].pt).toEqual({ fare: '3.80 EUR' });
  });

  it.each(['path', 'timedistance'] as const)(
    'returns the totals without instructions for details "%s"',
    async (details) => {
      const { result } = await call({ ...base, details }, [route(1000, { consumedEnergy: 150 })]);

      expect(result).not.toHaveProperty('instructions');
      expect(result).toMatchObject({ distance: 1, consumedEnergy: 150 });
    }
  );

  it('leaves alternatives out when the API returns one route', async () => {
    const { result } = await call(base);

    expect(result).not.toHaveProperty('alternatives');
  });

  it('keeps the EV energy, charging stops, public transport data and sections', async () => {
    const segments = [
      {
        distance: 164315,
        time: 7392,
        beginSoC: 0.5,
        endSoC: 0.11,
        chargeTime: 1147,
        chargingStop: { chargerId: 'dotnl:NL*FAS*50758', name: "Fastned 't Veentje", connector: 'ccs2' },
      },
      { distance: 168414, time: 6656, beginSoC: 0.6, endSoC: 0.23 },
    ];
    const pt = { fare: '5.00 RON', legs: [{ segment_index: 1, type: 'bus', line: '4' }] };
    const sections = { country: [{ iso: 'NLD', start_point: 0, end_point: 10 }] };

    const { result } = await call(base, [
      route(332729, { consumedEnergy: 52752, averageConsumption: 158.5, segments, pt, sections }),
    ]);

    expect(result).toMatchObject({ consumedEnergy: 52752, averageConsumption: 158.5, segments, pt, sections });
    expect(result.instructions?.[0]).toEqual({ id: 1, turn: 'Head north', beginSoC: 0.5, endSoC: 0.49 });
  });

  describe('route_format', () => {
    const line = [
      [6.569812, 53.226004, 12],
      [6.5701, 53.2251, 13],
      [3.8964, 51.5001, 2],
    ];
    const withLine = (distance: number) => route(distance, { points: { type: 'LineString', coordinates: line } });
    const rounded = [
      [6.56981, 53.226],
      [6.5701, 53.2251],
      [3.8964, 51.5001],
    ];

    it('returns the instructions and no geometry by default, and for "instructions"', async () => {
      for (const parameters of [base, { ...base, route_format: 'instructions' as const }]) {
        const { result } = await call(parameters, [withLine(1000)]);

        expect(result.instructions).toHaveLength(1);
        expect(result).not.toHaveProperty('points');
        expect(result).not.toHaveProperty('polyline');
      }
    });

    it('returns the line of every route as [longitude, latitude] points instead of the instructions', async () => {
      const { result, payload } = await call({ ...base, route_format: 'points', number_of_routes: 2 }, [
        withLine(1000),
        withLine(1200),
      ]);

      expect(payload.geometry).toBe('lineString');
      expect(result.points).toEqual(rounded);
      expect(result.alternatives?.[0].points).toEqual(rounded);
      expect(result).not.toHaveProperty('instructions');
      expect(result).not.toHaveProperty('polyline');
      expect(result).toMatchObject({ distance: 1, time: 1 });
    });

    it('returns the line of every route as an encoded polyline, latitude first', async () => {
      const { result } = await call({ ...base, route_format: 'polyline', number_of_routes: 2 }, [
        withLine(1000),
        withLine(1200),
      ]);

      expect(typeof result.polyline).toBe('string');
      expect(decodePolyline(result.polyline as string)).toEqual(rounded.map(([lon, lat]) => [lat, lon]));
      expect(result.alternatives?.[0].polyline).toBe(result.polyline);
      expect(result).not.toHaveProperty('instructions');
      expect(result).not.toHaveProperty('points');
    });

    it('returns an empty line for a route without geometry', async () => {
      const bare = { distance: 1000, time: 3600 };

      expect((await call({ ...base, route_format: 'points' }, [bare])).result.points).toEqual([]);
      expect((await call({ ...base, route_format: 'polyline' }, [bare])).result.polyline).toBe('');
    });

    it('adds the line to the details of a rendered route map', async () => {
      vi.spyOn(requests, 'fetchApiResponse').mockResolvedValue({ routes: [withLine(1000)] } as any);
      const render = await import('../../src/services/static-map-render.js');
      vi.spyOn(render, 'getRenderedPath').mockResolvedValue(new Uint8Array([1]));

      const frame = (await getRoutingFrame({ ...base, route_format: 'points' }, 'png')) as any;

      expect(frame.info.points).toEqual(rounded);
      expect(frame.info).not.toHaveProperty('instructions');
    });
  });
});

describe('route notes', () => {
  const answer = (segments?: object[], waypoints?: object[]): object => ({
    routes: [
      {
        waypoints: waypoints ?? [
          { name: 'Berlin', coordinates: [13.405, 52.52] },
          { name: 'Prague', coordinates: [14.4378, 50.0755] },
        ],
        geometry: 'lineString',
        time: 18000,
        distance: 352000,
        locale: 'en',
        ...(segments && { segments }),
      },
    ],
  });
  const request = (overrides: Partial<RoutingParameters>): RoutingParameters => ({
    transport: 'car',
    type: 'fastest',
    origin: { coordinates: { longitude: 13.405, latitude: 52.52 } },
    destination: { coordinates: { longitude: 14.4378, latitude: 50.0755 } },
    details: 'timedistance',
    locale: 'en',
    avoid: [],
    number_of_routes: 1,
    fitness_factor: 0.5,
    emergency: false,
    intermediate_waypoints: [],
    ...overrides,
  });
  const notesOf = async (parameters: RoutingParameters): Promise<string[] | undefined> =>
    ((await getRoutingDetails(parameters)) as RoutingResponse).notes;
  const charging = [{ distance: 49602, time: 21172, chargingStop: { name: 'EnBW', chargePower: 11000 } }];
  const ev = { batt_capacity: 80000, range: 250000, charger_ports: ['ccs2'] };

  it('has no notes for a plain route', async () => {
    mockApiResponse = answer();
    expect(await notesOf(request({}))).toBeUndefined();
  });

  it('says that a scenic bike route was calculated as fastest', async () => {
    mockApiResponse = answer();
    expect(await notesOf(request({ transport: 'bike', type: 'scenic' }))).toEqual([
      'type "scenic" is not available for transport "bike": the route was calculated as "fastest"',
    ]);
  });

  it('warns that charging is planned at AC power when dc_max_power is missing', async () => {
    mockApiResponse = answer(charging);
    const notes = await notesOf(request({ vehicle: { fuel: 'electric', ev } as any }));
    expect(notes).toEqual([expect.stringContaining('vehicle.ev.dc_max_power was not given')]);

    // With the DC power given, or without a charging stop, there is nothing to warn about.
    expect(
      await notesOf(request({ vehicle: { fuel: 'electric', ev: { ...ev, dc_max_power: 150000 } } as any }))
    ).toBeUndefined();
    mockApiResponse = answer([{ distance: 352000, time: 18000 }]);
    expect(await notesOf(request({ vehicle: { fuel: 'electric', ev } as any }))).toBeUndefined();
  });

  it('warns about an origin or destination resolved far from its reference location', async () => {
    mockApiResponse = answer();
    const farAway = {
      name: "St Paul's",
      coordinates: [-0.12, 51.51],
      address: { city: 'Perth', country: 'Australia' },
      distance: 14470000,
    } as WaypointResponse;
    const spy = vi.spyOn(search, 'getFirstSearchResult').mockResolvedValue(farAway);
    const place = { location: { text: "St Paul's", target: 'pois', reference_location: { location_text: 'London' } } };

    const notes = await notesOf(request({ origin: place as any, destination: place as any }));

    expect(notes).toEqual([
      expect.stringContaining('the origin was resolved to "St Paul\'s" (Perth, Australia), 14470 km'),
      expect.stringContaining('the destination was resolved to "St Paul\'s"'),
    ]);
    spy.mockRestore();
  });
});
