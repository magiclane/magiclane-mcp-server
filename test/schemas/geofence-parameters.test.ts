/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  CreateGeofenceParametersSchema,
  GetGeofencesParametersSchema,
  UpdateGeofenceParametersSchema,
  DeleteGeofenceParametersSchema,
  CheckPointsInGeofencesSchema,
} from '../../src/schemas/geofence-parameters.js';

describe('CreateGeofenceParametersSchema', () => {
  it('should validate circular geofence creation', () => {
    const params = {
      geofences: [
        {
          name: 'Test Zone',
          geojson_type: 'circle',
          geojson_area: {
            circle: {
              center: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
              radius: 1000,
            },
          },
        },
      ],
    };

    const result = CreateGeofenceParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should validate polygon geofence creation', () => {
    const params = {
      geofences: [
        {
          name: 'Custom Area',
          geojson_type: 'polygon',
          geojson_area: {
            polygon: [
              [2.35, 48.85],
              [2.36, 48.85],
              [2.36, 48.86],
              [2.35, 48.86],
            ],
          },
        },
      ],
    };

    const result = CreateGeofenceParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should validate rectangle geofence creation', () => {
    const params = {
      geofences: [
        {
          name: 'Bounding Box',
          geojson_type: 'rectangle',
          geojson_area: {
            bbox: {
              east: 2.4,
              west: 2.3,
              south: 48.8,
              north: 48.9,
            },
          },
        },
      ],
    };

    const result = CreateGeofenceParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should reject invalid geofence type', () => {
    const params = {
      geofences: [
        {
          name: 'Invalid',
          geojson_type: 'triangle',
          geojson_area: {},
        },
      ],
    };

    const result = CreateGeofenceParametersSchema.safeParse(params);
    expect(result.success).toBe(false);
  });
});

describe('GetGeofencesParametersSchema', () => {
  it('should validate list by IDs', () => {
    const params = {
      geofence_ids: ['geo_123', 'geo_456'],
    };

    const result = GetGeofencesParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should validate with bounding box', () => {
    const params = {
      geofence_ids: ['geo_123'],
      box_limited: {
        south: 48.8,
        west: 2.3,
        north: 48.9,
        east: 2.4,
      },
    };

    const result = GetGeofencesParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should validate with proximity area', () => {
    const params = {
      geofence_ids: ['geo_123'],
      proximity_area: {
        reference_point: { coordinates: { longitude: 2.3522, latitude: 48.8566 } },
        distance: 5000,
        limit: 10,
      },
    };

    const result = GetGeofencesParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should reject empty geofence_ids array', () => {
    const params = {
      geofence_ids: [],
    };

    const result = GetGeofencesParametersSchema.safeParse(params);
    expect(result.success).toBe(false);
  });
});

describe('UpdateGeofenceParametersSchema', () => {
  it('should validate geofence update', () => {
    const params = {
      geofence_id: 'geo_123',
      name: 'Updated Name',
      keywords: ['updated', 'keywords'],
    };

    const result = UpdateGeofenceParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should reject missing geofence_id', () => {
    const params = {
      name: 'Updated Name',
    };

    const result = UpdateGeofenceParametersSchema.safeParse(params);
    expect(result.success).toBe(false);
  });
});

describe('DeleteGeofenceParametersSchema', () => {
  it('should validate geofence deletion', () => {
    const params = {
      geofence_ids: ['geo_123', 'geo_456'],
    };

    const result = DeleteGeofenceParametersSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should reject empty array', () => {
    const params = {
      geofence_ids: [],
    };

    const result = DeleteGeofenceParametersSchema.safeParse(params);
    expect(result.success).toBe(false);
  });
});

describe('CheckPointsInGeofencesSchema', () => {
  it('should validate point check with coordinates', () => {
    const params = {
      geofence_ids: ['geo_123'],
      points: [{ coordinates: { longitude: 2.3522, latitude: 48.8566 } }],
    };

    const result = CheckPointsInGeofencesSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should validate point check with location', () => {
    const params = {
      geofence_ids: ['geo_123'],
      points: [
        {
          location: {
            text: 'Eiffel Tower',
            target: 'pois',
            reference_location: { location_text: 'Paris' },
            poi_categories: ['sightseeing'],
          },
        },
      ],
    };

    const result = CheckPointsInGeofencesSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should reject missing points', () => {
    const params = {
      geofence_ids: ['geo_123'],
      points: [],
    };

    const result = CheckPointsInGeofencesSchema.safeParse(params);
    expect(result.success).toBe(false);
  });
});
