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
  GeofenceManagerToolSchema,
  fromRestGeofenceParameters,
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

describe('Geofence tool parameters: read, update and delete', () => {
  const parse = (operation: string, parameters: unknown) =>
    GeofenceManagerToolSchema.safeParse({ operation, parameters });

  it('keeps the fields of an update, geometry included', () => {
    const parameters = {
      geofence_id: 'gf-1',
      name: 'Depot',
      properties: { owner: 'ops' },
      geojson_type: 'rectangle',
      geojson_area: { bbox: { north: 46, south: 45, east: 26, west: 25 } },
    };

    expect(parse('update', parameters).data?.parameters).toEqual(parameters);
  });

  it('accepts a read by keywords with paging and refuses a read without any filter', () => {
    const read = { keywords: ['warehouse'], page: 2, per_page: 100 };

    expect(parse('read', read).data?.parameters).toEqual(read);
    expect(GetGeofencesParametersSchema.safeParse({}).success).toBe(false);
    expect(GetGeofencesParametersSchema.safeParse({ per_page: 1001, keywords: ['a'] }).success).toBe(false);
  });

  it('accepts a delete by keywords and refuses a delete without IDs or keywords', () => {
    expect(parse('delete', { keywords: ['deprecated'] }).data?.parameters).toEqual({ keywords: ['deprecated'] });
    expect(DeleteGeofenceParametersSchema.safeParse({}).success).toBe(false);
  });
});

describe('Geofence parameters with the REST API field names', () => {
  const parse = (operation: string, parameters: unknown) =>
    GeofenceManagerToolSchema.safeParse({ operation, parameters });

  it('accepts a create call written as the REST API documents it (the reported failure)', () => {
    const result = parse('create', {
      geofences: [
        {
          p_id: 'warehouse_main_st_west_chicago',
          p_type: 'circle',
          p_name: 'Warehouse - 123 Main Street, West Chicago',
          p_keywords: ['warehouse'],
          p_properties: { address: '123 Main Street, West Chicago, IL 60185', radius_m: 500 },
          p_geojson: {
            type: 'Circle',
            coordinates: [
              [
                [-88.203982, 41.884171],
                [500, 500],
              ],
            ],
          },
        },
      ],
    });

    expect(result.success).toBe(true);
    expect(result.data?.parameters).toEqual({
      geofences: [
        {
          id: 'warehouse_main_st_west_chicago',
          name: 'Warehouse - 123 Main Street, West Chicago',
          keywords: ['warehouse'],
          properties: { address: '123 Main Street, West Chicago, IL 60185', radius_m: 500 },
          geojson_type: 'circle',
          geojson_area: {
            circle: { center: { coordinates: { longitude: -88.203982, latitude: 41.884171 } }, radius: 500 },
          },
        },
      ],
    });
  });

  it('converts rectangles and polygons, taking the type from p_geojson when p_type is missing', () => {
    const converted = fromRestGeofenceParameters({
      geofences: [
        {
          p_geojson: {
            type: 'Rectangle',
            coordinates: [
              [
                [25.6, 45.65],
                [25.61, 45.66],
              ],
            ],
          },
        },
        {
          p_type: 'polygon',
          p_geojson: {
            type: 'Polygon',
            coordinates: [
              [
                [1, 2],
                [3, 4],
                [5, 6],
              ],
            ],
          },
        },
        'not an object',
      ],
    });

    expect(converted).toEqual({
      geofences: [
        { geojson_type: 'rectangle', geojson_area: { bbox: { west: 25.6, south: 45.65, east: 25.61, north: 45.66 } } },
        {
          geojson_type: 'polygon',
          geojson_area: {
            polygon: [
              [1, 2],
              [3, 4],
              [5, 6],
            ],
          },
        },
        'not an object',
      ],
    });
  });

  it('translates the REST names of update, read and delete', () => {
    expect(
      parse('update', {
        p_id: 'gf-1',
        p_name: 'Depot',
        p_type: 'circle',
        p_geojson: {
          type: 'circle',
          coordinates: [
            [
              [25.6, 45.65],
              [300, 300],
            ],
          ],
        },
      }).data?.parameters
    ).toEqual({
      geofence_id: 'gf-1',
      name: 'Depot',
      geojson_type: 'circle',
      geojson_area: { circle: { center: { coordinates: { longitude: 25.6, latitude: 45.65 } }, radius: 300 } },
    });
    expect(parse('read', { p_keywords: ['warehouse'], p_page_no: 2, p_entries_per_page: 10 }).data?.parameters).toEqual(
      {
        keywords: ['warehouse'],
        page: 2,
        per_page: 10,
      }
    );
    expect(parse('delete', { p_ids: ['gf-1'] }).data?.parameters).toEqual({ geofence_ids: ['gf-1'] });
  });

  it("keeps the tool's own fields when both forms are given, and leaves its own form untouched", () => {
    const own = {
      geofences: [{ id: 'a', geojson_type: 'circle', geojson_area: { circle: { center: {}, radius: 5 } } }],
    };

    expect(fromRestGeofenceParameters(own)).toEqual(own);
    expect(fromRestGeofenceParameters({ geofence_ids: ['mine'], p_ids: ['rest'], p_geofence_ids: ['other'] })).toEqual({
      geofence_ids: ['mine'],
    });
    expect(
      fromRestGeofenceParameters({
        geofences: [{ geojson_type: 'Polygon', geojson_area: { polygon: [] }, p_geojson: { coordinates: [[[1, 2]]] } }],
      })
    ).toEqual({ geofences: [{ geojson_type: 'polygon', geojson_area: { polygon: [] } }] });
  });

  it('leaves what it cannot convert for the validation to report', () => {
    expect(fromRestGeofenceParameters(undefined)).toBeUndefined();
    expect(fromRestGeofenceParameters([1])).toEqual([1]);
    expect(fromRestGeofenceParameters({ p_type: 'circle', p_geojson: { coordinates: 'x' } })).toEqual({
      geojson_type: 'circle',
    });
    expect(fromRestGeofenceParameters({ p_type: 'circle', p_geojson: { coordinates: [[[1, 2]]] } })).toEqual({
      geojson_type: 'circle',
    });
    expect(
      fromRestGeofenceParameters({
        p_type: 'hexagon',
        p_geojson: {
          coordinates: [
            [
              [1, 2],
              [3, 4],
            ],
          ],
        },
      })
    ).toEqual({
      geojson_type: 'hexagon',
    });
    expect(fromRestGeofenceParameters({ p_geojson: 'x', p_type: 5 })).toEqual({});
    expect(parse('create', { geofences: [{ p_type: 'circle', p_geojson: { coordinates: 'x' } }] }).success).toBe(false);
  });
});
