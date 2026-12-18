/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { RoutingParametersSchema } from '../../src/schemas/routing-parameters.js';

describe('Routing Parameters Schema', () => {
  it('should validate valid routing parameters', () => {
    const validRoutingParams = {
      transport: 'car',
      type: 'fastest',
      origin: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 }, // Paris
      },
      destination: {
        coordinates: { longitude: 4.8357, latitude: 45.764 }, // Lyon
      },
      locale: 'en',
      avoid: ['highway', 'toll'],
      details: 'full',
      number_of_routes: 3,
      terrain: false,
      fitness_factor: 0.7,
      accurate_approach: true,
      emergency: false,
      departure_time: 1634567890,
      intermediate_waypoints: [],
    };

    const result = RoutingParametersSchema.safeParse(validRoutingParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.transport).toBe('car');
      expect(result.data.avoid).toHaveLength(2);
      expect(result.data.fitness_factor).toBe(0.7);
    }
  });

  it('should apply default values correctly', () => {
    const minimalParams = {
      origin: {
        coordinates: { longitude: 0, latitude: 0 },
      },
      destination: {
        coordinates: { longitude: 1, latitude: 1 },
      },
    };

    const result = RoutingParametersSchema.safeParse(minimalParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.transport).toBe('car');
      expect(result.data.type).toBe('fastest');
      expect(result.data.locale).toBe('en');
      expect(result.data.number_of_routes).toBe(1);
      expect(result.data.fitness_factor).toBe(0.5);
    }
  });

  it('should reject invalid transport modes', () => {
    const invalidTransport = {
      transport: 'airplane',
      origin: {
        coordinates: { longitude: 0, latitude: 0 },
      },
      destination: {
        coordinates: { longitude: 1, latitude: 1 },
      },
    };

    const result = RoutingParametersSchema.safeParse(invalidTransport);
    expect(result.success).toBe(false);

    const anotherInvalid = {
      transport: 'teleport',
      type: 'instant',
      origin: {
        coordinates: { longitude: 0, latitude: 0 },
      },
      destination: {
        coordinates: { longitude: 1, latitude: 1 },
      },
    };

    const result2 = RoutingParametersSchema.safeParse(anotherInvalid);
    expect(result2.success).toBe(false);
  });

  it('should validate bike routing parameters', () => {
    const bikeParams = {
      transport: 'bike',
      type: 'scenic',
      origin: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      destination: {
        coordinates: { longitude: 2.2945, latitude: 48.8584 },
      },
      fitness_factor: 0.8,
      terrain: true,
      avoid: ['highway'],
      details: 'path',
    };

    const result = RoutingParametersSchema.safeParse(bikeParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.transport).toBe('bike');
      expect(result.data.type).toBe('scenic');
      expect(result.data.fitness_factor).toBe(0.8);
    }
  });

  it('should validate routing with waypoints', () => {
    const paramsWithWaypoints = {
      transport: 'car',
      origin: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      destination: {
        coordinates: { longitude: 2.2945, latitude: 48.8584 },
      },
      intermediate_waypoints: [
        {
          type: 'along_route_poi',
          waypoint: {
            location: {
              text: 'Gas Station',
              target: 'pois',
              reference_location: { location_text: 'Highway A1' },
              poi_categories: ['gas_stations'],
              locale: 'en',
              limit: 1,
            },
          },
          location_poi_preference: 'midpoint of the route',
          max_poi_deviation: 300,
        },
        {
          type: 'along_route_poi',
          waypoint: {
            location: {
              text: 'Restaurant',
              target: 'pois',
              reference_location: { location_text: 'Paris, France' },
              poi_categories: ['food&drink'],
              locale: 'en',
              limit: 1,
            },
          },
          location_poi_preference: 'no matter',
          max_poi_deviation: 500,
        },
      ],
    };

    const result = RoutingParametersSchema.safeParse(paramsWithWaypoints);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.intermediate_waypoints).toHaveLength(2);
      expect(result.data.intermediate_waypoints[0].max_poi_deviation).toBe(300);
      expect(result.data.intermediate_waypoints[1].waypoint.location).toBeDefined();
      expect(result.data.intermediate_waypoints[1].waypoint.location?.poi_categories).toHaveLength(1);
    }
  });

  it('accepts the three route formats and leaves route_format unset by default', () => {
    const base = {
      origin: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
      destination: { coordinates: { longitude: 2.337, latitude: 48.861 } },
    };

    expect(RoutingParametersSchema.parse(base)).not.toHaveProperty('route_format');
    for (const route_format of ['instructions', 'points', 'polyline']) {
      expect(RoutingParametersSchema.safeParse({ ...base, route_format }).success).toBe(true);
    }
    expect(RoutingParametersSchema.safeParse({ ...base, route_format: 'geojson' }).success).toBe(false);
  });
});
