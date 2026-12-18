/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import { BaseTool } from './base-tool.js';
import type { MatrixParameters } from '../schemas/matrix-parameters.js';
import { MatrixParametersSchema, MatrixResponseSchema } from '../schemas/matrix-parameters.js';
import { getDistanceMatrix } from '../services/matrix.js';
import { isErrorResponse } from '../types/index.js';

/**
 * Distance matrix tool - road distance and travel time between every pair of locations
 */
export class DistanceMatrixTool extends BaseTool<typeof MatrixParametersSchema, typeof MatrixResponseSchema> {
  readonly name = 'distance_matrix';

  readonly description =
    'Compute the road distance and the travel time between every pair of 2 to 25 locations in one call. ' +
    'Returns two N x N matrices: `distances` in METERS and `durations` in SECONDS, where row i is FROM waypoint i ' +
    'and column j is TO waypoint j (A to B can differ from B to A because of one-way streets). A pair with no ' +
    'route is null. Accepts coordinates or place/address names. ' +
    'Use it to compare many origins and destinations at once: the nearest depot or vehicle for each customer, ' +
    'the closest of several candidates, or the input of a delivery plan. Every value is the fastest route for ' +
    'the transport mode (car, truck, pedestrian or bike); avoidances and vehicle sizes are not supported. ' +
    'For one route with its directions use the `route_planner` tool instead.';

  readonly annotations = {
    title: 'Distance Matrix',
    readOnlyHint: true,
    openWorldHint: true,
  };

  constructor() {
    super({ inputSchema: MatrixParametersSchema, outputSchema: MatrixResponseSchema });
  }

  async run(
    rawInput: unknown,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    _extra?: RequestHandlerExtra<any, any>
  ): Promise<CallToolResult> {
    const input = rawInput as MatrixParameters;
    this.log('info', `Executing ${this.name}`);
    const matrix = await getDistanceMatrix(input);
    if (isErrorResponse(matrix)) return this.errorResponse(matrix);
    return this.structuredResponse(matrix);
  }
}
