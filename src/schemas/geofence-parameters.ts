/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { GeofenceOperation, GeofenceFormat } from '../types/enums.js';
import { BoundingBoxAreaSchema, CircleAreaSchema } from './reverse-geocode-parameters.js';
import { WaypointLocationSchema } from './waypoints-parameters.js';
import { GEOFENCE_DEFAULTS, POLYGON_DEFAULTS } from '../config/constants.js';

/**
 * Inside area schema for reverse geocoding
 */
export const GeojsonArea = z
  .object({
    polygon: z
      .array(z.array(z.number()))
      .min(POLYGON_DEFAULTS.MIN_POINTS, 'A polygon must have at least 3 points')
      .optional()
      .describe(
        'Polygon vertices as an ordered array of [longitude, latitude] pairs. Minimum 3 points. ' +
          'Set when `geojson_type` is "polygon".'
      ),

    circle: CircleAreaSchema.optional().describe(
      'Circular geofence defined by `center` and `radius` (METERS). Set when `geojson_type` is "circle".'
    ),

    bbox: BoundingBoxAreaSchema.optional().describe(
      'Axis-aligned rectangular geofence defined by north/south/east/west bounds. ' +
        'Set when `geojson_type` is "rectangle".'
    ),
  })
  .refine((data) => data.polygon !== undefined || data.circle !== undefined || data.bbox !== undefined, {
    message: 'At least one area type (polygon, circle, bbox) must be provided',
    path: ['polygon', 'circle', 'bbox'],
  });

/**
 * Create geofence request parameters
 */
export const CreateGeofenceParametersSchema = z.object({
  geofences: z.array(
    z.object({
      id: z
        .string()
        .optional()
        .describe(
          'Caller-supplied unique identifier for the geofence. ' +
            'When omitted, the server generates a UUID. Provide only when you need a stable, predictable ID.'
        ),

      name: z
        .string()
        .optional()
        .describe('Human-readable label shown to users (e.g. "Warehouse A perimeter"). Recommended for traceability.'),

      keywords: z
        .array(z.string())
        .optional()
        .describe(
          'Free-form tags used to filter and search geofences later (e.g. ["delivery_zone", "tier_1"]). ' +
            'Lowercase, no spaces is conventional.'
        ),

      properties: z
        .record(z.string(), z.any())
        .optional()
        .describe(
          'Arbitrary key/value metadata attached to the geofence. ' +
            'Use for app-specific data (owner, color, capacity, etc.). Values may be any JSON-serializable type.'
        ),

      geojson_type: GeofenceFormat.describe(
        'Geofence shape. Exactly one of: ' +
          '"polygon" (set `geojson_area.polygon`), ' +
          '"circle" (set `geojson_area.circle`), ' +
          '"rectangle" (set `geojson_area.bbox`).'
      ),

      geojson_area: GeojsonArea.describe(
        'Geometry of the geofence. Must contain exactly the field that matches `geojson_type`: ' +
          '"polygon": `polygon`, "circle": `circle`, "rectangle": `bbox`.'
      ),
    })
  ),
});

/**
 * Geofence by IDs parameter used for searching or deleting geofences
 */
export const DeleteGeofenceParametersSchema = z.object({
  geofence_ids: z
    .array(z.string().min(GEOFENCE_DEFAULTS.MIN_GEOFENCE_COUNT))
    .min(GEOFENCE_DEFAULTS.MIN_GEOFENCE_COUNT, 'At least one Geofence ID is required')
    .describe(
      'Geofence IDs to delete. At least one ID required. Each ID must be the exact string returned at create time.'
    ),
});

/**
 * Update geofence request parameters (all fields optional except ID)
 */
export const UpdateGeofenceParametersSchema = z.object({
  geofence_id: z
    .string()
    .describe('Exact ID of the geofence to modify. REQUIRED. The geometry/shape cannot be changed - only metadata.'),

  name: z.string().optional().describe('New human-readable name. Omit to keep the existing name.'),

  keywords: z
    .array(z.string())
    .optional()
    .describe('Full replacement set of tags. Omit to keep existing keywords. Pass [] to clear all keywords.'),
});

/**
 * Check if specific coordinates fall within geofences
 */
export const CheckPointsInGeofencesSchema = z.object({
  geofence_ids: z
    .array(z.string().min(GEOFENCE_DEFAULTS.MIN_GEOFENCE_COUNT))
    .min(GEOFENCE_DEFAULTS.MIN_GEOFENCE_COUNT, 'At least one Geofence ID is required')
    .describe('IDs of the geofences to test the points against. At least one ID required.'),

  points: z
    .array(WaypointLocationSchema)
    .min(GEOFENCE_DEFAULTS.MIN_LOCATION_COUNT, 'At least one location is required')
    .describe(
      'Points to test for containment. At least one required. ' +
        'Each point uses `coordinates` (preferred) or `location` to resolve from text. ' +
        'Each point is checked against every geofence in `geofence_ids`.'
    ),
});

/**
 * Get proximity geofences parameters
 */
const ProximityGeofencesSchema = z.object({
  reference_point: WaypointLocationSchema.describe(
    'Anchor point from which proximity is measured. ' +
      'Provide `coordinates` (preferred) or `location` to resolve from text.'
  ),

  distance: z
    .number()
    .positive('Distance must be positive')
    .default(GEOFENCE_DEFAULTS.PROXIMITY_DISTANCE_METERS)
    .describe(
      'Search radius in METERS around `reference_point`. Must be positive. ' +
        'Default 1000 m. Geofences with any part inside this radius are returned.'
    ),

  limit: z
    .number()
    .positive('Limit must be a positive integer')
    .default(GEOFENCE_DEFAULTS.PROXIMITY_LIMIT)
    .describe('Maximum number of nearby geofences to return, nearest first. Positive integer. Default 10.'),
});

export const GetGeofencesParametersSchema = z.object({
  geofence_ids: z
    .array(z.string().min(GEOFENCE_DEFAULTS.MIN_GEOFENCE_COUNT))
    .min(GEOFENCE_DEFAULTS.MIN_GEOFENCE_COUNT, 'At least one Geofence ID is required')
    .describe(
      'IDs of geofences to fetch. At least one ID required. ' +
        'When combined with `proximity_area`/`box_limited`, the result is the INTERSECTION (must be in the ID list AND match the area filter).'
    ),

  proximity_area: ProximityGeofencesSchema.optional().describe(
    'Restrict results to geofences within `distance` meters of a reference point. ' +
      'Use for "nearby geofences" queries. Mutually exclusive with `box_limited` in practice.'
  ),

  box_limited: BoundingBoxAreaSchema.optional().describe(
    'Restrict results to geofences intersecting a rectangular area (north/south/east/west bounds). ' +
      'Use for map-viewport queries. Mutually exclusive with `proximity_area` in practice.'
  ),
});

/**
 * Unified geofence tool schema supporting all operations
 */
export const GeofenceToolSchema = z.object({
  operation: GeofenceOperation.describe(
    'Geofence operation to perform. Exactly one of: ' +
      '"create": define new geofence(s); use CreateGeofenceParametersSchema. ' +
      '"read": fetch existing geofences by ID or area; use GetGeofencesParametersSchema. ' +
      '"update": modify metadata of an existing geofence; use UpdateGeofenceParametersSchema. ' +
      '"delete": remove geofence(s) by ID; use DeleteGeofenceParametersSchema. ' +
      '"check_point": test whether one or more points lie inside the given geofence(s); use CheckPointsInGeofencesSchema.'
  ),
  parameters: z
    .union([
      CheckPointsInGeofencesSchema,
      CreateGeofenceParametersSchema,
      GetGeofencesParametersSchema,
      UpdateGeofenceParametersSchema,
      DeleteGeofenceParametersSchema,
    ])
    .optional()
    .describe(
      'Operation-specific parameters. MUST match `operation`: ' +
        '"create": CreateGeofenceParametersSchema; "read": GetGeofencesParametersSchema; ' +
        '"update": UpdateGeofenceParametersSchema; "delete": DeleteGeofenceParametersSchema; ' +
        '"check_point": CheckPointsInGeofencesSchema.'
    ),
});

/**
 * Geofence response object
 */
export interface GeofenceIdsResponse {
  geofence_ids: {
    id: string;
    error: string;
  }[];
}

/**
 * Check point response
 */
export interface CheckPointResponse {
  geofence_id: string;
  locations: {
    inside: boolean;
    coordinates: [number, number];
    distance_m?: number;
  }[];
}

export interface CheckGeofencesAPIResponse {
  checked_geofences: CheckPointResponse[];
}

/**
 * GeoJSON Feature representation of a geofence
 * Used for exporting geofences in standard GeoJSON format
 */
export interface GeofenceFeature {
  id: string;
  name: string;
  type: 'Feature';
  geometry: {
    type: 'Polygon' | 'Circle' | 'Rectangle';
    coordinates: number[][][];
  };
  keywords?: string[];
  created_at?: number;
  properties?: Record<string, string | number | boolean | Array<string | number | boolean>>;
  updated_at?: number;
  type_geofence: 'polygon' | 'circle' | 'rectangle';
  rectangle_max_xy?: [number, number];
  rectangle_min_xy?: [number, number];
  circle_center?: [number, number];
  circle_radius?: number;
}

export interface GeofenceFeatureAPIResponse {
  features: GeofenceFeature[];
}

export interface GeofenceBoxFeaturesAPIResponse {
  data: {
    type: string;
    features: GeofenceFeature[];
  };
}

/**
 * GeoJSON ProximityAreas configuration for geofences in proximity response
 * Used for representing geofences that are within a certain distance of a point,
 * including whether the point is inside the geofence and the distance to the geofence border.
 */
export interface GeofenceProximityAreas {
  id: string;
  name: string;
  contains_point: boolean;
  distance_to_border: number;
}

/**
 * TypeScript types derived from Zod schemas (inputs only)
 */
export type CreateGeofenceParameters = z.infer<typeof CreateGeofenceParametersSchema>;
export type GetGeofencesParameters = z.infer<typeof GetGeofencesParametersSchema>;
export type UpdateGeofenceParameters = z.infer<typeof UpdateGeofenceParametersSchema>;
export type DeleteGeofenceParameters = z.infer<typeof DeleteGeofenceParametersSchema>;
export type CheckPointsInGeofencesParameters = z.infer<typeof CheckPointsInGeofencesSchema>;
export type ProximityGeofencesParameters = z.infer<typeof ProximityGeofencesSchema>;
