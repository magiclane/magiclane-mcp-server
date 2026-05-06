/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { BaseTool } from './base-tool.js';
import type { RenderParameters, SimpleMapParameters } from '../schemas/render-parameters.js';
import { RenderParametersSchema } from '../schemas/render-parameters.js';
import { getRoutingFrame } from '../services/routing.js';
import type { ErrorResponse } from '../types/index.js';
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
export class MapRenderTool extends BaseTool<typeof RenderParametersSchema> {
  readonly name = 'static_map_render';

  readonly description =
    'Render visual map images of routes, isochrones, round-trips, and static locations. ' +
    'Supports route rendering with automatic calculation, pre-calculated path overlays, area views, ' +
    'and location-centered maps. Returns a PNG image of the rendered map.';

  readonly annotations = {
    title: 'Static Map Render',
    readOnlyHint: true,
    openWorldHint: true,
  };

  constructor() {
    super({ inputSchema: RenderParametersSchema });
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as RenderParameters;
    this.log('info', `Executing ${this.name}`);
    const { render_type, parameters, output_format } = input;
    let renderBuffer: Uint8Array | ErrorResponse | null = null;

    switch (render_type) {
      case RenderType.Enum.routing:
        renderBuffer = await getRoutingFrame(parameters as RoutingParameters, output_format);
        break;

      case RenderType.Enum.isochrone:
        renderBuffer = await getIsochroneFrame(parameters as IsochroneParameters, output_format);
        break;

      case RenderType.Enum.round_trip:
        renderBuffer = await getRoundTripFrame(parameters as RoundTripParameters, output_format);
        break;

      case RenderType.Enum.map_location:
        renderBuffer = await getRenderedMap(parameters as SimpleMapParameters, output_format);
        break;

      default:
        return this.textResponse({ error: `Unsupported render type: ${render_type}` });
    }

    if (isErrorResponse(renderBuffer)) {
      return this.textResponse(renderBuffer);
    }

    if (!renderBuffer) {
      return this.textResponse({ error: 'No image data available.' });
    }

    return this.imageResponse(renderBuffer, output_format);
  }
}
