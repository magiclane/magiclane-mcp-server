/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { RoutingParametersSchema, RoutingResponseSchema } from './routing-parameters.js';
import { IsochroneParametersSchema, IsochroneResultsSchema } from './isochrone-parameters.js';
import { RoundTripParametersSchema } from './round-trip-parameters.js';
import { WaypointLocationSchema } from './waypoints-parameters.js';
import { RenderFormat, RenderType } from '../types/enums.js';
import { MAP_RENDER_DEFAULTS } from '../config/constants.js';
import { stripDescriptions } from '../utils/strip-descriptions.js';
import { z } from 'zod';

/**
 * Schema for rendering location parameters.
 *
 * Defines a reference point and search radius for map rendering operations.
 * Used to specify areas of interest when generating static map visualizations.
 */
export const RenderLocationParametersSchema = z.object({
  referenceLocation: WaypointLocationSchema.describe(
    'Center of the rendered map view. Provide `coordinates` (preferred) or `location` to resolve from text.'
  ),

  distance: z
    .number()
    .default(MAP_RENDER_DEFAULTS.SEARCH_RADIUS_METERS)
    .describe(
      'Radius in METERS around `referenceLocation` to include in the rendered view; controls the implicit zoom level. ' +
        'Default 500 m. Change ONLY when the user explicitly asks for a wider/narrower view.'
    ),
});

/**
 * Simple map parameters for rendering a static map
 */
export const SimpleMapParametersSchema = z
  .object({
    width: z
      .number()
      .int()
      .min(MAP_RENDER_DEFAULTS.MIN_SIZE_PX)
      .max(MAP_RENDER_DEFAULTS.MAX_SIZE_PX)
      .default(MAP_RENDER_DEFAULTS.WIDTH_PX)
      .describe(
        'Output image width in PIXELS. Integer in [200, 2000]. Default 800. ' +
          'Change ONLY when the user requests a specific size or aspect ratio.'
      ),

    height: z
      .number()
      .int()
      .min(MAP_RENDER_DEFAULTS.MIN_SIZE_PX)
      .max(MAP_RENDER_DEFAULTS.MAX_SIZE_PX)
      .default(MAP_RENDER_DEFAULTS.HEIGHT_PX)
      .describe(
        'Output image height in PIXELS. Integer in [200, 2000]. Default 600. ' +
          'Change ONLY when the user requests a specific size or aspect ratio.'
      ),

    corners: z
      .array(z.number())
      .length(4)
      .optional()
      .describe(
        'Bounding box to fit the map view, as exactly four numbers: [minLon, minLat, maxLon, maxLat]. ' +
          'Longitude range -180 to 180, latitude range -90 to 90. Must satisfy minLon<maxLon and minLat<maxLat. ' +
          'Provide EITHER `corners` OR `around_location` - NOT both.'
      ),

    around_location: RenderLocationParametersSchema.optional().describe(
      'Center the map on a reference point with an explicit search radius. ' +
        'Provide EITHER `around_location` OR `corners` - NOT both. ' +
        'Use this for "show me an area around X" requests.'
    ),
  })
  .refine((data) => (data.corners === undefined) !== (data.around_location === undefined), {
    error: 'Provide exactly one of `corners` or `around_location`.',
    path: ['corners'],
  });

/**
 * Universal rendering interface supporting multiple visualization types:
 * - routing: Renders calculated route paths on a map
 * - isochrone: Renders reachability polygons/areas
 * - round_trip: Renders circular/loop routes
 * - map_location: Renders static map views with markers, bounding boxes, or location-based areas'
 */
export const RenderParametersSchema = z.object({
  render_type: RenderType.describe(
    'What to render on the map. Exactly one of: ' +
      '"routing": a calculated route path between waypoints (parameters as for the route_planner tool). ' +
      '"isochrone": reachability polygon(s) from an origin within time/distance limits ' +
      '(parameters as for the isochrone tool). ' +
      '"round_trip": a circular loop starting and ending at the same point (parameters as for the round_trip tool). ' +
      '"map_location": a static basemap centered on an area or fit to a bounding box ' +
      '(`around_location` or `corners`).'
  ),

  output_format: RenderFormat.default(MAP_RENDER_DEFAULTS.OUTPUT_FORMAT).describe(
    'Output image format as a full MIME type. Exactly one of: ' +
      '"image/png" (default; lossless, supports transparency, best for diagrams/markers), ' +
      '"image/jpeg" (lossy; smallest file size; NO transparency), ' +
      '"image/webp" (modern; good compression; supports transparency).'
  ),

  parameters: z
    // The routing, isochrone and round-trip parameters are those of the standalone tools, whose
    // definitions already describe each field; repeating the descriptions here would double
    // what every client loads from tools/list.
    .union([
      stripDescriptions(RoutingParametersSchema),
      stripDescriptions(IsochroneParametersSchema),
      stripDescriptions(RoundTripParametersSchema),
      SimpleMapParametersSchema,
    ])
    .describe(
      'Parameters for the selected `render_type`, which they MUST match. For "routing", "isochrone" and ' +
        '"round_trip" they are exactly the parameters of the route_planner, isochrone and ' +
        'round_trip tools: see those tools for what each field means. For "map_location": ' +
        '`around_location` or `corners`.'
    ),
});

/**
 * Details behind a rendered map: a route summary (routing, round trip) or a reachable area (isochrone).
 */
export const RenderDetailsSchema = z.union([RoutingResponseSchema, IsochroneResultsSchema]);

/**
 * Structured output of the static_map_render tool. The image itself is an image content block.
 */
export const RenderOutputSchema = z.object({
  render_type: RenderType.describe('What was rendered'),
  details: RenderDetailsSchema.optional().describe(
    'Route, round-trip or isochrone details behind the image. Absent for "map_location".'
  ),
});

/**
 * Type definitions
 */
export type SimpleMapParameters = z.infer<typeof SimpleMapParametersSchema>;
export type RenderParameters = z.infer<typeof RenderParametersSchema>;
export type RenderDetails = z.infer<typeof RenderDetailsSchema>;
