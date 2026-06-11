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
 * Input parameters schema for the interactive map tool.
 *
 * Defines the center coordinates, zoom level, display type, and type-specific
 * parameters for rendering an interactive vector tile map with overlays
 * (routes, isochrones, round trips, search results) inside the conversation.
 */
export const InteractiveMapParametersSchema = z.object({
  display_type: InteractiveMapDisplayType.describe(
    'What to show on the interactive map. Exactly one of: ' +
      '"location": single point with optional label (default; use LocationDisplayParametersSchema). ' +
      '"routing": calculated route with origin/destination/stops (use RoutingParametersSchema). ' +
      '"isochrone": reachability polygon from a departure point (use IsochroneParametersSchema). ' +
      '"round_trip": circular loop from a departure point (use RoundTripParametersSchema). ' +
      '"search_results": POI/address search results as markers (use SearchParametersSchema).'
  ),

  zoom: z
    .number()
    .min(0)
    .max(16)
    .default(12)
    .describe(
      'Initial map zoom level in [0, 16]. 0 = whole world, 8 = country, 12 = city (default), 14 = neighborhood, 16 = street. ' +
        'IGNORED when display_type is "routing", "isochrone", or "round_trip" - those auto-fit to data bounds.'
    ),

  parameters: z
    .union([
      LocationDisplayParametersSchema,
      RoutingParametersSchema,
      IsochroneParametersSchema,
      RoundTripParametersSchema,
      SearchParametersSchema,
    ])
    .describe(
      'Parameters for the chosen `display_type`. Shape MUST match `display_type`: ' +
        '"location": LocationDisplayParametersSchema; "routing": RoutingParametersSchema; ' +
        '"isochrone": IsochroneParametersSchema; "round_trip": RoundTripParametersSchema; ' +
        '"search_results": SearchParametersSchema.'
    ),
});

/** Type definition inferred from schema */
export type InteractiveMapParameters = z.infer<typeof InteractiveMapParametersSchema>;
export type LocationDisplayParameters = z.infer<typeof LocationDisplayParametersSchema>;
