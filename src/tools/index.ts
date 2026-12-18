/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ZodType } from 'zod';
import type { BaseTool } from './base-tool.js';
import { StaticMapRenderTool } from './static-map-render-tool.js';
import { RoutePlannerTool } from './route-planner-tool.js';
import { RoundTripTool } from './round-trip-tool.js';
import { IsochroneTool } from './isochrone-tool.js';
import { LocationSearchTool } from './location-search-tool.js';
import { ReverseGeocodeTool } from './reverse-geocode-tool.js';
import { GeofenceManagerTool } from './geofence-manager-tool.js';
import { InteractiveMapTool } from './interactive-map-tool.js';
import { DistanceMatrixTool } from './distance-matrix-tool.js';
import { WeatherTool } from './weather-tool.js';

/**
 * Builds a fresh set of every tool the server exposes, in registration order.
 *
 * Each call returns brand-new instances: some tools hold per-call state (e.g. the
 * interactive-map tool), so the stateless HTTP server builds a fresh set per request,
 * while the stdio server builds one set for its lifetime. Keeping the list in one place
 * means the stdio server, the HTTP server and the MCPB manifest can never disagree about
 * which tools exist (see scripts/sync-manifest.mjs).
 *
 * @param options.saveMapHtml Have the interactive map also save each map as a standalone HTML
 *   file and report its path (the local stdio server does; the HTTP server must not).
 */
export function createTools(options: { saveMapHtml?: boolean } = {}): BaseTool<ZodType>[] {
  return [
    new StaticMapRenderTool(),
    new RoutePlannerTool(),
    new RoundTripTool(),
    new IsochroneTool(),
    new LocationSearchTool(),
    new ReverseGeocodeTool(),
    new GeofenceManagerTool(),
    new DistanceMatrixTool(),
    new WeatherTool(),
    new InteractiveMapTool({ saveHtmlCopy: options.saveMapHtml }),
  ];
}
