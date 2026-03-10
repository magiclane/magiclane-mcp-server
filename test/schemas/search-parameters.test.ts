/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { SearchParametersSchema } from '../../src/schemas/search-parameters.js';

describe('Search Parameters Schema', () => {
  it('should validate valid search parameters', () => {
    const validSearchParams = {
      text: 'Paris',
      reference_location: {
        location_text: 'France',
      },
      locale: 'en',
      limit: 5,
      poi_categories: ['accommodation', 'food&drink'],
      target: 'cities',
    };

    const result = SearchParametersSchema.safeParse(validSearchParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.text).toBe('Paris');
      expect(result.data.poi_categories).toHaveLength(2);
    }
  });

  it('should apply default values correctly', () => {
    const minimalParams = {
      text: 'London',
      reference_location: {
        location_text: 'United Kingdom',
      },
      target: 'cities',
    };

    const result = SearchParametersSchema.safeParse(minimalParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.locale).toBe('en');
      expect(result.data.limit).toBe(5);
    }
  });

  it('should reject invalid search parameters', () => {
    const invalidParams = {
      text: '', // Empty text should fail
      limit: -1, // Negative should fail
      locale: 'invalid_locale',
    };

    const result = SearchParametersSchema.safeParse(invalidParams);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.message.length).toBeGreaterThan(10);
    }
  });

  it('should validate search parameters with coordinates', () => {
    const paramsWithCoords = {
      text: 'restaurant',
      reference_location: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      },
      poi_categories: ['food&drink'],
      target: 'pois',
      limit: 10,
    };

    const result = SearchParametersSchema.safeParse(paramsWithCoords);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.reference_location.coordinates).toBeDefined();
      expect(result.data.reference_location.coordinates?.longitude).toBe(2.3522);
      expect(result.data.reference_location.coordinates?.latitude).toBe(48.8566);
    }
  });

  it('should validate search parameters with target and categories', () => {
    const paramsWithTargets = {
      text: 'coffee shop',
      target: 'pois',
      poi_categories: ['food&drink'],
      reference_location: {
        location_text: 'New York',
      },
    };

    const result = SearchParametersSchema.safeParse(paramsWithTargets);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(typeof result.data.target).toBe('string');
      expect(result.data.poi_categories).toHaveLength(1);
    }
  });
});
