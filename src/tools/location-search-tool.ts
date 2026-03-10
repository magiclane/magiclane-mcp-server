/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { BaseTool } from './base-tool.js';
import type { SearchParameters } from '../schemas/search-parameters.js';
import { SearchParametersSchema } from '../schemas/search-parameters.js';
import { getSearchContent } from '../services/search.js';

/**
 * Location search tool - finds places and addresses
 */
export class LocationSearchTool extends BaseTool<typeof SearchParametersSchema> {
  readonly name = 'location_search';

  readonly description =
    'Search for locations, places, and points of interest by NAME or ADDRESS to get their coordinates. ' +
    'Use this tool when the user: ' +
    '1) Provides a PLACE NAME and wants to find its COORDINATES, ' +
    '2) Searches for POIs, businesses, or landmarks by name, ' +
    '4) Needs to find a place by description or category without having coordinates first. ' +
    'Direction: NAME/ADDRESS → COORDINATES. ' +
    'USE ONLY FOR SEARCH. Do NOT use for route or round trips planning, isochrone calculations, geofence, or when coordinates are already provided and address is needed (use reverse_geocode instead).';

  readonly annotations = {
    title: 'Location Search',
  };

  constructor() {
    super({ inputSchema: SearchParametersSchema });
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as SearchParameters;
    this.log('info', `Executing ${this.name}`);
    const searchResponse = await getSearchContent(input);
    return this.textResponse(searchResponse);
  }
}
