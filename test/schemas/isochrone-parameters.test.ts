/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { IsochroneParametersSchema } from '../../src/schemas/isochrone-parameters.js';

describe('Isochrone Parameters Schema', () => {
  it('should validate valid isochrone parameters', () => {
    const validIsochroneParams = {
      transport: 'car',
      type: 'fastest',
      departure: {
        type: 'free_text',
        text: 'Eiffel Tower',
        reference_location: { location_text: 'Paris, France' },
        locale: 'en',
        max_results: 1,
        estimate_hno: true,
      },
      ranges: [300, 600, 900, 1200],
      avoid: ['roadblocks'],
      fitness: 0.5,
      emergency: false,
      locale: 'fr',
    };

    const result = IsochroneParametersSchema.safeParse(validIsochroneParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.transport).toBe('car');
      expect(result.data.ranges).toHaveLength(4);
      expect(result.data.departure.text).toBe('Eiffel Tower');
      expect(result.data.locale).toBe('fr');
    }
  });

  it('should apply default values correctly', () => {
    const minimalParams = {
      departure: {
        type: 'free_text',
        text: 'Central Station',
        reference_location: { location_text: 'Amsterdam' },
        locale: 'en',
        max_results: 1,
        estimate_hno: true,
      },
      ranges: [600],
    };

    const result = IsochroneParametersSchema.safeParse(minimalParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.transport).toBe('car');
      expect(result.data.type).toBe('fastest');
      expect(result.data.locale).toBe('en');
      expect(result.data.fitness).toBe(0.5);
      expect(result.data.emergency).toBe(false);
    }
  });

  it('should validate pedestrian isochrone parameters', () => {
    const pedestrianParams = {
      transport: 'pedestrian',
      type: 'fastest',
      departure: {
        type: 'free_text',
        text: 'Times Square',
        reference_location: { location_text: 'New York, USA' },
        locale: 'en',
        max_results: 1,
        estimate_hno: true,
      },
      ranges: [300, 600],
      fitness: 0.8,
      avoid: [],
    };

    const result = IsochroneParametersSchema.safeParse(pedestrianParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.transport).toBe('pedestrian');
      expect(result.data.fitness).toBe(0.8);
      expect(result.data.ranges).toHaveLength(2);
    }
  });

  it('should reject invalid isochrone ranges', () => {
    const emptyRanges = {
      departure: {
        type: 'free_text',
        text: 'Test Location',
        reference_location: 'Test City',
        locale: 'en',
        max_results: 1,
        estimate_hno: true,
      },
      ranges: [],
    };

    const result1 = IsochroneParametersSchema.safeParse(emptyRanges);
    expect(result1.success).toBe(false);

    const invalidRanges = {
      departure: {
        type: 'free_text',
        text: 'Test Location',
        reference_location: 'Test City',
        locale: 'en',
        max_results: 1,
        estimate_hno: true,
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
        type: 'free_text',
        text: 'Eiffel Tower',
        reference_location: {
          coordinates: { longitude: 2.3522, latitude: 48.8566 },
          location_text: 'Paris, France',
        },
        locale: 'en',
        max_results: 1,
        estimate_hno: true,
      },
      ranges: [900, 1800],
      fitness: 0.7,
      avoid: ['highway'],
    };

    const result = IsochroneParametersSchema.safeParse(coordDepartureParams);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.departure.type).toBe('free_text');
      expect(result.data.transport).toBe('bike');
      expect(result.data.type).toBe('scenic');
      expect(result.data.departure.reference_location.coordinates).toBeDefined();
      expect(result.data.departure.reference_location.coordinates?.longitude).toBe(2.3522);
      expect(result.data.departure.reference_location.coordinates?.latitude).toBe(48.8566);
    }
  });
});
