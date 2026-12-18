/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { BaseTool } from './base-tool.js';
import type { RoutingParameters } from '../schemas/routing-parameters.js';
import { RoutingParametersSchema, RoutingResponseSchema } from '../schemas/routing-parameters.js';
import { getRoutingDetails } from '../services/routing.js';
import { isErrorResponse } from '../types/index.js';

/**
 * Route planning tool - calculates optimal routes between locations
 */
export class RoutePlannerTool extends BaseTool<typeof RoutingParametersSchema, typeof RoutingResponseSchema> {
  readonly name = 'route_planner';

  readonly description =
    'Calculate optimized routes between two or more locations for car, truck, bicycle, pedestrian or public ' +
    'transport. Supports multi-stop routing with automatic waypoint resolution from place names or coordinates, ' +
    'alternative routes and electric vehicles with charging stops. ' +
    'Returns the distance, the duration and turn-by-turn instructions as JSON (no map image); with ' +
    '`route_format` the route line is returned instead of the instructions, as a list of points or as an ' +
    'encoded polyline. ' +
    'Use this tool ONLY when the user wants the route data itself. If the user wants a rendered map of the route ' +
    '(a static image or an interactive map), do NOT call this tool — call static_map_render or interactive_map ' +
    'instead, as those already return the full route details alongside the map, making a separate route call redundant.';

  readonly annotations = {
    title: 'Route Planner',
    readOnlyHint: true,
    openWorldHint: true,
  };

  constructor() {
    super({ inputSchema: RoutingParametersSchema, outputSchema: RoutingResponseSchema });
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as RoutingParameters;
    this.log('info', `Executing ${this.name}`);
    const routingResponse = await getRoutingDetails(input);
    if (isErrorResponse(routingResponse)) return this.errorResponse(routingResponse);
    return this.structuredResponse(routingResponse);
  }
}
