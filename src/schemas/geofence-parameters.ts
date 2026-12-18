/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { GeofenceOperation, GeofenceFormat } from '../types/enums.js';
import { BoundingBoxAreaSchema, CircleAreaSchema } from './reverse-geocode-parameters.js';
import { WaypointLocationSchema } from './waypoints-parameters.js';
import { GEOFENCE_DEFAULTS, INPUT_LIMITS, POLYGON_DEFAULTS } from '../config/constants.js';

/**
 * Inside area schema for reverse geocoding
 */
export const GeojsonArea = z
  .object({
    polygon: z
      .array(z.array(z.number()))
      .min(POLYGON_DEFAULTS.MIN_POINTS, 'A polygon must have at least 3 points')
      .max(INPUT_LIMITS.MAX_SHAPE_POINTS)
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
    error: 'At least one area type (polygon, circle, bbox) must be provided',
    path: ['polygon', 'circle', 'bbox'],
  });

/**
 * A scalar value of a geofence's free-form `properties`.
 *
 * Each branch carries a description so the JSON Schema keeps one `type` per `anyOf` branch;
 * a bare union of primitives is emitted as `"type": [...]`, which single-type dialects
 * (e.g. the OpenAPI subset of Gemini function declarations) reject.
 */
const GeofencePropertyScalarSchema = z.union([
  z.string().describe('Text value'),
  z.number().describe('Numeric value'),
  z.boolean().describe('Boolean value'),
]);

/** A value of a geofence's free-form `properties`: a scalar or a list of scalars. */
const GeofencePropertyValueSchema = z.union([
  GeofencePropertyScalarSchema,
  z.array(GeofencePropertyScalarSchema).describe('List of values'),
]);

/** Free-form key/value metadata attached to a geofence. */
export const GeofencePropertiesSchema = z.record(z.string(), GeofencePropertyValueSchema);

/**
 * Create geofence request parameters
 */
export const CreateGeofenceParametersSchema = z.object({
  geofences: z
    .array(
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
          .describe(
            'Human-readable label shown to users (e.g. "Warehouse A perimeter"). Recommended for traceability.'
          ),

        keywords: z
          .array(z.string())
          .max(INPUT_LIMITS.MAX_KEYWORDS)
          .optional()
          .describe(
            'Free-form tags used to filter and search geofences later (e.g. ["delivery_zone", "tier_1"]). ' +
              'Lowercase, no spaces is conventional.'
          ),

        properties: GeofencePropertiesSchema.optional().describe(
          'Arbitrary key/value metadata attached to the geofence. ' +
            'Use for app-specific data (owner, color, capacity, etc.). ' +
            'Values are strings, numbers, booleans, or arrays of those.'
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
    )
    .max(INPUT_LIMITS.MAX_GEOFENCES_PER_CALL),
});

/**
 * Geofence by IDs parameter used for searching or deleting geofences
 */
export const DeleteGeofenceParametersSchema = z
  .object({
    geofence_ids: z
      .array(z.string().min(GEOFENCE_DEFAULTS.MIN_GEOFENCE_COUNT))
      .min(GEOFENCE_DEFAULTS.MIN_GEOFENCE_COUNT, 'At least one Geofence ID is required')
      .max(INPUT_LIMITS.MAX_GEOFENCE_IDS)
      .optional()
      .describe(
        'Geofence IDs to delete, each the exact string returned at create time. ' +
          'Give `geofence_ids`, `keywords`, or both; at least one of them is REQUIRED.'
      ),

    keywords: z
      .array(z.string().min(1))
      .min(1, 'At least one keyword is required')
      .max(INPUT_LIMITS.MAX_KEYWORDS)
      .optional()
      .describe(
        'Delete EVERY geofence tagged with one of these keywords. This can remove many geofences at once and ' +
          'cannot be undone: confirm with the user first, and prefer `geofence_ids` when the IDs are known.'
      ),
  })
  .refine((p) => Boolean(p.geofence_ids || p.keywords), {
    error: 'Give geofence_ids or keywords to delete geofences',
  });

/**
 * Update geofence request parameters (all fields optional except ID)
 */
export const UpdateGeofenceParametersSchema = z.object({
  geofence_id: z.string().describe('Exact ID of the geofence to modify. REQUIRED. Only the fields given are changed.'),

  name: z.string().optional().describe('New human-readable name. Omit to keep the existing name.'),

  keywords: z
    .array(z.string())
    .max(INPUT_LIMITS.MAX_KEYWORDS)
    .optional()
    .describe('Full replacement set of tags. Omit to keep existing keywords. Pass [] to clear all keywords.'),

  properties: GeofencePropertiesSchema.optional().describe(
    'Full replacement of the key/value metadata. Omit to keep the existing properties.'
  ),

  geojson_type: GeofenceFormat.optional().describe(
    'New shape of the geofence: "polygon", "circle" or "rectangle". Give it together with `geojson_area` ' +
      'to change the geometry; omit both to keep the geometry.'
  ),

  geojson_area: GeojsonArea.optional().describe(
    'New geometry, with the field that matches `geojson_type`: "polygon": `polygon`, "circle": `circle`, ' +
      '"rectangle": `bbox`. REQUIRED with `geojson_type`.'
  ),
});

/**
 * Check if specific coordinates fall within geofences
 */
export const CheckPointsInGeofencesSchema = z.object({
  geofence_ids: z
    .array(z.string().min(GEOFENCE_DEFAULTS.MIN_GEOFENCE_COUNT))
    .min(GEOFENCE_DEFAULTS.MIN_GEOFENCE_COUNT, 'At least one Geofence ID is required')
    .max(INPUT_LIMITS.MAX_GEOFENCE_IDS)
    .describe('IDs of the geofences to test the points against. At least one ID required.'),

  points: z
    .array(WaypointLocationSchema)
    .min(GEOFENCE_DEFAULTS.MIN_LOCATION_COUNT, 'At least one location is required')
    .max(INPUT_LIMITS.MAX_CHECK_POINTS)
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

export const GetGeofencesParametersSchema = z
  .object({
    geofence_ids: z
      .array(z.string().min(GEOFENCE_DEFAULTS.MIN_GEOFENCE_COUNT))
      .min(GEOFENCE_DEFAULTS.MIN_GEOFENCE_COUNT, 'At least one Geofence ID is required')
      .max(INPUT_LIMITS.MAX_GEOFENCE_IDS)
      .optional()
      .describe(
        'IDs of geofences to fetch. Give at least one of `geofence_ids`, `keywords`, `box_limited` or ' +
          '`proximity_area`. Combined with the other filters, the result is the INTERSECTION (in the ID list ' +
          'AND matching the filter).'
      ),

    keywords: z
      .array(z.string().min(1))
      .min(1, 'At least one keyword is required')
      .max(INPUT_LIMITS.MAX_KEYWORDS)
      .optional()
      .describe(
        'Find geofences tagged with these keywords (e.g. ["warehouse"]). Can be combined with `box_limited` ' +
          '(keywords inside an area) or `proximity_area` (keywords near a point). Results are paged.'
      ),

    page: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe('Page of a keyword or box search to return, starting at 1 (default 1). See `page` in the result.'),

    per_page: z
      .number()
      .int()
      .min(1)
      .max(GEOFENCE_DEFAULTS.MAX_ENTRIES_PER_PAGE)
      .optional()
      .describe('Geofences per page of a keyword or box search, 1-1000 (API default 1000).'),

    proximity_area: ProximityGeofencesSchema.optional().describe(
      'Restrict results to geofences within `distance` meters of a reference point. ' +
        'Use for "nearby geofences" queries. Mutually exclusive with `box_limited` in practice.'
    ),

    box_limited: BoundingBoxAreaSchema.optional().describe(
      'Restrict results to geofences intersecting a rectangular area (north/south/east/west bounds). ' +
        'Use for map-viewport queries. Mutually exclusive with `proximity_area` in practice.'
    ),
  })
  // Without a filter there is nothing to read; it also keeps this schema from accepting any
  // object when it is one branch of a union (the geofence_manager tool, the map overlays).
  .refine((p) => Boolean(p.geofence_ids || p.keywords || p.box_limited || p.proximity_area), {
    error: 'Give at least one of geofence_ids, keywords, box_limited or proximity_area',
  });

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** REST API field names and the tool's own name for each: inside a geofence, and at the top level. */
const REST_GEOFENCE_FIELDS: Json = { p_id: 'id', p_name: 'name', p_keywords: 'keywords', p_properties: 'properties' };
const REST_PARAMETER_FIELDS: Json = {
  p_ids: 'geofence_ids',
  p_geofence_ids: 'geofence_ids',
  p_id: 'geofence_id',
  p_name: 'name',
  p_keywords: 'keywords',
  p_properties: 'properties',
  p_page_no: 'page',
  p_entries_per_page: 'per_page',
};

/**
 * Converts the `coordinates` of a REST `p_geojson` to the tool's `geojson_area`:
 * a circle is `[[[lon, lat], [radius, radius]]]`, a rectangle `[[[west, south], [east, north]]]`,
 * a polygon `[[[lon, lat], ...]]`.
 */
function restArea(type: unknown, coordinates: unknown): Json | undefined {
  const ring = Array.isArray(coordinates) ? coordinates[0] : undefined;
  if (!Array.isArray(ring)) return undefined;
  if (type === 'polygon') return { polygon: ring };
  const [a, b] = ring;
  if (!Array.isArray(a) || !Array.isArray(b)) return undefined;
  if (type === 'circle')
    return { circle: { center: { coordinates: { longitude: a[0], latitude: a[1] } }, radius: b[0] } };
  if (type === 'rectangle') return { bbox: { west: a[0], south: a[1], east: b[0], north: b[1] } };
  return undefined;
}

/** Renames the REST fields of one object and converts its `p_type` / `p_geojson`; the tool's own fields win. */
function fromRestFields(input: Json, names: Json): Json {
  const { p_type: restType, p_geojson: restGeometry, ...fields } = input;
  const output: Json = {};
  for (const [key, value] of Object.entries(fields)) {
    if (!(key in names)) output[key] = value;
  }
  for (const [key, value] of Object.entries(fields)) {
    const name = names[key] as string | undefined;
    if (name && !(name in output)) output[name] = value;
  }

  const type = output.geojson_type ?? restType ?? (isObject(restGeometry) ? restGeometry.type : undefined);
  if (typeof type === 'string') output.geojson_type = type.toLowerCase();
  if (output.geojson_area === undefined && isObject(restGeometry)) {
    const area = restArea(output.geojson_type, restGeometry.coordinates);
    if (area) output.geojson_area = area;
  }
  return output;
}

/**
 * Accepts geofence parameters written with the REST API's field names.
 *
 * Models that have read the Geofences API docs send `p_id`, `p_type`, `p_geojson`, `p_ids`
 * and so on. They are translated to the tool's own fields (`id`, `geojson_type`,
 * `geojson_area`, `geofence_ids`, ...) before validation, so such a call works instead of
 * failing with "Invalid input at parameters". The tool's own fields win when both are given,
 * and input already in the tool's form passes through unchanged.
 *
 * @param parameters - The `parameters` of a geofence call, in either form
 * @returns The parameters with the tool's field names
 */
export function fromRestGeofenceParameters(parameters: unknown): unknown {
  if (!isObject(parameters)) return parameters;
  const output = fromRestFields(parameters, REST_PARAMETER_FIELDS);
  if (Array.isArray(output.geofences)) {
    output.geofences = output.geofences.map((geofence) =>
      isObject(geofence) ? fromRestFields(geofence, REST_GEOFENCE_FIELDS) : geofence
    );
  }
  return output;
}

/**
 * Unified geofence_manager tool schema supporting all operations
 */
export const GeofenceManagerToolSchema = z.object({
  operation: GeofenceOperation.describe(
    'Geofence operation to perform. Exactly one of: ' +
      '"create": define new geofence(s); use CreateGeofenceParametersSchema. ' +
      '"read": fetch existing geofences by ID, keywords or area; use GetGeofencesParametersSchema. ' +
      '"update": modify the name, keywords, properties or geometry of a geofence; use UpdateGeofenceParametersSchema. ' +
      '"delete": remove geofence(s) by ID or by keywords; use DeleteGeofenceParametersSchema. ' +
      '"check_point": test whether one or more points lie inside the given geofence(s); use CheckPointsInGeofencesSchema.'
  ),
  parameters: z
    // The REST API's field names (p_id, p_geojson, ...) are translated first; the published
    // schema is unchanged.
    .preprocess(
      fromRestGeofenceParameters,
      z
        // Order matters: the first schema that accepts the input wins and drops the other keys.
        // The read schema has only optional fields, so it accepts anything: it must come after
        // the schemas with required fields (and delete uses a subset of its keys).
        .union([
          CheckPointsInGeofencesSchema,
          CreateGeofenceParametersSchema,
          UpdateGeofenceParametersSchema,
          GetGeofencesParametersSchema,
          DeleteGeofenceParametersSchema,
        ])
    )
    .optional()
    .describe(
      'Operation-specific parameters. MUST match `operation`: ' +
        '"create": CreateGeofenceParametersSchema; "read": GetGeofencesParametersSchema; ' +
        '"update": UpdateGeofenceParametersSchema; "delete": DeleteGeofenceParametersSchema; ' +
        '"check_point": CheckPointsInGeofencesSchema.'
    ),
});

/** A [longitude, latitude] pair as the geofence API returns it. */
const LonLatSchema = z.array(z.number()).length(2) as unknown as z.ZodType<[number, number]>;

/**
 * A stored geofence as a GeoJSON Feature. Circles and rectangles also come with a polygon
 * `geometry`, plus their own center/radius or corner fields.
 */
export const GeofenceFeatureSchema = z.object({
  id: z.string().describe('Geofence ID'),
  name: z.string().describe('Geofence name'),
  type: z.literal('Feature').describe("GeoJSON object type, always 'Feature'"),
  geometry: z
    .object({
      type: z.string().describe("GeoJSON geometry type, 'Polygon'"),
      coordinates: z.array(z.array(z.array(z.number()))).describe('Polygon rings of [longitude, latitude] points'),
    })
    .describe('Outline of the geofence'),
  type_geofence: z.enum(['polygon', 'circle', 'rectangle']).describe('Shape the geofence was created with'),
  keywords: z.array(z.string()).optional().describe('Tags of the geofence'),
  properties: GeofencePropertiesSchema.optional().describe('Metadata of the geofence'),
  created_at: z.number().optional().describe('Creation time, Unix timestamp'),
  updated_at: z.number().optional().describe('Last update time, Unix timestamp'),
  rectangle_min_xy: LonLatSchema.optional().describe('Rectangles: south-west corner [longitude, latitude]'),
  rectangle_max_xy: LonLatSchema.optional().describe('Rectangles: north-east corner [longitude, latitude]'),
  circle_center: LonLatSchema.optional().describe('Circles: center [longitude, latitude]'),
  circle_radius: z.number().optional().describe('Circles: radius in meters'),
});

/** A geofence near a reference point (read with `proximity_area`). */
export const GeofenceProximityAreaSchema = z.object({
  id: z.string().describe('Geofence ID'),
  name: z.string().describe('Geofence name'),
  contains_point: z.boolean().describe('True when the reference point is inside the geofence'),
  distance_to_border: z
    .number()
    .describe('Distance from the reference point to the geofence border, in meters: positive inside, negative outside'),
});

/** Result of checking points against one geofence. */
export const CheckPointResponseSchema = z.object({
  geofence_id: z.string().describe('Geofence ID'),
  locations: z
    .array(
      z.object({
        index: z.number().optional().describe('Position of the point in the `points` given, starting at 0'),
        inside: z.boolean().describe('True when the point is inside the geofence'),
        coordinates: LonLatSchema.optional().describe('The checked point [longitude, latitude], when returned'),
        distance_m: z.number().optional().describe('Distance to the geofence border, in meters'),
      })
    )
    .describe('One entry per checked point'),
});

/** Paging of a keyword or box search. */
export const GeofencePageSchema = z.object({
  total_entries: z.number().optional().describe('Geofences matching the search, before any ID filter'),
  offset_entries: z.number().optional().describe('Entries before this page'),
  total_pages: z.number().optional().describe('Number of pages'),
  page_no: z.number().optional().describe('This page, starting at 1'),
  entries_per_page: z.number().optional().describe('Page size'),
  has_more: z.boolean().optional().describe('True when another page follows'),
});

/**
 * Structured output of the geofence_manager tool.
 *
 * One shape covers every operation: `success` is always present and the other fields depend
 * on the operation.
 */
export const GeofenceManagerToolOutputSchema = z.object({
  success: z.boolean().describe('True when the operation completed'),
  message: z.string().optional().describe('Outcome of the operation in plain words'),
  geofence_ids: z.array(z.string()).optional().describe('create: IDs of the created geofences'),
  geofence_id: z.string().optional().describe('update: ID of the updated geofence'),
  geofences: z
    .array(z.union([GeofenceFeatureSchema, GeofenceProximityAreaSchema]))
    .optional()
    .describe('read: the matching geofences; with `proximity_area`, their distance to the reference point instead'),
  count: z.number().optional().describe('read: number of geofences returned'),
  page: GeofencePageSchema.optional().describe('read by keywords or box: which page this is and whether more follow'),
  deleted_ids: z.array(z.string()).optional().describe('delete: IDs of the geofences that were removed'),
  not_found: z
    .array(z.string())
    .optional()
    .describe('read, delete, check_point: the `geofence_ids` asked for that are not in the answer (unknown IDs)'),
  result: z
    .union([z.array(CheckPointResponseSchema), z.object({ success: z.boolean(), message: z.string() })])
    .optional()
    .describe('check_point: one entry per geofence; delete: confirmation of the removal'),
});

export type GeofenceFeature = z.infer<typeof GeofenceFeatureSchema>;
export type GeofenceProximityAreas = z.infer<typeof GeofenceProximityAreaSchema>;
export type CheckPointResponse = z.infer<typeof CheckPointResponseSchema>;
export type GeofencePage = z.infer<typeof GeofencePageSchema>;

/**
 * Geofence response object
 */
export interface GeofenceIdsResponse {
  geofence_ids: {
    id: string;
    error: string;
  }[];
}

export interface CheckGeofencesAPIResponse {
  checked_geofences: CheckPointResponse[];
}

export interface GeofenceFeatureAPIResponse {
  features: GeofenceFeature[];
}

export interface GeofenceBoxFeaturesAPIResponse {
  data: {
    type: string;
    features: GeofenceFeature[];
  };
  page?: GeofencePage;
}

/** The geofences of a read, with the paging of a keyword or box search. */
export interface GeofenceSearchResult {
  geofences: GeofenceFeature[] | GeofenceProximityAreas[];
  page?: GeofencePage;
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
