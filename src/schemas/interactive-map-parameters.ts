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
    'Reference location for map rendering, specified as coordinates or place name/address'
  ),
  label: z.string().optional().describe('Optional label to display on the map center'),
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
    'Type of data to display on the interactive map:\n' +
      '- "location": Show a single location with optional label marker (default)\n' +
      '- "routing": Display a route between origin and destination with stops\n' +
      '- "isochrone": Show reachability area from a departure point\n' +
      '- "round_trip": Display a circular route from a departure point\n' +
      '- "search_results": Show POI/address search results as markers'
  ),

  zoom: z
    .number()
    .min(0)
    .max(16)
    .default(12)
    .describe(
      'Map zoom level (0 = world view, 16 = city level). Default: 12. Ignored when display_type is routing, isochrone, or round_trip (auto-fitted to data bounds).'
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
      'Parameters for the selected display_type. MUST match the display_type:\n' +
        '- Use LocationDisplayParametersSchema when display_type is "location"\n' +
        '- Use RoutingParametersSchema when display_type is "routing"\n' +
        '- Use IsochroneParametersSchema when display_type is "isochrone"\n' +
        '- Use RoundTripParametersSchema when display_type is "round_trip"\n' +
        '- Use SearchParametersSchema when display_type is "search_results"'
    ),
});

/** Type definition inferred from schema */
export type InteractiveMapParameters = z.infer<typeof InteractiveMapParametersSchema>;
export type LocationDisplayParameters = z.infer<typeof LocationDisplayParametersSchema>;
