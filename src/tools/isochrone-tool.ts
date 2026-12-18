/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { BaseTool } from './base-tool.js';
import type { IsochroneParameters } from '../schemas/isochrone-parameters.js';
import { IsochroneParametersSchema, IsochroneResultsSchema } from '../schemas/isochrone-parameters.js';
import { getIsochroneContent } from '../services/isochrone.js';
import { isErrorResponse } from '../types/index.js';

/**
 * Isochrone calculation tool - generates reachability polygons
 */
export class IsochroneTool extends BaseTool<typeof IsochroneParametersSchema, typeof IsochroneResultsSchema> {
  readonly name = 'isochrone';

  readonly description =
    'Generate isochrone polygons (areas reachable within a certain time, distance or battery energy) from a given starting point, ' +
    'one per value of `ranges`. ' +
    'Accepts either coordinates or a place/address name. If an address is provided, this tool will internally convert ' +
    'it to coordinates. Useful for finding reachable areas for driving, walking, or cycling. ' +
    'Returns the isochrone data as JSON (no map image). Use this tool ONLY when the user wants the isochrone data itself. ' +
    'If the user wants a rendered map of the isochrone (a static image or an interactive map), do NOT call this tool — ' +
    'call static_map_render or interactive_map instead, as those already return the full isochrone details alongside the ' +
    'map, making a separate isochrone call redundant.';

  readonly annotations = {
    title: 'Isochrone',
    readOnlyHint: true,
    openWorldHint: true,
  };

  constructor() {
    super({ inputSchema: IsochroneParametersSchema, outputSchema: IsochroneResultsSchema });
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as IsochroneParameters;
    this.log('info', `Executing ${this.name}`);
    const isochroneResponse = await getIsochroneContent(input);
    if (isErrorResponse(isochroneResponse)) return this.errorResponse(isochroneResponse);
    return this.structuredResponse(isochroneResponse);
  }
}
