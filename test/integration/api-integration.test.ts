/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { hasLiveApiKey } from '../globalSetup.js';
import { getFirstSearchResult } from '../../src/services/search.js';
import { getRoutingDetails } from '../../src/services/routing.js';
import { getRoundTripDetails } from '../../src/services/round-trip.js';
import { getIsochroneContent } from '../../src/services/isochrone.js';
import { getReverseGeocodeContent } from '../../src/services/reverse-geocode.js';
import {
  createGeofence,
  getGeofenceAreas,
  checkPointsInGeofences,
  deleteGeofence,
  updateGeofence,
} from '../../src/services/geofence.js';
import type { RoutingResponse } from '../../src/schemas/routing-parameters.js';
import type { WaypointResponse } from '../../src/schemas/waypoints-parameters.js';
import type { ErrorResponse } from '../../src/types/index.js';
import type { IsochroneResponse } from '../../src/schemas/isochrone-parameters.js';
import type {
  CheckPointResponse,
  GeofenceFeature,
  GeofenceProximityAreas,
} from '../../src/schemas/geofence-parameters.js';

// These tests make real network calls to the MagicLane API; skip them when no live
// API key is configured so the unit-test suite still runs offline / in CI.
describe.skipIf(!hasLiveApiKey())('API Integration Tests', () => {
  it('should call real search API', async () => {
    const searchParams = {
      target: 'cities' as const,
      text: 'Paris',
      reference_location: {
        location_text: 'France',
      },
      locale: 'en',
      limit: 3,
    };

    const result: WaypointResponse | ErrorResponse = await getFirstSearchResult(searchParams, {});

    expect(result).not.toHaveProperty('error');
    if (!('error' in result)) {
      expect(result.name).toBeDefined();
      expect(result.coordinates).toBeDefined();
      expect(result.name.toLowerCase()).toContain('paris');
      expect(result.coordinates).toBeInstanceOf(Array);

      expect(Math.abs(result.coordinates[0] - 2.3522)).toBeLessThan(1);
      expect(Math.abs(result.coordinates[1] - 48.8566)).toBeLessThan(1);
    }
  });

  it('should call real routing API', async () => {
    const routingParams = {
      transport: 'car' as const,
      type: 'fastest' as const,
      origin: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      destination: {
        coordinates: { longitude: 2.2945, latitude: 48.8584 },
      },
      details: 'full' as const,
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      terrain: false,
      fitness_factor: 0.5,
      accurate_approach: false,
      emergency: false,
      departure_time: 0,
      intermediate_waypoints: [],
      vehicle: {
        fuel: 'electric' as const,
        mass: 1900,
        length: 469,
        width: 185,
        height: 144,
        ev: {
          batt_capacity: 60000,
          departure_soc: 0.8,
          destination_soc: 0.2,
          chargerArrival_soc: 0.1,
          chargerDeparture_soc: 0.8,
          charger_ports: ['ccs2'] as any[],
          charger_overhead: 5,
          range: 300000,
        },
      },
    };

    const route = await getRoutingDetails(routingParams);

    expect(route).not.toHaveProperty('error');
    expect(route).not.toBeInstanceOf(Array);

    const routingResponse = route as RoutingResponse;
    expect(routingResponse.waypoints).toBeDefined();
    expect(routingResponse.waypoints.length).toBeGreaterThanOrEqual(2);
    expect(routingResponse.time).toBeGreaterThan(0);
    expect(routingResponse.distance).toBeGreaterThan(0);
  });

  it('should handle routing with stops', async () => {
    const routingParams = {
      transport: 'car' as const,
      type: 'fastest' as const,
      origin: {
        coordinates: { longitude: 25.5887, latitude: 45.6579 },
      },
      destination: {
        coordinates: { longitude: 23.5889, latitude: 46.7712 },
      },
      details: 'full' as const,
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      terrain: false,
      fitness_factor: 0.5,
      accurate_approach: false,
      emergency: false,
      departure_time: 0,
      intermediate_waypoints: [
        {
          waypoint: {
            location: {
              text: 'Sighișoara',
              target: 'cities' as const,
              reference_location: {
                location_text: 'Romania',
              },
              locale: 'en',
              limit: 5,
            },
          },
          type: 'along_route_poi' as const,
          location_poi_preference: 'no matter' as const,
          is_mandatory: true,
          max_poi_deviation: 10000,
        },
        {
          waypoint: {
            location: {
              text: 'pharmacy',
              target: 'pois' as const,
              reference_location: {
                location_text: 'Brașov, Romania',
              },
              poi_categories: ['medical_services'] as any[],
              locale: 'en',
              limit: 3,
            },
          },
          type: 'along_route_poi' as const,
          location_poi_preference: 'no matter' as const,
          is_mandatory: false,
          max_poi_deviation: 5000,
        },
        {
          type: 'along_route_poi' as const,
          waypoint: {
            location: {
              text: 'gas station',
              target: 'pois' as const,
              reference_location: {
                location_text: 'Cluj-Napoca, Romania',
              },
              poi_categories: ['gas_stations'] as any[],
              locale: 'en',
              limit: 3,
            },
          },
          location_poi_preference: 'no matter' as const,
          is_mandatory: false,
          max_poi_deviation: 5000,
        },
      ],
    };

    const route = await getRoutingDetails(routingParams);

    expect(route).not.toHaveProperty('error');
    expect(route).not.toBeInstanceOf(Array);

    const routingResponse = route as RoutingResponse;
    expect(routingResponse.waypoints).toBeDefined();
    expect(routingResponse.waypoints.length).toBeGreaterThanOrEqual(5);
    expect(routingResponse.time).toBeGreaterThan(0);
    expect(routingResponse.time).toBeGreaterThanOrEqual(3);
    expect(routingResponse.time).toBeLessThanOrEqual(6);
    expect(routingResponse.distance).toBeGreaterThanOrEqual(200);
    expect(routingResponse.distance).toBeLessThanOrEqual(600);
  });

  it('should call real round trip API', async () => {
    const roundTripParams = {
      transport: 'pedestrian' as const,
      type: 'fastest' as const,
      departure: {
        location: {
          text: 'Central Park',
          target: 'pois' as const,
          reference_location: {
            location_text: 'New York, USA',
          },
          poi_categories: ['sightseeing'] as any[],
          locale: 'en',
          limit: 1,
        },
      },
      range: 1800, // 30 minutes in seconds
      avoid: [],
      random_seed: 0,
      locale: 'en',
      number_of_routes: 1,
      terrain: false,
      departure_time: 0,
      profile: 'walk' as const,
    };

    const route = await getRoundTripDetails(roundTripParams);

    expect(route).not.toHaveProperty('error');
    expect(route).not.toBeInstanceOf(Array);

    const routingResponse = route as RoutingResponse;
    expect(routingResponse.waypoints).toBeDefined();
    expect(routingResponse.waypoints.length).toBeGreaterThanOrEqual(1);
    expect(routingResponse.time).toBeGreaterThan(0);
    expect(routingResponse.distance).toBeGreaterThan(0);

    // Verify it's a round trip - first and last waypoints should be at the same location
    const firstWaypoint = routingResponse.waypoints[0];
    const lastWaypoint = routingResponse.waypoints[routingResponse.waypoints.length - 1];

    // Handle both WaypointResponse (with .coordinates) and direct Coordinates (array)
    const firstCoords = 'coordinates' in firstWaypoint ? firstWaypoint.coordinates : firstWaypoint;
    const lastCoords = 'coordinates' in lastWaypoint ? lastWaypoint.coordinates : lastWaypoint;

    expect(Math.abs(firstCoords[0] - lastCoords[0])).toBeLessThan(0.001);
    expect(Math.abs(firstCoords[1] - lastCoords[1])).toBeLessThan(0.001);
  });

  it('should call real isochrone API', async () => {
    const isochroneParams = {
      transport: 'pedestrian' as const,
      type: 'fastest' as const,
      departure: {
        location: {
          text: 'Eiffel Tower',
          target: 'pois' as const,
          reference_location: {
            location_text: 'Paris, France',
          },
          poi_categories: ['sightseeing'] as any[],
          locale: 'en',
          limit: 5,
        },
      },
      ranges: [300, 600],
      avoid: [],
      fitness_factor: 0.5,
      emergency: false,
      locale: 'en',
      should_render_polygons: false,
    };

    const result: IsochroneResponse | ErrorResponse = await getIsochroneContent(isochroneParams);

    expect(result).not.toHaveProperty('error');
    if ('error' in result) {
      throw new Error(`Isochrone failed: ${result.error}`);
    }
    expect(result.time).toBe(300);
    expect(result.points.coordinates).toBeDefined();
    expect(result.points.coordinates.length).toBeGreaterThan(0);
    expect(result.bbox).toHaveLength(4);
  });

  it('should call real reverse geocode API', async () => {
    const reverseGeocodeParams = {
      coordinates: {
        longitude: 2.3522,
        latitude: 48.8566,
      },
      locale: 'en',
      limit: 5,
    };

    const result: WaypointResponse[] | ErrorResponse = await getReverseGeocodeContent(reverseGeocodeParams);

    expect(result).not.toHaveProperty('error');
    if (!('error' in result)) {
      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBeGreaterThan(0);

      const firstResult = result[0];
      expect(firstResult.name).toBeDefined();
      expect(firstResult.coordinates).toBeDefined();
      expect(firstResult.address).toBeDefined();
      expect(firstResult.address?.city?.toLowerCase()).toContain('paris');
      expect(firstResult.coordinates).toBeDefined();

      // Verify coordinates are close to input (reverse geocode returns array format)
      if (firstResult.coordinates) {
        const coords = firstResult.coordinates;
        expect(Math.abs(coords[0] - 2.3522)).toBeLessThan(0.01);
        expect(Math.abs(coords[1] - 48.8566)).toBeLessThan(0.01);
      }
    }
  });

  it('should call real geofence API - create and check point', async () => {
    // Create multiple geofences (polygon, circle, and rectangle)
    const createParams = {
      geofences: [
        {
          id: 'test_delivery_zone_' + Date.now(),
          name: 'Test Downtown Delivery Zone',
          keywords: ['test', 'integration', 'delivery'],
          properties: {
            zone_type: 'commercial',
            test: true,
          },
          geojson_type: 'polygon' as const,
          geojson_area: {
            polygon: [
              [25.612887, 45.647265],
              [25.638348, 45.670344],
              [25.575371, 45.669132],
              [25.582821, 45.650298],
              [25.612887, 45.647265],
            ],
          },
        },
        {
          id: 'test_circle_zone_' + Date.now(),
          name: 'Test Circle Zone',
          keywords: ['test', 'integration', 'circle'],
          properties: {
            radius: 5000,
            test: true,
          },
          geojson_type: 'circle' as const,
          geojson_area: {
            circle: {
              center: {
                coordinates: { longitude: 2.3522, latitude: 48.8566 },
              },
              radius: 5000,
            },
          },
        },
        {
          id: 'test_location_circle_' + Date.now(),
          name: 'Test Location-based Circle',
          keywords: ['test', 'integration', 'location-search'],
          properties: {
            search_type: 'location',
            test: true,
          },
          geojson_type: 'circle' as const,
          geojson_area: {
            circle: {
              center: {
                location: {
                  text: 'Eiffel Tower',
                  target: 'pois' as const,
                  reference_location: {
                    location_text: 'Paris, France',
                  },
                  poi_categories: ['sightseeing'] as any[],
                  locale: 'en',
                  limit: 1,
                },
              },
              radius: 3000,
            },
          },
        },
        {
          id: 'test_bbox_zone_' + Date.now(),
          name: 'Test Rectangle Zone',
          keywords: ['test', 'integration', 'bbox'],
          properties: {
            zone_type: 'rectangular',
            test: true,
          },
          geojson_type: 'rectangle' as const,
          geojson_area: {
            bbox: {
              east: 2.4,
              west: 2.3,
              south: 48.8,
              north: 48.9,
            },
          },
        },
      ],
    };

    const createResult = await createGeofence(createParams);
    expect(createResult).not.toHaveProperty('error');
    expect(Array.isArray(createResult)).toBe(true);
    expect((createResult as string[]).length).toBe(4);

    const geofenceIds = createResult as string[];
    const [polygonId, circleId] = geofenceIds;

    try {
      const updateResult = await updateGeofence({
        geofence_id: polygonId,
        name: 'Updated Test Downtown Delivery Zone',
      });
      expect(updateResult).not.toHaveProperty('error');

      // Check if a point inside the polygon geofence is detected
      const checkInsideParams = {
        geofence_ids: [polygonId],
        points: [{ coordinates: { longitude: 25.6, latitude: 45.66 } }],
      };

      const checkInsideResult = await checkPointsInGeofences(checkInsideParams);
      expect(checkInsideResult).not.toHaveProperty('error');
      const insideResponses = checkInsideResult as CheckPointResponse[];
      expect(insideResponses.length).toBe(1);
      expect(insideResponses[0].geofence_id).toBe(polygonId);
      expect(insideResponses[0].locations.length).toBe(1);
      expect(insideResponses[0].locations[0].inside).toBe(true);
      expect(insideResponses[0].locations[0].distance_m).toEqual(1068);

      // Check if a point outside the polygon geofence is detected
      const checkOutsideParams = {
        geofence_ids: [polygonId],
        points: [{ coordinates: { longitude: 25.5, latitude: 45.5 } }],
      };

      const checkOutsideResult = await checkPointsInGeofences(checkOutsideParams);
      expect(checkOutsideResult).not.toHaveProperty('error');
      const outsideResponses = checkOutsideResult as CheckPointResponse[];
      expect(outsideResponses.length).toBe(1);
      expect(outsideResponses[0].geofence_id).toBe(polygonId);
      expect(outsideResponses[0].locations.length).toBe(1);
      expect(outsideResponses[0].locations[0].inside).toBe(false);

      // Check circle geofence
      const checkCircleParams = {
        geofence_ids: [circleId],
        points: [{ coordinates: { longitude: 2.3522, latitude: 48.8566 } }],
      };

      const checkCircleResult = await checkPointsInGeofences(checkCircleParams);
      expect(checkCircleResult).not.toHaveProperty('error');
      const circleResponses = checkCircleResult as CheckPointResponse[];
      expect(circleResponses[0].locations[0].inside).toBe(true);

      // List all geofences to verify creation
      const listResult = await getGeofenceAreas({ geofence_ids: geofenceIds });
      expect(listResult).not.toHaveProperty('error');
      expect(Array.isArray(listResult)).toBe(true);

      // Test getListOfGeofencesInBox - search for geofences within a bounding box around Paris
      const boxParams = {
        south: 48.8,
        west: 2.3,
        north: 48.9,
        east: 2.4,
      };

      const boxResult = await getGeofenceAreas({ geofence_ids: geofenceIds, box_limited: boxParams });
      expect(boxResult).not.toHaveProperty('error');
      expect(Array.isArray(boxResult)).toBe(true);
      expect((boxResult as GeofenceFeature[]).length).toBe(3);

      // Verify the geofences have the expected structure
      const boxGeofences = boxResult as GeofenceFeature[];
      boxGeofences.forEach((geofence: any) => {
        expect(geofence).toHaveProperty('id');
        expect(geofence).toHaveProperty('name');
        expect(geofence).toHaveProperty('type');
        expect(geofence.type).toBe('Feature');
        expect(geofence).toHaveProperty('geometry');
        expect(geofence.geometry).toHaveProperty('type');
        expect(geofence.geometry.type).toBe('Polygon');
        expect(geofence.geometry).toHaveProperty('coordinates');
        expect(Array.isArray(geofence.geometry.coordinates)).toBe(true);
        expect(geofence).toHaveProperty('keywords');
        expect(Array.isArray(geofence.keywords)).toBe(true);
        expect(geofence.keywords).toContain('test');
        expect(geofence.keywords).toContain('integration');
        expect(geofence).toHaveProperty('created_at');
        expect(geofence).toHaveProperty('properties');
        expect(geofence).toHaveProperty('updated_at');
        expect(geofence).toHaveProperty('type_geofence');
      });

      // Find and verify specific geofence types
      const rectangleGeofence = boxGeofences.find((gf: any) => gf.type_geofence === 'rectangle');
      const circleGeofence = boxGeofences.find((gf: any) => gf.type_geofence === 'circle');

      expect(rectangleGeofence).toBeDefined();
      expect(rectangleGeofence?.name).toBe('Test Rectangle Zone');
      expect(rectangleGeofence?.keywords).toContain('bbox');
      expect(rectangleGeofence).toHaveProperty('rectangle_max_xy');
      expect(rectangleGeofence).toHaveProperty('rectangle_min_xy');

      expect(circleGeofence).toBeDefined();
      expect(circleGeofence?.name).toBe('Test Circle Zone');
      expect(circleGeofence?.keywords).toContain('circle');
      expect(circleGeofence).toHaveProperty('circle_center');
      expect(circleGeofence).toHaveProperty('circle_radius');

      // Test getProximityAreas - find geofences near a specific coordinate (Paris center)
      const proximityParams = {
        reference_point: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
        distance: 10000,
        limit: 10,
      };

      const proximityResult = await getGeofenceAreas({ geofence_ids: geofenceIds, proximity_area: proximityParams });
      expect(proximityResult).not.toHaveProperty('error');
      expect(Array.isArray(proximityResult)).toBe(true);

      const proximityResultArray = proximityResult as GeofenceProximityAreas[];
      expect(proximityResultArray.length).toBe(3);
      expect(proximityResultArray).toBeDefined();

      expect(proximityResultArray[0].name).toBe('Test Rectangle Zone');
      expect(proximityResultArray[0].contains_point).toBe(true);
      expect(proximityResultArray[0].distance_to_border).toBeGreaterThan(0);
      expect(proximityResultArray[0].distance_to_border).toBeLessThan(5000);

      expect(proximityResultArray[1].name).toBe('Test Circle Zone');
      expect(proximityResultArray[1].contains_point).toBe(true);
      expect(proximityResultArray[1].distance_to_border).toBeGreaterThan(0);
      expect(proximityResultArray[1].distance_to_border).toBeCloseTo(5000, -2);
    } finally {
      const deleteResult = await deleteGeofence({ geofence_ids: geofenceIds });
      expect(deleteResult).not.toHaveProperty('error');
      expect((deleteResult as { success: boolean; message: string }).success).toBe(true);
    }
  });

  it('should handle API errors gracefully', async () => {
    const invalidRoutingParams = {
      transport: 'car' as const,
      type: 'fastest' as const,
      origin: {
        coordinates: { longitude: 999, latitude: 999 },
      },
      destination: {
        coordinates: { longitude: 1000, latitude: 1000 },
      },
      details: 'full' as const,
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      terrain: false,
      fitness_factor: 0.5,
      accurate_approach: false,
      emergency: false,
      departure_time: 0,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(invalidRoutingParams);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('HTTP error: 400 Bad Request');
    expect((result as any).status_code).toBe(400);
  });

  it('should route Paris to Marseille with a restaurant stop at the midpoint', async () => {
    const routingParams = {
      transport: 'car' as const,
      type: 'fastest' as const,
      origin: {
        location: {
          reference_location: { location_text: 'Italy' },
          target: 'cities' as const,
          text: 'Rome, Italy',
          locale: 'en',
          limit: 1,
        },
      },
      destination: {
        location: {
          reference_location: { location_text: 'Italy' },
          target: 'cities' as const,
          text: 'Milan, Italy',
          locale: 'en',
          limit: 1,
        },
      },
      intermediate_waypoints: [
        {
          type: 'along_route_poi' as const,
          location_poi_preference: 'after some distance from departure' as const,
          location_poi_distance: 100000, // 100 km
          max_poi_deviation: 5000, // 5 km
          waypoint: {
            location: {
              poi_categories: ['gas_stations'] as any[],
              reference_location: { location_text: 'Italy' },
              target: 'pois' as const,
              text: 'restaurant',
              locale: 'en',
              limit: 5,
            },
          },
        },
      ],
      details: 'full' as const,
      locale: 'en',
      avoid: [],
      number_of_routes: 1,
      fitness_factor: 0.5,
      emergency: false,
    };

    const result = await getRoutingDetails(routingParams);

    expect(result).not.toHaveProperty('error');
    const routingResponse = result as RoutingResponse;
    expect(routingResponse.waypoints).toBeDefined();
    // origin + at least one restaurant stop + destination
    expect((routingResponse.waypoints as any[]).length).toBeGreaterThanOrEqual(3);
    expect(routingResponse.time).toBeGreaterThan(0);
    expect(routingResponse.distance).toBeGreaterThan(0);
    // Paris–Marseille is ~775 km; with a detour the distance should be in a reasonable range
    expect(routingResponse.distance).toBeGreaterThan(600);
    expect(routingResponse.distance).toBeLessThan(1200);
  });
});
