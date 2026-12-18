/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { BaseTool } from './base-tool.js';
import type { RenderDetails, RenderParameters, SimpleMapParameters } from '../schemas/render-parameters.js';
import { RenderOutputSchema, RenderParametersSchema } from '../schemas/render-parameters.js';
import { getRoutingFrame } from '../services/routing.js';
import type { ErrorResponse, RenderedFrame } from '../types/index.js';
import { isErrorResponse } from '../types/index.js';
import { getRenderedMap } from '../services/static-map-render.js';
import { getRoundTripFrame } from '../services/round-trip.js';
import type { RoundTripParameters } from '../schemas/round-trip-parameters.js';
import { getIsochroneFrame } from '../services/isochrone.js';
import type { IsochroneParameters } from '../schemas/isochrone-parameters.js';
import type { RoutingParameters } from '../schemas/routing-parameters.js';
import { RenderType } from '../types/enums.js';

/**
 * Route rendering tool - generates visual map images of calculated routes
 */
export class StaticMapRenderTool extends BaseTool<typeof RenderParametersSchema, typeof RenderOutputSchema> {
  readonly name = 'static_map_render';

  readonly description =
    'Render visual map images of routes, isochrones, round-trips, and static locations. ' +
    'Supports route, round-trip and isochrone rendering with automatic calculation, area views (a bounding ' +
    'box) and location-centered maps. Returns the rendered map image AND, for the "routing", "round_trip", ' +
    'and "isochrone" render types, a JSON text block with the full route/round-trip/isochrone details ' +
    '(distance, duration, turn-by-turn instructions, waypoints, reachability data). ' +
    'Because those details are already included here, do NOT additionally call the route_planner, ' +
    'round_trip, or isochrone tools when a rendered map image is what the user needs — ' +
    'this tool covers both the image and the data in a single call.';

  readonly annotations = {
    title: 'Static Map Render',
    readOnlyHint: true,
    openWorldHint: true,
  };

  constructor() {
    super({ inputSchema: RenderParametersSchema, outputSchema: RenderOutputSchema });
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as RenderParameters;
    this.log('info', `Executing ${this.name}`);
    const { render_type, parameters, output_format } = input;

    // A plain static basemap has no route/round-trip/isochrone details to return,
    // so it yields an image-only response. The other render types return the
    // rendered image PLUS the structured details behind it (RenderedFrame).
    if (render_type === RenderType.enum.map_location) {
      const renderBuffer = await getRenderedMap(parameters as SimpleMapParameters, output_format);
      if (isErrorResponse(renderBuffer)) {
        return this.errorResponse(renderBuffer);
      }
      if (!renderBuffer) {
        return this.errorResponse({ error: 'No image data available.', status_code: 502 });
      }
      return {
        ...this.imageResponse(renderBuffer, output_format),
        structuredContent: this.validateOutput({ render_type }),
      };
    }

    let frame: RenderedFrame<RenderDetails> | ErrorResponse | null;

    switch (render_type) {
      case RenderType.enum.routing:
        frame = await getRoutingFrame(parameters as RoutingParameters, output_format);
        break;

      case RenderType.enum.isochrone:
        frame = await getIsochroneFrame(parameters as IsochroneParameters, output_format);
        break;

      case RenderType.enum.round_trip:
        frame = await getRoundTripFrame(parameters as RoundTripParameters, output_format);
        break;

      default:
        return this.errorResponse({ error: `Unsupported render type: ${render_type}`, status_code: 400 });
    }

    if (isErrorResponse(frame)) {
      return this.errorResponse(frame);
    }

    if (!frame) {
      return this.errorResponse({ error: 'No image data available.', status_code: 502 });
    }

    // Return the rendered image together with the route/round-trip/isochrone
    // details, so no separate route_planner/round_trip/isochrone call
    // is needed to obtain the numeric data behind the map.
    return {
      ...this.imageWithTextResponse(frame.image, frame.info, output_format),
      structuredContent: this.validateOutput({ render_type, details: frame.info }),
    };
  }
}
