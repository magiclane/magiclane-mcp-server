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
      expect(result.data.number_of_routes).toBe(1);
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
});
