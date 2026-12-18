/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { LocationSearchParametersSchema, SearchParametersSchema } from '../../src/schemas/search-parameters.js';
import { POI_BROAD_CATEGORIES, PoiCategoriesType } from '../../src/types/enums.js';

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

  describe('POI categories', () => {
    const search = (poi_categories: string[]) =>
      SearchParametersSchema.safeParse({
        text: 'shop',
        target: 'pois',
        reference_location: { location_text: 'Brasov' },
        poi_categories,
      });

    it('accepts the detailed categories of the Search API', () => {
      for (const category of [
        'pharmacy',
        'bakery',
        'car_park',
        'neighbourhood',
        "men's_apparel",
        'booking.com_hotel',
        'emergency_ward_entrance_-_walk_in',
      ]) {
        expect(search([category]).success, category).toBe(true);
      }
    });

    it('accepts every broad category, including charging and bicycle parking', () => {
      expect(search([...POI_BROAD_CATEGORIES]).success).toBe(true);
      expect(POI_BROAD_CATEGORIES).toHaveLength(24);
      expect(PoiCategoriesType.options).toEqual(expect.arrayContaining([...POI_BROAD_CATEGORIES, 'wiki', 'wikipedia']));
    });

    it('lists the 279 values the Search API accepts, each once', () => {
      expect(PoiCategoriesType.options).toHaveLength(279);
      expect(new Set(PoiCategoriesType.options).size).toBe(279);
    });

    it('leaves out the categories the Search API lists but rejects with a 400', () => {
      for (const category of [
        'parking_garage',
        'parking_lot',
        'truck_stop',
        'truck_parking',
        'bookstore',
        'rental_car_agency',
        'subway_entrance',
        'subway_station',
        'attorney',
        'highway_exit',
        'civil_defense_siren',
        'neighborhood',
      ]) {
        expect(search([category]).success, category).toBe(false);
      }
    });

    it('rejects a category the API does not know', () => {
      expect(search(['pharmacies']).success).toBe(false);
    });

    it('names the broad categories in the field description', () => {
      const description = SearchParametersSchema.shape.poi_categories.description ?? '';
      for (const category of POI_BROAD_CATEGORIES) expect(description).toContain(`"${category}"`);
      expect(description).toContain('"pharmacy"');
    });

    it('publishes the full list in location_search and a plain string where a place is resolved', () => {
      const items = (schema: z.ZodType) =>
        (z.toJSONSchema(schema, { io: 'input' }) as any).properties.poi_categories.items;

      expect(items(LocationSearchParametersSchema).enum).toEqual(PoiCategoriesType.options);
      expect(items(SearchParametersSchema)).toEqual({ type: 'string' });
      expect(LocationSearchParametersSchema.shape.poi_categories.description).toContain('listed in the enum');
      expect(SearchParametersSchema.shape.poi_categories.description).toContain('location_search');
    });

    it('checks the plain-string form against the same list', () => {
      const result = LocationSearchParametersSchema.safeParse({
        text: 'shop',
        target: 'pois',
        reference_location: { location_text: 'Brasov' },
        poi_categories: ['pharmacies'],
      });

      expect(result.success).toBe(false);
      expect(search(['pharmacy']).data?.poi_categories).toEqual(['pharmacy']);
      expect(search(['pharmacies']).error?.issues[0].message).toContain('"car_park"');
    });
  });
});
