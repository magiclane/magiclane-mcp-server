/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { RoutingParametersSchema } from './routing-parameters.js';
import { IsochroneParametersSchema } from './isochrone-parameters.js';
import { RoundTripParametersSchema } from './round-trip-parameters.js';
import { WaypointLocationSchema } from './waypoints-parameters.js';
import { RenderFormat, RenderType } from '../types/enums.js';
import { MAP_RENDER_DEFAULTS } from '../config/constants.js';
import { z } from 'zod';

/**
 * Schema for rendering location parameters.
 *
 * Defines a reference point and search radius for map rendering operations.
 * Used to specify areas of interest when generating static map visualizations.
 */
export const RenderLocationParametersSchema = z.object({
  referenceLocation: WaypointLocationSchema.describe(
    'Reference location for map rendering, specified as coordinates or place name/address'
  ),

  distance: z
    .number()
    .default(MAP_RENDER_DEFAULTS.SEARCH_RADIUS_METERS)
    .describe(
      'Search radius in meters around the reference location to include in the rendered map view. Defaults to 500 meters, change ONLY IF the user has specific requirements.'
    ),
});

/**
 * Simple map parameters for rendering a static map
 */
export const SimpleMapParametersSchema = z.object({
  width: z
    .number()
    .int()
    .min(MAP_RENDER_DEFAULTS.MIN_SIZE_PX)
    .max(MAP_RENDER_DEFAULTS.MAX_SIZE_PX)
    .default(MAP_RENDER_DEFAULTS.WIDTH_PX)
    .describe(
      'Image width in pixels, Defaults to 800px. Must be between 200 and 2000 pixels. Change ONLY IF the user has specific requirements.'
    ),

  height: z
    .number()
    .int()
    .min(MAP_RENDER_DEFAULTS.MIN_SIZE_PX)
    .max(MAP_RENDER_DEFAULTS.MAX_SIZE_PX)
    .default(MAP_RENDER_DEFAULTS.HEIGHT_PX)
    .describe(
      'Image height in pixels, Defaults to 600px. Must be between 200 and 2000 pixels. Change ONLY IF the user has specific requirements.'
    ),

  // markers: z.array(z.tuple([
  //     z.number().min(-180).max(180),
  //     z.number().min(-90).max(90)]))
  //   .min(2)
  //   .optional()
  //   .describe('Route coordinates [longitude, latitude] path to display on the map. \
  //             Use all coordinates from the routing tool's waypoints or geometry.coordinates array to visualize the complete route path. \
  //             Each coordinate pair represents a point along the route to be rendered on the map.'),

  corners: z.array(z.number()).length(4).optional().describe(
    'Bounding box corners to fit the map view to specified area. \
                         Provide as [minLon, minLat, maxLon, maxLat] where lon is -180 to 180 and lat is -90 to 90.'
  ),

  around_location: RenderLocationParametersSchema.optional().describe(
    'Reference location and distance radius to center the map rendering around a specific point.'
  ),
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
    'Type of map visualization to render. Choose based on the task: \n\
    - "routing": Visualize a calculated driving/walking/cycling route between waypoints (requires RoutingParametersSchema) \n\
    - "isochrone": Show reachability/accessibility areas from a starting point within time/distance limits (requires IsochroneParametersSchema) \n\
    - "round_trip": Display a circular route that starts and ends at the same location (requires RoundTripParametersSchema) \n\
    - "map_location": Render a basic map view of a specific area using bounding box corners or centered on a location (requires SimpleMapParametersSchema)'
  ),

  output_format: RenderFormat.describe(
    'MIME type for the rendered map image. Must use full MIME type format: \n\
    - "image/png" for PNG format (default, best for screenshots and transparency) \n\
    - "image/jpeg" for JPEG format (smaller file size, no transparency) \n\
    - "image/webp" for WebP format (modern format with good compression)'
  ),

  parameters: z
    .union([RoutingParametersSchema, IsochroneParametersSchema, RoundTripParametersSchema, SimpleMapParametersSchema])
    .describe(
      'Parameters for the selected render_type. MUST match the render_type selection: \n\
    - Use RoutingParametersSchema when render_type is "routing" \n\
    - Use IsochroneParametersSchema when render_type is "isochrone" \n\
    - Use RoundTripParametersSchema when render_type is "round_trip" \n\
    - Use SimpleMapParametersSchema when render_type is "static_map"'
    ),
});

/**
 * Type definitions
 */
export type SimpleMapParameters = z.infer<typeof SimpleMapParametersSchema>;
export type RenderParameters = z.infer<typeof RenderParametersSchema>;
