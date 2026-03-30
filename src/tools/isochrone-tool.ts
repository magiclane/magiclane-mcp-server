/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { BaseTool } from './base-tool.js';
import type { IsochroneParameters } from '../schemas/isochrone-parameters.js';
import { IsochroneParametersSchema } from '../schemas/isochrone-parameters.js';
import { getIsochroneContent } from '../services/isochrone.js';

/**
 * Isochrone calculation tool - generates reachability polygons
 */
export class IsochroneTool extends BaseTool<typeof IsochroneParametersSchema> {
  readonly name = 'isochrone_calculator';

  readonly description =
    'Generate isochrone polygons (areas reachable within a certain time or distance) from a given starting point. ' +
    'Accepts either coordinates or a place/address name. If an address is provided, this tool will internally convert ' +
    'it to coordinates. Useful for finding reachable areas for driving, walking, or cycling.';

  readonly annotations = {
    title: 'Isochrone Calculator',
    readOnlyHint: true,
    openWorldHint: true,
  };

  constructor() {
    super({ inputSchema: IsochroneParametersSchema });
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as IsochroneParameters;
    this.log('info', `Executing ${this.name}`);
    const isochroneResponse = await getIsochroneContent(input);
    return this.textResponse(isochroneResponse);
  }
}
