/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ToolResult } from './BaseTool.js';
import { BaseTool } from './BaseTool.js';
import type { RoutingParameters } from '../schemas/routing-parameters.js';
import { RoutingParametersSchema } from '../schemas/routing-parameters.js';
import { getRoutingDetails } from '../services/routing.js';

/**
 * Route planning tool - calculates optimal routes between locations
 */
export class RoutePlannerTool extends BaseTool<typeof RoutingParametersSchema> {
  readonly name = 'magiclane-route_planner';

  readonly description =
    'Always use this tool when the user asks to create, plan, or calculate a route - including when the user specifies ' +
    'stops or places (e.g. POIs) along the way. This tool CAN NOT be used for isochrone or location searches.';

  readonly schema = RoutingParametersSchema;

  protected async execute(input: RoutingParameters): Promise<ToolResult> {
    const routingResponse = await getRoutingDetails(input);
    return this.textResponse(routingResponse);
  }
}
