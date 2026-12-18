/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { CoordinatesSchema, WaypointLocationSchema } from './waypoints-parameters.js';
import { RoutingParametersSchema } from './routing-parameters.js';
import { IsochroneParametersSchema } from './isochrone-parameters.js';
import { RoundTripParametersSchema } from './round-trip-parameters.js';
import { SearchParametersSchema } from './search-parameters.js';
import { GetGeofencesParametersSchema } from './geofence-parameters.js';
import { InteractiveMapDisplayType } from '../types/enums.js';
import { INPUT_LIMITS } from '../config/constants.js';
import { stripDescriptions } from '../utils/strip-descriptions.js';

/**
 * Location-only display parameters (default behavior).
 * Shows a single reference location with optional label marker.
 */
export const LocationDisplayParametersSchema = z.object({
  referenceLocation: WaypointLocationSchema.describe(
    'Point to display on the interactive map. Provide `coordinates` (preferred) or `location` to resolve from text.'
  ),
  label: z
    .string()
    .optional()
    .describe('Optional text label shown next to the center marker (e.g. the place name). Omit for an unlabeled pin.'),
});

/**
 * Raw coordinate-path display parameters.
 * Draws a user-supplied polyline (ordered list of points) directly on the map,
 * without any routing/API resolution. Useful for rendering a pre-computed track,
 * GPS trace, or any custom line.
 */
export const PathDisplayParametersSchema = z.object({
  coordinates: z
    // A fixed-length number array, not z.tuple: a tuple serialises to the array form of
    // JSON Schema `items`, which draft 2020-12 clients (e.g. the Anthropic API) reject,
    // dropping the whole tool. The range check lives in a refinement instead.
    .array(
      z
        .array(z.number())
        .length(2)
        .refine(([lon, lat]) => lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90, {
          error: 'Each point must be [longitude in -180..180, latitude in -90..90]',
        })
    )
    .min(2)
    .max(INPUT_LIMITS.MAX_SHAPE_POINTS)
    .describe(
      'Ordered list of [longitude, latitude] pairs to connect into a path/polyline, drawn in the order given. ' +
        'At least 2 points are required. Example: [[2.35, 48.85], [2.34, 48.86], [2.33, 48.87]].'
    ),
  label: z
    .string()
    .optional()
    .describe('Optional legend label for the path (e.g. "GPS trace"). Omit for a default "Path" label.'),
});

/**
 * A single overlay to draw on the interactive map: a `display_type` paired with the
 * matching `parameters`. The map's `overlayParameters` field is an array of these
 * entries, so one call can draw a single overlay or combine many - either repeating
 * a type (e.g. several routing entries for multiple routes) or mixing types (e.g. a
 * routing entry plus an isochrone entry plus geofence entries).
 */
const OverlayObjectSchema = z.object({
  display_type: InteractiveMapDisplayType.describe(
    'What this overlay shows. Exactly one of: ' +
      '"location": a point with optional label (`referenceLocation`, `label`). ' +
      '"routing": a calculated route (parameters as for the route_planner tool). ' +
      '"isochrone": a reachability polygon from a departure point (parameters as for isochrone). ' +
      '"round_trip": a circular loop from a departure point (parameters as for the round_trip tool). ' +
      '"search_results": POI/address search results as markers (parameters as for location_search). ' +
      '"geofence": existing geofence area(s) by id/box/proximity (parameters as for geofence "read"). ' +
      '"path": a raw user-supplied polyline of [longitude, latitude] points drawn as-is, with no routing ' +
      '(`coordinates`, `label`). ' +
      "This entry's `parameters` MUST match this `display_type`."
  ),

  parameters: z
    // The parameters of other tools are embedded without their field descriptions: those tools'
    // definitions already carry them, and repeating them would double what every client loads
    // from tools/list. Validation is unchanged.
    .union([
      LocationDisplayParametersSchema,
      stripDescriptions(RoutingParametersSchema),
      stripDescriptions(IsochroneParametersSchema),
      stripDescriptions(RoundTripParametersSchema),
      stripDescriptions(SearchParametersSchema),
      stripDescriptions(GetGeofencesParametersSchema),
      PathDisplayParametersSchema,
    ])
    .describe(
      'Parameters for this overlay, matching its `display_type`: exactly the parameters of the tool named ' +
        "there. See that tool's definition for what each field means."
    ),
});

/**
 * The schema each `display_type` expects its `parameters` to satisfy.
 */
export const OVERLAY_PARAMETER_SCHEMAS: Record<z.infer<typeof InteractiveMapDisplayType>, z.ZodType> = {
  location: LocationDisplayParametersSchema,
  routing: RoutingParametersSchema,
  isochrone: IsochroneParametersSchema,
  round_trip: RoundTripParametersSchema,
  search_results: SearchParametersSchema,
  geofence: GetGeofencesParametersSchema,
  path: PathDisplayParametersSchema,
};

/** How many problems of one overlay are reported at once. */
const MAX_REPORTED_ISSUES = 3;

/**
 * Checks an overlay's `parameters` against the schema of its own `display_type`, before the
 * union of all overlay schemas sees them. The union only knows that no schema accepted the
 * input and answers with the error of whichever schema it tried last: an invalid search
 * category was reported as missing geofence fields. Checked here, the error names the field
 * that is wrong.
 *
 * @param value - One entry of `overlayParameters`, as received
 * @param ctx - Receives the problems found
 * @returns The entry unchanged; the object schema then validates it as before
 */
function checkOverlayParameters(value: unknown, ctx: z.RefinementCtx): unknown {
  if (typeof value !== 'object' || value === null) return value;
  const entry = value as { display_type?: unknown; parameters?: unknown };
  const displayType = InteractiveMapDisplayType.safeParse(entry.display_type);
  // An unknown display type or missing parameters: the object schema reports those.
  if (!displayType.success || entry.parameters === undefined) return value;

  const parsed = OVERLAY_PARAMETER_SCHEMAS[displayType.data].safeParse(entry.parameters);
  if (parsed.success) return value;

  for (const issue of parsed.error.issues.slice(0, MAX_REPORTED_ISSUES)) {
    ctx.issues.push({
      code: 'custom',
      message: `parameters of display_type "${displayType.data}": ${issue.message}`,
      path: ['parameters', ...issue.path],
      input: value,
    });
  }
  return z.NEVER;
}

/**
 * A single overlay, with its `parameters` checked against its own `display_type` first
 * (see {@link checkOverlayParameters}). The published schema is the object's.
 */
export const OverlayParametersSchema = z.preprocess(checkOverlayParameters, OverlayObjectSchema);

/**
 * Input parameters schema for the interactive map tool.
 *
 * Defines the initial zoom level and an array of overlays (`overlayParameters`) to
 * render on an interactive vector-tile map inside the conversation. Each overlay may
 * be a location, route, isochrone, round trip, search result set, or geofence area.
 * Passing more than one entry draws them all on the same map, auto-fitted to the data;
 * every drawn shape (route line, isochrone/geofence polygon) gets a distinct,
 * automatically-assigned color.
 */
export const InteractiveMapParametersSchema = z.object({
  zoom: z
    .number()
    .min(0)
    .max(16)
    .default(12)
    .describe(
      'Initial map zoom level in [0, 16]. 0 = whole world, 8 = country, 12 = city (default), 14 = neighborhood, 16 = street. ' +
        'IGNORED when display_type is "routing", "isochrone", or "round_trip" (or when multiple overlays are drawn) - ' +
        'those auto-fit to data bounds.'
    ),

  overlayParameters: z
    .array(OverlayParametersSchema)
    .min(1)
    .max(INPUT_LIMITS.MAX_OVERLAYS)
    .describe(
      'Overlays to draw (at least one). Each entry is an object `{ display_type, parameters }` where ' +
        '`parameters` matches its own `display_type` (location, routing, isochrone, round_trip, ' +
        'search_results, geofence, or path). Pass a single entry for one overlay, or several to draw them all on the ' +
        'same map - entries may repeat a type (e.g. multiple "routing" entries) or mix types (e.g. a route plus ' +
        'an isochrone plus geofences). Every shape is automatically given a distinct color.'
    ),
});

/** Type definition inferred from schema */
/** A marker drawn on the interactive map. */
export const MapMarkerSchema = z.object({
  coordinates: CoordinatesSchema.describe('Marker position [longitude, latitude]'),
  label: z.string().optional().describe('Marker label'),
  secondary: z
    .string()
    .optional()
    .describe('Secondary details line shown under the label (category, address, distance, contact)'),
  color: z.string().optional().describe('Marker color (hex)'),
});

/**
 * Structured output of the interactive_map tool: what the displayed map shows, without its
 * geometry (the route / polygon coordinates go to the map widget only).
 */
export const InteractiveMapOutputSchema = z.object({
  center: z.array(z.number()).describe('Map center [longitude, latitude]'),
  zoom: z.number().describe('Map zoom level'),
  markers: z.array(MapMarkerSchema).optional().describe('Markers shown on the map'),
  displayLabel: z.string().optional().describe('Short label of what the map shows'),
  routeInfo: z.string().optional().describe('Summary of the route, round trip or isochrone shown on the map'),
  skipped: z
    .array(z.string())
    .optional()
    .describe('Overlays that could not be drawn, each with the reason; the others are on the map'),
});

export type InteractiveMapParameters = z.infer<typeof InteractiveMapParametersSchema>;
export type LocationDisplayParameters = z.infer<typeof LocationDisplayParametersSchema>;
export type PathDisplayParameters = z.infer<typeof PathDisplayParametersSchema>;
export type OverlayParameters = z.infer<typeof OverlayParametersSchema>;
export type MapMarker = z.infer<typeof MapMarkerSchema>;
export type InteractiveMapOutput = z.infer<typeof InteractiveMapOutputSchema>;
