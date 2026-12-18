/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { RoundTripParametersSchema } from '../../src/schemas/round-trip-parameters.js';

describe('RoundTripParametersSchema', () => {
  it('should validate basic round trip parameters', () => {
    const params = {
      departure: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      range: 10000,
    };

    const result = RoundTripParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should apply default values', () => {
    const params = {
      departure: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      range: 5000,
    };

    const result = RoundTripParametersSchema.safeParse(params);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.transport).toBe('car');
      expect(result.data.type).toBe('fastest');
      expect(result.data.random_seed).toBe(0);
      expect(result.data.terrain).toBe(false);
    }
  });

  it('should validate with bike transport and profile', () => {
    const params = {
      departure: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      range: 15000,
      transport: 'bike',
      profile: 'city',
      terrain: true,
    };

    const result = RoundTripParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should validate with location-based departure', () => {
    const params = {
      departure: {
        location: {
          text: 'Eiffel Tower',
          target: 'pois',
          reference_location: { location_text: 'Paris' },
          poi_categories: ['sightseeing'],
        },
      },
      range: 8000,
      type: 'scenic',
    };

    const result = RoundTripParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should reject missing range', () => {
    const params = {
      departure: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
    };

    const result = RoundTripParametersSchema.safeParse(params);
    expect(result.success).toBe(false);
  });

  it('should reject negative or zero range', () => {
    const params = {
      departure: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      range: 0,
    };

    const result = RoundTripParametersSchema.safeParse(params);
    expect(result.success).toBe(false);
  });

  it('does not offer public transport, which the Routing API rejects for a round trip', () => {
    const loop = { departure: { coordinates: { latitude: 52.378, longitude: 4.9 } }, range: 3600 };

    expect(RoundTripParametersSchema.safeParse({ ...loop, transport: 'public' }).success).toBe(false);
    for (const transport of ['car', 'lorry', 'truck', 'pedestrian', 'bike']) {
      expect(RoundTripParametersSchema.safeParse({ ...loop, transport }).success, transport).toBe(true);
    }
    expect(RoundTripParametersSchema.shape.transport.description).toContain('not supported for round trips');
  });

  it('should reject invalid transport mode', () => {
    const params = {
      departure: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      range: 5000,
      transport: 'airplane',
    };

    const result = RoundTripParametersSchema.safeParse(params);
    expect(result.success).toBe(false);
  });

  it('should validate with avoid options', () => {
    const params = {
      departure: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      range: 10000,
      avoid: ['highway', 'toll', 'ferry'],
    };

    const result = RoundTripParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('does not offer electric vehicles, which the Routing API rejects for round trips', () => {
    const base = { departure: { coordinates: { longitude: 25.6, latitude: 45.64 } }, range: 3600 };

    expect(RoundTripParametersSchema.safeParse({ ...base, vehicle: { fuel: 'electric' } }).success).toBe(false);
    const parsed = RoundTripParametersSchema.parse({
      ...base,
      vehicle: { fuel: 'diesel', mass: 12000, ev: { batt_capacity: 60000 } },
    });
    expect(parsed.vehicle).toEqual({ fuel: 'diesel', mass: 12000 });
    expect(
      RoundTripParametersSchema.parse({ ...base, transport: 'bike', vehicle: { profile: 'city_pedelec' } }).vehicle
    ).toEqual({
      fuel: 'petrol',
      profile: 'city_pedelec',
    });
  });
});
