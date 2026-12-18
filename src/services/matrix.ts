/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { MatrixAPIResponse, MatrixParameters, MatrixResponse } from '../schemas/matrix-parameters.js';
import type { Coordinates } from '../schemas/waypoints-parameters.js';
import { createErrorResponse, fetchApiResponse, wrapError } from '../utils/requests.js';
import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse } from '../types/index.js';
import { API_ENDPOINTS } from '../config/constants.js';
import { getCoordinateLocation } from './search.js';

/**
 * Computes the road distance and travel time between every pair of waypoints.
 *
 * Waypoints given as place names are resolved to coordinates first (concurrently), then one
 * Matrix API request returns both N x N matrices. The bike profile is sent only for bike
 * transport: the API rejects it for the other modes.
 *
 * @param {MatrixParameters} parameters - The waypoints, transport mode and optional bike profile
 * @returns {Promise<MatrixResponse | ErrorResponse>} The waypoints used and the distance (meters) and
 *   duration (seconds) matrices, or an error
 */
export async function getDistanceMatrix(parameters: MatrixParameters): Promise<MatrixResponse | ErrorResponse> {
  const resolved = await Promise.all(parameters.waypoints.map((waypoint) => getCoordinateLocation(waypoint)));
  const failedIndex = resolved.findIndex(isErrorResponse);
  if (failedIndex !== -1) {
    return wrapError(`Unable to resolve waypoint ${failedIndex}`, resolved[failedIndex] as ErrorResponse);
  }
  const waypoints = resolved as Coordinates[];

  const payload = {
    transport: parameters.transport,
    waypoints,
    ...(parameters.transport === 'bike' && parameters.profile && { profile: parameters.profile }),
  };

  const result = await fetchApiResponse<MatrixAPIResponse>(API_ENDPOINTS.MATRIX, payload);
  if (isErrorResponse(result)) {
    return wrapError('Matrix API request failed', result);
  }

  const { distances, durations } = result;
  const isMatrix = (matrix: unknown): matrix is (number | null)[][] =>
    Array.isArray(matrix) && matrix.length === waypoints.length && matrix.every(Array.isArray);
  if (!isMatrix(distances) || !isMatrix(durations)) {
    return createErrorResponse('Invalid response format from the Matrix API', 502);
  }

  return {
    waypoints: waypoints.map((coordinates, index) => ({ index, coordinates })),
    distances,
    durations,
  };
}
