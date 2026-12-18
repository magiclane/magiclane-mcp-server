/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { BaseTool } from './base-tool.js';
import type { SearchParameters } from '../schemas/search-parameters.js';
import { LocationSearchParametersSchema } from '../schemas/search-parameters.js';
import { WaypointResultsSchema } from '../schemas/waypoints-parameters.js';
import { getSearchContent } from '../services/search.js';
import { isErrorResponse } from '../types/index.js';

/**
 * Location search tool - finds places and addresses
 */
export class LocationSearchTool extends BaseTool<typeof LocationSearchParametersSchema, typeof WaypointResultsSchema> {
  readonly name = 'location_search';

  readonly description =
    'Search for locations, places, and points of interest by name or address to retrieve their geographic coordinates. ' +
    'Supports geocoding of place names, POIs, businesses, landmarks, and addresses with optional category filtering. ' +
    'Returns coordinates, formatted addresses, and metadata for matching locations.';

  readonly annotations = {
    title: 'Location Search',
    readOnlyHint: true,
    openWorldHint: true,
  };

  constructor() {
    super({ inputSchema: LocationSearchParametersSchema, outputSchema: WaypointResultsSchema });
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as SearchParameters;
    this.log('info', `Executing ${this.name}`);
    const searchResponse = await getSearchContent(input);
    if (isErrorResponse(searchResponse)) return this.errorResponse(searchResponse);
    return this.structuredResponse({ results: searchResponse }, searchResponse);
  }
}
