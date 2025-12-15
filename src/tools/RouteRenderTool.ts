/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ToolResult } from './BaseTool.js';
import { BaseTool } from './BaseTool.js';
import type { RoutingParameters } from '../schemas/routing-parameters.js';
import { RoutingParametersSchema } from '../schemas/routing-parameters.js';
import { getRoutingFrame } from '../services/routing.js';
import { isErrorResponse } from '../types/index.js';

/**
 * Route rendering tool - generates visual map images of calculated routes
 */
export class RouteRenderTool extends BaseTool<typeof RoutingParametersSchema> {
  readonly name = 'magiclane-route_render';

  readonly description = 'Get rendered route like image. Always use this tool when rendering and show a created route.';

  readonly schema = RoutingParametersSchema;

  protected async execute(input: RoutingParameters): Promise<ToolResult> {
    const routingResponse = await getRoutingFrame(input);

    if (isErrorResponse(routingResponse)) {
      return this.textResponse(routingResponse);
    }

    if (!routingResponse.data) {
      return this.textResponse({ error: 'No routing image available.' });
    }

    return this.imageResponse(new Uint8Array(routingResponse.data));
  }
}
