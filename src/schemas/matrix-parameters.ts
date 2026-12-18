/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';
import { CoordinatesSchema, WaypointLocationSchema } from './waypoints-parameters.js';
import { INPUT_LIMITS, MATRIX_DEFAULTS } from '../config/constants.js';

/** Transport modes of the Matrix API. */
export const MatrixTransport = z.enum(['car', 'truck', 'pedestrian', 'bike']);

/** Bike profiles of the Matrix API (it has no e-bike or pedestrian profiles). */
export const MatrixBikeProfile = z.enum(['road', 'cross', 'city', 'mountain']);

/**
 * Input of the distance_matrix tool: the locations and how to travel between them.
 *
 * The Matrix API accepts nothing else (no avoidances, vehicle dimensions or departure
 * time): every value is the fastest route for the transport mode.
 */
export const MatrixParametersSchema = z.object({
  waypoints: z
    .array(WaypointLocationSchema)
    .min(MATRIX_DEFAULTS.MIN_WAYPOINTS, 'At least two waypoints are required')
    .max(INPUT_LIMITS.MAX_MATRIX_WAYPOINTS)
    .describe(
      'The locations to compare, 2 to 25. Each uses `coordinates` (preferred) or `location` to resolve a place ' +
        'name or address. The result has one row and one column per waypoint, in this order.'
    ),

  transport: MatrixTransport.default(MATRIX_DEFAULTS.TRANSPORT).describe(
    'Transport mode. Exactly one of: "car" (default), "truck", "pedestrian", "bike".'
  ),

  profile: MatrixBikeProfile.optional().describe(
    'Bike profile, used only with transport="bike": "city" (default), "road", "cross" or "mountain".'
  ),
});

/** One row of a matrix: a value per destination, `null` where no route connects the pair. */
const MatrixRowSchema = z.array(
  z.union([
    z.number().describe('Value from the row waypoint to the column waypoint'),
    z.null().describe('No route connects the two waypoints'),
  ])
);

/**
 * Output of the distance_matrix tool: the resolved waypoints and the two N x N matrices.
 * Row `i` holds the values FROM waypoint `i`, column `j` the values TO waypoint `j`.
 */
export const MatrixResponseSchema = z.object({
  waypoints: z
    .array(
      z.object({
        index: z.number().describe('Row and column of this waypoint in the matrices'),
        coordinates: CoordinatesSchema.describe('The waypoint as [longitude, latitude]'),
      })
    )
    .describe('The waypoints in matrix order, with the coordinates used'),
  distances: z
    .array(MatrixRowSchema)
    .describe('Road distance in METERS: distances[i][j] from waypoint i to waypoint j; null when unreachable'),
  durations: z
    .array(MatrixRowSchema)
    .describe('Travel time in SECONDS of the fastest route, same layout as `distances`; null when unreachable'),
});

export type MatrixParameters = z.infer<typeof MatrixParametersSchema>;
export type MatrixResponse = z.infer<typeof MatrixResponseSchema>;

/** The Matrix API answer. */
export interface MatrixAPIResponse {
  distances?: (number | null)[][];
  durations?: (number | null)[][];
}
