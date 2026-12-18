/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { IsochroneParametersSchema } from '../../src/schemas/isochrone-parameters.js';

describe('Isochrone Parameters Schema', () => {
  it('should validate valid isochrone parameters', () => {
    const validIsochroneParams = {
      transport: 'car',
      type: 'fastest',
      departure: {
        location: {
          text: 'Eiffel Tower',
          target: 'pois',
          reference_location: { location_text: 'Paris, France' },
          poi_categories: ['sightseeing'],
          locale: 'en',
          limit: 1,
        },
      },
      ranges: [300, 600, 900, 1200],
      avoid: ['roadblocks'],
      fitness_factor: 0.5,
      locale: 'fr',
    };

    const result = IsochroneParametersSchema.safeParse(validIsochroneParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.transport).toBe('car');
      expect(result.data.ranges).toHaveLength(4);
      expect(result.data.departure.location?.text).toBe('Eiffel Tower');
      expect(result.data.locale).toBe('fr');
    }
  });

  it('should apply default values correctly', () => {
    const minimalParams = {
      departure: {
        location: {
          text: 'Central Station',
          target: 'pois',
          reference_location: { location_text: 'Amsterdam' },
          poi_categories: ['public_transport'],
          locale: 'en',
          limit: 1,
        },
      },
      ranges: [600],
    };

    const result = IsochroneParametersSchema.safeParse(minimalParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.transport).toBe('car');
      expect(result.data.type).toBe('fastest');
      expect(result.data.locale).toBe('en');
    }
  });

  it('should validate pedestrian isochrone parameters', () => {
    const pedestrianParams = {
      transport: 'pedestrian',
      type: 'fastest',
      departure: {
        location: {
          text: 'Times Square',
          target: 'pois',
          reference_location: { location_text: 'New York, USA' },
          poi_categories: ['sightseeing'],
          locale: 'en',
          limit: 1,
        },
      },
      ranges: [300, 600],
      fitness_factor: 0.8,
      avoid: [],
    };

    const result = IsochroneParametersSchema.safeParse(pedestrianParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.transport).toBe('pedestrian');
      expect(result.data.ranges).toHaveLength(2);
    }
  });

  it('should reject invalid isochrone ranges', () => {
    const emptyRanges = {
      departure: {
        location: {
          text: 'Test Location',
          target: 'cities',
          reference_location: { location_text: 'Test City' },
          locale: 'en',
          limit: 1,
        },
      },
      ranges: [],
    };

    const result1 = IsochroneParametersSchema.safeParse(emptyRanges);
    expect(result1.success).toBe(false);

    const invalidRanges = {
      departure: {
        location: {
          text: 'Test Location',
          target: 'cities',
          reference_location: { location_text: 'Test City' },
          locale: 'en',
          limit: 1,
        },
      },
      ranges: [-100, 0],
    };

    const result2 = IsochroneParametersSchema.safeParse(invalidRanges);
    expect(result2.success).toBe(false);
  });

  it('should validate isochrone with coordinate reference', () => {
    const coordDepartureParams = {
      transport: 'bike',
      type: 'scenic',
      departure: {
        location: {
          text: 'Eiffel Tower',
          target: 'pois',
          reference_location: {
            coordinates: { longitude: 2.3522, latitude: 48.8566 },
          },
          poi_categories: ['sightseeing'],
          locale: 'en',
          limit: 1,
        },
      },
      ranges: [900, 1800],
      fitness_factor: 0.7,
      avoid: ['highway'],
    };

    const result = IsochroneParametersSchema.safeParse(coordDepartureParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.departure.location?.target).toBe('pois');
      expect(result.data.transport).toBe('bike');
      expect(result.data.type).toBe('scenic');
      expect(result.data.departure.location?.reference_location.coordinates).toBeDefined();
      expect(result.data.departure.location?.reference_location.coordinates?.longitude).toBe(2.3522);
      expect(result.data.departure.location?.reference_location.coordinates?.latitude).toBe(48.8566);
    }
  });

  it('drops the routing-only vehicle fields the Isochrones API rejects', () => {
    const result = IsochroneParametersSchema.safeParse({
      transport: 'car',
      departure: { coordinates: { longitude: 2.35, latitude: 48.85 } },
      ranges: [3600],
      vehicle: {
        fuel: 'electric',
        plate: 'B-123-ABC',
        ev: {
          range: 350000,
          departure_soc: 0.8,
          destination_soc: 0.2,
          chargerArrival_soc: 0.1,
          chargerDeparture_soc: 0.8,
          charger_overhead: 7,
          charger_ports: ['ccs2'],
        },
      },
    });

    expect(result.success).toBe(true);
    expect(result.data?.vehicle).not.toHaveProperty('plate');
    expect(result.data?.vehicle?.ev).toEqual({ range: 350000, departure_soc: 0.8, destination_soc: 0.2 });
  });

  it('does not list the routing-only vehicle fields in the JSON schema', () => {
    const json = JSON.stringify(z.toJSONSchema(IsochroneParametersSchema, { io: 'input' }));

    for (const field of ['plate', 'chargerArrival_soc', 'chargerDeparture_soc', 'charger_overhead', 'charger_ports']) {
      expect(json).not.toContain(`"${field}"`);
    }
    expect(json).toContain('"destination_soc"');
  });

  it('rejects public transport, which the Isochrones API does not support', () => {
    const result = IsochroneParametersSchema.safeParse({
      transport: 'public',
      departure: { coordinates: { longitude: 2.35, latitude: 48.85 } },
      ranges: [600],
    });

    expect(result.success).toBe(false);
  });

  it('accepts an electric energy isochrone with consumption and no range', () => {
    const result = IsochroneParametersSchema.safeParse({
      transport: 'car',
      type: 'economic',
      departure: { coordinates: { longitude: 5.12, latitude: 52.09 } },
      ranges: [5000, 10000],
      vehicle: { fuel: 'electric', ev: { batt_capacity: 78000, consumption: 154, departure_soc: 0.8 } },
    });

    expect(result.success).toBe(true);
    expect(result.data?.vehicle?.ev).toEqual({ batt_capacity: 78000, consumption: 154, departure_soc: 0.8 });
  });

  it('accepts the isochrone options and checks their bounds', () => {
    const params = {
      transport: 'bike',
      departure: { coordinates: { longitude: 2.35, latitude: 48.85 } },
      ranges: [600],
      profile: 'road',
      fitness_factor: 0.7,
      emergency: false,
      avoid_geofence_areas: ['token-a'],
      avoid_geofence_anti_areas: ['token-b'],
      unreliable_maneuver_penalty: 0.2,
    };

    expect(IsochroneParametersSchema.safeParse(params).success).toBe(true);
    expect(IsochroneParametersSchema.safeParse({ ...params, fitness_factor: 1.5 }).success).toBe(false);
    expect(IsochroneParametersSchema.safeParse({ ...params, unreliable_maneuver_penalty: -0.1 }).success).toBe(false);
  });
});
