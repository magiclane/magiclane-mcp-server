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
    'Always use this tool when the user asks to create, plan, or calculate a route — including when the user specifies stops or places (e.g. POIs) along the way. ' +
    'If the user asks for stops at specific POIs, this tool will automatically search for those waypoints and intermediate points along the route. ' +
    'Do NOT use this tool for isochrone or location-only searches.';

  readonly annotations = {
    title: 'Route Planner',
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
