/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { BaseTool } from './base-tool.js';
import type { ReverseGeocodeParameters } from '../schemas/reverse-geocode-parameters.js';
import { ReverseGeocodeParametersSchema } from '../schemas/reverse-geocode-parameters.js';
import { WaypointResultsSchema } from '../schemas/waypoints-parameters.js';
import { getReverseGeocodeContent } from '../services/reverse-geocode.js';
import { isErrorResponse } from '../types/index.js';

/**
 * Reverse geocode tool - converts coordinates to addresses
 */
export class ReverseGeocodeTool extends BaseTool<typeof ReverseGeocodeParametersSchema, typeof WaypointResultsSchema> {
  readonly name = 'reverse_geocode';

  readonly description =
    'Convert geographic coordinates to detailed address information (reverse geocoding). ' +
    'Supports single-point lookup, area-based search within a radius, and address lookup along a path or route. ' +
    'Requires at least one of: coordinates, insideArea, or along parameters.';

  readonly annotations = {
    title: 'Reverse Geocode',
    readOnlyHint: true,
    openWorldHint: true,
  };

  constructor() {
    super({ inputSchema: ReverseGeocodeParametersSchema, outputSchema: WaypointResultsSchema });
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as ReverseGeocodeParameters;
    this.log('info', `Executing ${this.name}`);
    const reverseResponse = await getReverseGeocodeContent(input);
    if (isErrorResponse(reverseResponse)) return this.errorResponse(reverseResponse);
    return this.structuredResponse({ results: reverseResponse }, reverseResponse);
  }
}
