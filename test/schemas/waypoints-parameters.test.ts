/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { RoutingStopParametersSchema, WaypointLocationSchema } from '../../src/schemas/waypoints-parameters.js';

describe('WaypointLocationSchema', () => {
  it('should validate waypoint with only coordinates', () => {
    const waypoint = {
      coordinates: { longitude: 2.3522, latitude: 48.8566 },
    };

    const result = WaypointLocationSchema.safeParse(waypoint);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.coordinates?.longitude).toBe(2.3522);
      expect(result.data.coordinates?.latitude).toBe(48.8566);
      expect(result.data.location).toBeUndefined();
    }
  });

  it('should validate waypoint with only location', () => {
    const waypoint = {
      location: {
        text: 'Paris',
        target: 'cities',
        reference_location: { location_text: 'France' },
      },
    };

    const result = WaypointLocationSchema.safeParse(waypoint);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.location?.text).toBe('Paris');
      expect(result.data.coordinates).toBeUndefined();
    }
  });

  it('should validate waypoint with both coordinates and location', () => {
    const waypoint = {
      coordinates: { longitude: 2.3522, latitude: 48.8566 },
      location: {
        text: 'Paris',
        target: 'cities',
        reference_location: { location_text: 'France' },
      },
    };

    const result = WaypointLocationSchema.safeParse(waypoint);
    expect(result.success).toBe(true);
  });

  it('should reject waypoint with neither coordinates nor location', () => {
    const waypoint = {};

    const result = WaypointLocationSchema.safeParse(waypoint);
    expect(result.success).toBe(false);
  });

  it('should reject invalid longitude values', () => {
    const invalidLongitude = {
      coordinates: { longitude: 200, latitude: 48.8566 },
    };

    const result = WaypointLocationSchema.safeParse(invalidLongitude);
    expect(result.success).toBe(false);
  });

  it('should reject invalid latitude values', () => {
    const invalidLatitude = {
      coordinates: { longitude: 2.3522, latitude: 100 },
    };

    const result = WaypointLocationSchema.safeParse(invalidLatitude);
    expect(result.success).toBe(false);
  });
});

describe('RoutingStopParametersSchema', () => {
  it('should validate valid stop parameters', () => {
    const validStopParams = {
      type: 'along_route_poi',
      waypoint: {
        location: {
          text: "McDonald's",
          target: 'pois',
          reference_location: { location_text: 'Highway A1, France' },
          poi_categories: ['food&drink'],
        },
      },
      location_poi_preference: 'midpoint of the route',
      max_poi_deviation: 800,
    };

    const result = RoutingStopParametersSchema.safeParse(validStopParams);
    expect(result.success).toBe(true);
  });

  it('should apply default values correctly', () => {
    const minimalParams = {
      type: 'along_route_poi',
      waypoint: {
        location: {
          text: 'Gas Station',
          target: 'pois',
          reference_location: { location_text: 'Highway Route' },
          poi_categories: ['gas_stations'],
        },
      },
    };

    const result = RoutingStopParametersSchema.safeParse(minimalParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.location_poi_preference).toBe('no matter');
      expect(result.data.max_poi_deviation).toBe(1000);
    }
  });

  it('should reject invalid location POI preference', () => {
    const invalidPreference = {
      type: 'coordinates',
      waypoint: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      location_poi_preference: 'somewhere_random',
    };

    const result = RoutingStopParametersSchema.safeParse(invalidPreference);
    expect(result.success).toBe(false);
  });

  it('should reject negative max_deviation', () => {
    const invalidDeviation = {
      type: 'coordinates',
      waypoint: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      max_poi_deviation: -100,
    };

    const result = RoutingStopParametersSchema.safeParse(invalidDeviation);
    expect(result.success).toBe(false);
  });
});
