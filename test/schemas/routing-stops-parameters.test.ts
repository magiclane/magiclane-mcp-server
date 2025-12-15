/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { RoutingStopParametersSchema, WaypointInputSchema } from '../../src/schemas/routing-stops-parameters.js';

describe('WaypointInputSchema', () => {
  it('should validate waypoint with only coordinates', () => {
    const waypoint = {
      coordinates: { longitude: 2.3522, latitude: 48.8566 },
    };

    const result = WaypointInputSchema.safeParse(waypoint);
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
        type: 'free_text',
        text: 'Paris',
        reference_location: { location_text: 'France' },
        locale: 'en',
        max_results: 1,
        estimate_hno: true,
      },
    };

    const result = WaypointInputSchema.safeParse(waypoint);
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
        type: 'free_text',
        text: 'Paris',
        reference_location: { location_text: 'France' },
        locale: 'en',
        max_results: 1,
        estimate_hno: true,
      },
    };

    const result = WaypointInputSchema.safeParse(waypoint);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.coordinates?.longitude).toBe(2.3522);
      expect(result.data.location?.text).toBe('Paris');
    }
  });

  it('should reject waypoint with neither coordinates nor location', () => {
    const waypoint = {};

    const result = WaypointInputSchema.safeParse(waypoint);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain("Either 'coordinates' or 'location' must be provided");
    }
  });

  it('should reject invalid longitude values', () => {
    const invalidLongitude = {
      coordinates: { longitude: 200, latitude: 48.8566 },
    };

    const result = WaypointInputSchema.safeParse(invalidLongitude);
    expect(result.success).toBe(false);

    const negativeInvalid = {
      coordinates: { longitude: -200, latitude: 48.8566 },
    };

    const result2 = WaypointInputSchema.safeParse(negativeInvalid);
    expect(result2.success).toBe(false);
  });

  it('should reject invalid latitude values', () => {
    const invalidLatitude = {
      coordinates: { longitude: 2.3522, latitude: 100 },
    };

    const result = WaypointInputSchema.safeParse(invalidLatitude);
    expect(result.success).toBe(false);

    const negativeInvalid = {
      coordinates: { longitude: 2.3522, latitude: -100 },
    };

    const result2 = WaypointInputSchema.safeParse(negativeInvalid);
    expect(result2.success).toBe(false);
  });

  it('should validate edge case coordinates', () => {
    const edgeCases = [
      { longitude: -180, latitude: -90 },
      { longitude: 180, latitude: 90 },
      { longitude: 0, latitude: 0 },
      { longitude: -179.999, latitude: 89.999 },
    ];

    edgeCases.forEach((coords) => {
      const waypoint = { coordinates: coords };
      const result = WaypointInputSchema.safeParse(waypoint);
      expect(result.success).toBe(true);
    });
  });
});

describe('Routing Stop Parameters Schema', () => {
  it('should validate valid stop parameters', () => {
    const validStopParams = {
      location: {
        type: 'free_text',
        text: "McDonald's",
        reference_location: { location_text: 'Highway A1, France' },
        locale: 'en',
        max_results: 3,
        estimate_hno: true,
        poi_categories: ['food&drink'],
        target: ['pois'],
      },
      location_preference: 'midpoint of the route',
      max_deviation: 800,
    };

    const result = RoutingStopParametersSchema.safeParse(validStopParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.location.text).toBe("McDonald's");
      expect(result.data.location_preference).toBe('midpoint of the route');
      expect(result.data.max_deviation).toBe(800);
      expect(result.data.location.poi_categories).toHaveLength(1);
    }
  });

  it('should apply default values correctly', () => {
    const minimalParams = {
      location: {
        type: 'free_text',
        text: 'Gas Station',
        reference_location: { location_text: 'Highway Route' },
        locale: 'en',
        max_results: 1,
        estimate_hno: true,
      },
    };

    const result = RoutingStopParametersSchema.safeParse(minimalParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.location_preference).toBe('no matter');
      expect(result.data.max_deviation).toBe(500);
      expect(result.data.location.type).toBe('free_text');
      expect(result.data.location.max_results).toBe(1);
    }
  });

  it('should reject invalid location preference', () => {
    const invalidPreference = {
      location: {
        type: 'free_text',
        text: 'Pharmacy',
        reference_location: 'City Center',
        locale: 'en',
        max_results: 2,
        estimate_hno: true,
      },
      location_preference: 'somewhere_random',
      max_deviation: 300,
    };

    const result = RoutingStopParametersSchema.safeParse(invalidPreference);
    expect(result.success).toBe(false);

    const anotherInvalid = {
      location: {
        type: 'free_text',
        text: 'Hotel',
        reference_location: 'Downtown',
        locale: 'en',
        max_results: 1,
        estimate_hno: true,
      },
      location_preference: 'teleport_here',
    };

    const result2 = RoutingStopParametersSchema.safeParse(anotherInvalid);
    expect(result2.success).toBe(false);
  });

  it('should validate stop with specific POI categories', () => {
    const poiStopParams = {
      location: {
        type: 'free_text',
        text: 'Coffee',
        reference_location: {
          location_text: 'Business District',
        },
        locale: 'en',
        max_results: 5,
        estimate_hno: true,
        poi_categories: ['food&drink'],
        target: ['pois'],
      },
      location_preference: 'close to departure',
      max_deviation: 200,
    };

    const result = RoutingStopParametersSchema.safeParse(poiStopParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.location_preference).toBe('close to departure');
      expect(result.data.location.poi_categories).toBeDefined();
      expect(result.data.location.poi_categories).toHaveLength(1);
      expect(result.data.location.target).toBeDefined();
      expect(result.data.location.target).toHaveLength(1);
      expect(result.data.location.target![0]).toBe('pois');
    }
  });

  it('should validate stop with coordinate reference', () => {
    const coordStopParams = {
      location: {
        type: 'free_text',
        text: 'Hospital',
        reference_location: {
          coordinates: { longitude: 2.3522, latitude: 48.8566 },
          location: {
            location_text: 'Emergency Route',
          },
        },
        locale: 'en',
        max_results: 1,
        estimate_hno: true,
        poi_categories: ['medical_services'],
      },
      location_preference: 'close to destination',
      max_deviation: 1000,
    };

    const result = RoutingStopParametersSchema.safeParse(coordStopParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.location_preference).toBe('close to destination');
      expect(result.data.location.reference_location.coordinates).toBeDefined();
      expect(result.data.location.reference_location.coordinates?.longitude).toBe(2.3522);
      expect(result.data.location.reference_location.coordinates?.latitude).toBe(48.8566);
      expect(result.data.max_deviation).toBe(1000);
      expect(result.data.location.poi_categories![0]).toBe('medical_services');
    }
  });

  it('should validate all location_preference options', () => {
    const preferences = [
      'close to destination',
      'close to departure',
      'midpoint of the route',
      'fix location',
      'no matter',
    ];

    preferences.forEach((pref) => {
      const params = {
        location: {
          type: 'free_text',
          text: 'Test Stop',
          reference_location: { location_text: 'Test Location' },
          locale: 'en',
          max_results: 1,
          estimate_hno: true,
        },
        location_preference: pref,
        max_deviation: 600,
      };

      const result = RoutingStopParametersSchema.safeParse(params);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.location_preference).toBe(pref);
      }
    });
  });

  it('should validate is_mandatory flag', () => {
    const mandatoryStop = {
      location: {
        type: 'free_text',
        text: 'Mandatory Stop',
        reference_location: { location_text: 'Route' },
        locale: 'en',
        max_results: 1,
        estimate_hno: true,
      },
      is_mandatory: true,
    };

    const result1 = RoutingStopParametersSchema.safeParse(mandatoryStop);
    expect(result1.success).toBe(true);
    if (result1.success) {
      expect(result1.data.is_mandatory).toBe(true);
    }

    const optionalStop = {
      location: {
        type: 'free_text',
        text: 'Optional Stop',
        reference_location: { location_text: 'Route' },
        locale: 'en',
        max_results: 1,
        estimate_hno: true,
      },
      is_mandatory: false,
    };

    const result2 = RoutingStopParametersSchema.safeParse(optionalStop);
    expect(result2.success).toBe(true);
    if (result2.success) {
      expect(result2.data.is_mandatory).toBe(false);
    }
  });

  it('should apply default is_mandatory as true', () => {
    const params = {
      location: {
        type: 'free_text',
        text: 'Stop',
        reference_location: { location_text: 'Location' },
        locale: 'en',
        max_results: 1,
        estimate_hno: true,
      },
    };

    const result = RoutingStopParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.is_mandatory).toBe(true);
    }
  });

  it('should validate various max_deviation values', () => {
    const deviations = [100, 500, 1000, 5000, 10000];

    deviations.forEach((deviation) => {
      const params = {
        location: {
          type: 'free_text',
          text: 'Test',
          reference_location: { location_text: 'Test' },
          locale: 'en',
          max_results: 1,
          estimate_hno: true,
        },
        max_deviation: deviation,
      };

      const result = RoutingStopParametersSchema.safeParse(params);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.max_deviation).toBe(deviation);
      }
    });
  });
});
