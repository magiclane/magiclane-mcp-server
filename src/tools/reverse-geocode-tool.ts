/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { BaseTool } from './base-tool.js';
import type { ReverseGeocodeParameters } from '../schemas/reverse-geocode-parameters.js';
import { ReverseGeocodeParametersSchema } from '../schemas/reverse-geocode-parameters.js';
import { getReverseGeocodeContent } from '../services/reverse-geocode.js';

/**
 * Reverse geocode tool - converts coordinates to addresses
 */
export class ReverseGeocodeTool extends BaseTool<typeof ReverseGeocodeParametersSchema> {
  readonly name = 'reverse_geocode';

  readonly description =
    'Convert geographic coordinates to addresses (reverse geocoding). ' +
    'IMPORTANT: At least one of coordinates, insideArea, or along MUST be provided ' +
    'Use this tool when the user: ' +
    '1) Provides COORDINATES and wants to know the ADDRESS, ' +
    '2) Wants addresses WITHIN A RADIUS/AREA of specific coordinates or a location, ' +
    '3) Wants addresses along a path or route → provide along, ' +
    '4) Needs to find what place/address exists at specific geographic coordinates. ';

  readonly annotations = {
    title: 'Reverse Geocode',
  };

  constructor() {
    super({ inputSchema: ReverseGeocodeParametersSchema });
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as ReverseGeocodeParameters;
    this.log('info', `Executing ${this.name}`);
    const reverseResponse = await getReverseGeocodeContent(input);
    return this.textResponse(reverseResponse);
  }
}
