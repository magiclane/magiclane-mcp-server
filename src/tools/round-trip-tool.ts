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
    'Generate a circular round-trip route that starts and ends at the same location. ' +
    'Accepts a starting point as coordinates or place name, with a range parameter for time-based (seconds) or distance-based (meters) loop extent. ' +
    'Returns route geometry, distance, and duration for the circular route.';

  readonly annotations = {
    title: 'Round Trip',
    readOnlyHint: true,
    openWorldHint: true,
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
