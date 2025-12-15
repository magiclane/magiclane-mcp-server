/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { getFirstSearchResult } from '../../src/services/search.js';
import { getRoutingDetails } from '../../src/services/routing.js';
import { getIsochroneContent } from '../../src/services/isochrone.js';
import type { RoutingResponse } from '../../src/schemas/routing-parameters.js';
import type { WaypointResponse } from '../../src/schemas/search-parameters.js';
import type { ErrorResponse } from '../../src/types/index.js';
import type { IsochroneResponse } from '../../src/schemas/isochrone-parameters.js';

describe('API Integration Tests', () => {
  it('should call real search API', async () => {
    const searchParams = {
      type: 'free_text' as const,
      text: 'Paris',
      reference_location: {
        location_text: 'France',
      },
      is_country_reference: true,
      locale: 'en',
      max_results: 3,
      estimate_hno: true,
    };

    const result: WaypointResponse | ErrorResponse = await getFirstSearchResult(searchParams, {});

    expect(result).not.toHaveProperty('error');
    if (!('error' in result)) {
      expect(result.name).toBeDefined();
      expect(result.coordinates).toBeDefined();
      expect(result.name.toLowerCase()).toContain('paris');
      expect(result.coordinates).toBeInstanceOf(Object);
      expect(result.coordinates.longitude).toBeDefined();
      expect(result.coordinates.latitude).toBeDefined();

      expect(Math.abs(result.coordinates.longitude - 2.3522)).toBeLessThan(1);
      expect(Math.abs(result.coordinates.latitude - 48.8566)).toBeLessThan(1);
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
      fitness: 0.5,
      accurate_approach: false,
      emergency: false,
      departure_time: 0,
      intermediate_waypoints: [],
    };

    const route = await getRoutingDetails(routingParams);

    expect(route).not.toHaveProperty('error');
    expect(route).not.toBeInstanceOf(Array);

    const routingResponse = route as RoutingResponse;
    expect(routingResponse.waypoints).toBeDefined();
    expect(routingResponse.waypoints.length).toBeGreaterThanOrEqual(2);
    expect(routingResponse.time).toBeGreaterThan(0);
    expect(routingResponse.distance).toBeGreaterThan(0);
    expect(routingResponse.time).toBeLessThan(1800);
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
      fitness: 0.5,
      accurate_approach: false,
      emergency: false,
      departure_time: 0,
      intermediate_waypoints: [
        {
          location: {
            type: 'free_text' as const,
            text: 'Sighișoara',
            reference_location: {
              location_text: 'Romania',
            },
            is_country_reference: true,
            locale: 'en',
            max_results: 5,
            estimate_hno: true,
          },
          location_preference: 'no matter' as const,
          is_mandatory: true,
          max_deviation: 10000,
        },
        {
          location: {
            type: 'free_text' as const,
            text: 'pharmacy',
            reference_location: {
              location_text: 'Brașov, Romania',
            },
            is_country_reference: false,
            locale: 'en',
            max_results: 3,
            estimate_hno: true,
            target: ['pois'] as ('addresses' | 'pois')[],
            poi_categories: ['medical_services'] as any[],
          },
          location_preference: 'close to departure' as const,
          is_mandatory: false,
          max_deviation: 5000,
        },
        {
          location: {
            type: 'free_text' as const,
            text: 'gas station',
            reference_location: {
              location_text: 'Cluj-Napoca, Romania',
            },
            is_country_reference: false,
            locale: 'en',
            max_results: 3,
            estimate_hno: true,
            target: ['pois'] as ('addresses' | 'pois')[],
            poi_categories: ['gas_stations'] as any[],
          },
          location_preference: 'close to destination' as const,
          is_mandatory: false,
          max_deviation: 5000,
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

  it('should call real isochrone API', async () => {
    const isochroneParams = {
      transport: 'pedestrian' as const,
      type: 'fastest' as const,
      departure: {
        type: 'free_text' as const,
        text: 'Eiffel Tower',
        reference_location: {
          location_text: 'Paris, France',
        },
        is_country_reference: false,
        locale: 'en',
        max_results: 5,
        estimate_hno: true,
      },
      ranges: [300, 600],
      avoid: [],
      fitness: 0.5,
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
      fitness: 0.5,
      accurate_approach: false,
      emergency: false,
      departure_time: 0,
      intermediate_waypoints: [],
    };

    const result = await getRoutingDetails(invalidRoutingParams);

    expect(result).toHaveProperty('error');
    if ('error' in result) {
      expect(result.error.length).toBeGreaterThan(5);
    }
  });
});
