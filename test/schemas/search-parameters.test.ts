/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { SearchParametersSchema } from '../../src/schemas/search-parameters.js';

describe('Search Parameters Schema', () => {
  it('should validate valid search parameters', () => {
    const validSearchParams = {
      type: 'free_text',
      text: 'Paris',
      reference_location: {
        location_text: 'France',
      },
      locale: 'en',
      max_results: 5,
      estimate_hno: true,
      poi_categories: ['accommodation', 'food&drink'],
      target: ['pois'],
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
    };

    const result = SearchParametersSchema.safeParse(minimalParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.type).toBe('free_text');
      expect(result.data.locale).toBe('en');
      expect(result.data.max_results).toBe(5);
      expect(result.data.estimate_hno).toBe(true);
    }
  });

  it('should reject invalid search parameters', () => {
    const invalidParams = {
      text: '', // Empty text should fail
      max_results: -1, // Negative should fail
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
      max_results: 10,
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
      target: ['pois', 'addresses'],
      poi_categories: ['food&drink'],
      reference_location: {
        location_text: 'New York',
      },
    };

    const result = SearchParametersSchema.safeParse(paramsWithTargets);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.target).toBeInstanceOf(Array);
      expect(result.data.target).toHaveLength(2);
      expect(result.data.poi_categories).toHaveLength(1);
    }
  });
});
