/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { BaseTool } from './base-tool.js';
import type { RoundTripParameters } from '../schemas/round-trip-parameters.js';
import { RoundTripParametersSchema } from '../schemas/round-trip-parameters.js';
import { getRoundTripDetails } from '../services/round-trip.js';

/**
 * Route planning tool - calculates optimal routes between locations
 */
export class RoundTripTool extends BaseTool<typeof RoundTripParametersSchema> {
  readonly name = 'round_trip';

  readonly description =
    'Generate a circular round-trip route that starts and ends at the same location within a specified time or distance range. ' +
    'IMPORTANT: This tool creates a loop route, NOT a one-way route. Use route_planner for point-to-point routes. ' +
    'You must specify EITHER starting_coordinate [longitude, latitude] OR starting_location (location name/address). ' +
    "The 'range' parameter defines how far the route extends (in seconds for time-based or meters for distance-based). " +
    'Best for: scenic bike rides, jogging routes, delivery loops, exploration routes."';

  readonly annotations = {
    title: 'Round Trip',
  };

  constructor() {
    super({ inputSchema: RoundTripParametersSchema });
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as RoundTripParameters;
    this.log('info', `Executing ${this.name}`);
    const roundTripResponse = await getRoundTripDetails(input);
    return this.textResponse(roundTripResponse);
  }
}
