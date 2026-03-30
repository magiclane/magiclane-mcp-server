/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { BaseTool } from './base-tool.js';
import type { RoutingParameters } from '../schemas/routing-parameters.js';
import { RoutingParametersSchema } from '../schemas/routing-parameters.js';
import { getRoutingDetails } from '../services/routing.js';

/**
 * Route planning tool - calculates optimal routes between locations
 */
export class RoutePlannerTool extends BaseTool<typeof RoutingParametersSchema> {
  readonly name = 'route_planner';

  readonly description =
    'Calculate optimized routes between two or more locations for car, bicycle, or pedestrian transport modes. ' +
    'Supports multi-stop routing with automatic waypoint resolution from place names or coordinates. ' +
    'Returns turn-by-turn instructions, distance, duration, and route geometry.';

  readonly annotations = {
    title: 'Route Planner',
    readOnlyHint: true,
    openWorldHint: true,
  };

  constructor() {
    super({ inputSchema: RoutingParametersSchema });
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as RoutingParameters;
    this.log('info', `Executing ${this.name}`);
    const routingResponse = await getRoutingDetails(input);
    return this.textResponse(routingResponse);
  }
}
