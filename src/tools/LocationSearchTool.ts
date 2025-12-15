/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ToolResult } from './BaseTool.js';
import { BaseTool } from './BaseTool.js';
import type { SearchParameters } from '../schemas/search-parameters.js';
import { SearchParametersSchema } from '../schemas/search-parameters.js';
import { getSearchContent } from '../services/search.js';

/**
 * Location search tool - finds places and addresses
 */
export class LocationSearchTool extends BaseTool<typeof SearchParametersSchema> {
  readonly name = 'magiclane-location_search';

  readonly description =
    'Use this tool only when the user explicitly asks to search for a place or coordinates without creating a route.';

  readonly schema = SearchParametersSchema;

  protected async execute(input: SearchParameters): Promise<ToolResult> {
    const searchResponse = await getSearchContent(input);
    return this.textResponse(searchResponse);
  }
}
