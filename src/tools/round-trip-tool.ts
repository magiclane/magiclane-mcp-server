/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { BaseTool } from './base-tool.js';
import type { RoundTripParameters } from '../schemas/round-trip-parameters.js';
import { RoundTripParametersSchema } from '../schemas/round-trip-parameters.js';
import { RoutingResponseSchema } from '../schemas/routing-parameters.js';
import { getRoundTripDetails } from '../services/round-trip.js';
import { isErrorResponse } from '../types/index.js';

/**
 * Route planning tool - calculates optimal routes between locations
 */
export class RoundTripTool extends BaseTool<typeof RoundTripParametersSchema, typeof RoutingResponseSchema> {
  readonly name = 'round_trip';

  readonly description =
    'Generate a circular round-trip route that starts and ends at the same location. ' +
    'Accepts a starting point as coordinates or place name, with a range parameter for time-based (seconds) or distance-based (meters) loop extent. ' +
    'Returns the distance, the duration and turn-by-turn instructions of the circular route as JSON ' +
    '(no map image and no route geometry). ' +
    'Use this tool ONLY when the user wants the round-trip data itself. If the user wants a rendered map of the round trip ' +
    '(a static image or an interactive map), do NOT call this tool — call static_map_render or interactive_map instead, ' +
    'as those already return the full round-trip details alongside the map, making a separate round_trip call redundant.';

  readonly annotations = {
    title: 'Round Trip',
    readOnlyHint: true,
    openWorldHint: true,
  };

  constructor() {
    super({ inputSchema: RoundTripParametersSchema, outputSchema: RoutingResponseSchema });
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as RoundTripParameters;
    this.log('info', `Executing ${this.name}`);
    const roundTripResponse = await getRoundTripDetails(input);
    if (isErrorResponse(roundTripResponse)) return this.errorResponse(roundTripResponse);
    return this.structuredResponse(roundTripResponse);
  }
}
