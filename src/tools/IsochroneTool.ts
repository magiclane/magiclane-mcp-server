/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ToolResult } from './BaseTool.js';
import { BaseTool } from './BaseTool.js';
import type { IsochroneParameters } from '../schemas/isochrone-parameters.js';
import { IsochroneParametersSchema } from '../schemas/isochrone-parameters.js';
import { getIsochroneContent, getIsochroneFrame } from '../services/isochrone.js';
import { isErrorResponse } from '../types/index.js';

/**
 * Isochrone calculation tool - generates reachability polygons
 */
export class IsochroneTool extends BaseTool<typeof IsochroneParametersSchema> {
  readonly name = 'magiclane-isochrone_calculator';

  readonly description =
    'Generate isochrone polygons (areas reachable within a certain time or distance) from a given starting point. ' +
    'Accepts either coordinates or a place/address name. If an address is provided, this tool will internally convert ' +
    'it to coordinates. Useful for finding reachable areas for driving, walking, or cycling.';

  readonly schema = IsochroneParametersSchema;

  protected async execute(input: IsochroneParameters): Promise<ToolResult> {
    if (!input.should_render_polygons) {
      const isochroneResponse = await getIsochroneContent(input);
      return this.textResponse(isochroneResponse);
    }

    const isochroneResponse = await getIsochroneFrame(input);

    if (isErrorResponse(isochroneResponse)) {
      return this.textResponse(isochroneResponse);
    }

    if (!isochroneResponse.data) {
      return this.textResponse({ error: 'No isochrone image available.' });
    }

    return this.imageResponse(new Uint8Array(isochroneResponse.data));
  }
}
