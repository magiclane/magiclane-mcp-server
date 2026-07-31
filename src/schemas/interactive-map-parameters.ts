/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { WaypointLocationSchema } from './waypoints-parameters.js';
import { RoutingParametersSchema } from './routing-parameters.js';
import { IsochroneParametersSchema } from './isochrone-parameters.js';
import { RoundTripParametersSchema } from './round-trip-parameters.js';
import { SearchParametersSchema } from './search-parameters.js';
import { GetGeofencesParametersSchema } from './geofence-parameters.js';
import { InteractiveMapDisplayType } from '../types/enums.js';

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
    .array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]))
    .min(2)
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
export const OverlayParametersSchema = z.object({
  display_type: InteractiveMapDisplayType.describe(
    'What this overlay shows. Exactly one of: ' +
      '"location": a point with optional label (use LocationDisplayParametersSchema). ' +
      '"routing": a calculated route with origin/destination/stops (use RoutingParametersSchema). ' +
      '"isochrone": a reachability polygon from a departure point (use IsochroneParametersSchema). ' +
      '"round_trip": a circular loop from a departure point (use RoundTripParametersSchema). ' +
      '"search_results": POI/address search results as markers (use SearchParametersSchema). ' +
      '"geofence": existing geofence area(s) fetched by id/box/proximity (use GetGeofencesParametersSchema). ' +
      '"path": a raw user-supplied polyline of [longitude, latitude] points drawn as-is, with no routing ' +
      '(use PathDisplayParametersSchema). ' +
      "This entry's `parameters` MUST match this `display_type`."
  ),

  parameters: z
    .union([
      LocationDisplayParametersSchema,
      RoutingParametersSchema,
      IsochroneParametersSchema,
      RoundTripParametersSchema,
      SearchParametersSchema,
      GetGeofencesParametersSchema,
      PathDisplayParametersSchema,
    ])
    .describe('Parameters for this overlay, matching its `display_type` (same shape as the corresponding tool).'),
});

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
    .describe(
      'Overlays to draw (at least one). Each entry is an object `{ display_type, parameters }` where ' +
        '`parameters` matches its own `display_type` (location, routing, isochrone, round_trip, ' +
        'search_results, geofence, or path). Pass a single entry for one overlay, or several to draw them all on the ' +
        'same map - entries may repeat a type (e.g. multiple "routing" entries) or mix types (e.g. a route plus ' +
        'an isochrone plus geofences). Every shape is automatically given a distinct color.'
    ),
});

/** Type definition inferred from schema */
export type InteractiveMapParameters = z.infer<typeof InteractiveMapParametersSchema>;
export type LocationDisplayParameters = z.infer<typeof LocationDisplayParametersSchema>;
export type PathDisplayParameters = z.infer<typeof PathDisplayParametersSchema>;
export type OverlayParameters = z.infer<typeof OverlayParametersSchema>;
