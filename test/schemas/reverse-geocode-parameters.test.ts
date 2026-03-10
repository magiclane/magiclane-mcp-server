/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { ReverseGeocodeParametersSchema } from '../../src/schemas/reverse-geocode-parameters.js';

describe('ReverseGeocodeParametersSchema', () => {
  it('should validate reverse geocode with coordinates', () => {
    const params = {
      coordinates: {
        longitude: 2.3522,
        latitude: 48.8566,
      },
    };

    const result = ReverseGeocodeParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should validate with along path', () => {
    const params = {
      along: {
        coordinates: [
          [2.35, 48.85],
          [2.36, 48.86],
          [2.37, 48.87],
        ],
        radius: 100,
      },
    };

    const result = ReverseGeocodeParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should validate with circle area', () => {
    const params = {
      insideArea: {
        circle: {
          center: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
          radius: 1000,
        },
      },
    };

    const result = ReverseGeocodeParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should validate with bounding box', () => {
    const params = {
      insideArea: {
        bbox: {
          east: 2.4,
          west: 2.3,
          south: 48.8,
          north: 48.9,
        },
      },
    };

    const result = ReverseGeocodeParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should validate with polygon area', () => {
    const params = {
      insideArea: {
        polygon: {
          coordinates: [
            [2.35, 48.85],
            [2.36, 48.85],
            [2.36, 48.86],
            [2.35, 48.86],
          ],
        },
      },
    };

    const result = ReverseGeocodeParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should apply default locale', () => {
    const params = {
      coordinates: {
        longitude: 2.3522,
        latitude: 48.8566,
      },
    };

    const result = ReverseGeocodeParametersSchema.safeParse(params);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.locale).toBe('en');
    }
  });

  it('should reject invalid coordinates', () => {
    const params = {
      coordinates: {
        longitude: 200,
        latitude: 100,
      },
    };

    const result = ReverseGeocodeParametersSchema.safeParse(params);
    expect(result.success).toBe(false);
  });

  it('should validate with custom limit', () => {
    const params = {
      coordinates: {
        longitude: 2.3522,
        latitude: 48.8566,
      },
      limit: 10,
    };

    const result = ReverseGeocodeParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });
});
