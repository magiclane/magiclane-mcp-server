/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Coordinates, WaypointResponse } from '../schemas/waypoints-parameters.js';
import type {
  StopOptimizationResponse,
  VRPOptimizationPayload,
  VRPOrder,
} from '../schemas/stop-optimization-parameters.js';
import {
  DEFAULT_VRP_CONFIG,
  DEFAULT_VRP_VEHICLE,
  DEFAULT_VRP_VEHICLE_CONSTRAINTS,
  DEFAULT_VRP_ORDER_PARAMS,
} from '../schemas/stop-optimization-parameters.js';

import { isErrorResponse } from '../types/index.js';
import type { ErrorResponse } from '../types/index.js';
import { fetchApiResponse, fetchGetApiResponse, wrapError, createErrorResponse } from '../utils/requests.js';
import { API_ENDPOINTS, HTTP_CONFIG, WAYPOINT_DEFAULTS } from '../config/constants.js';

/** VRP solution result structure */
interface VRPSolutionResult {
  routes?: {
    orders: {
      alias: string;
      location: [number, number];
      customData: string;
    }[];
  }[];
}

/**
 * Converts a waypoint element to VRP order format.
 *
 * Transforms waypoint data into the order structure required by the
 * VRP optimization API, including location coordinates, time windows,
 * and service parameters.
 *
 * @param {WaypointResponse} waypointElement - Waypoint element with coordinates and metadata
 * @param {number} orderId - Unique identifier for the order
 * @returns {VRPOrder} VRP-formatted order object
 */
function convertWaypointToVrpOrder(waypointElement: WaypointResponse, orderId: number): VRPOrder {
  return {
    alias: waypointElement.name,
    location: [waypointElement.coordinates[1], waypointElement.coordinates[0]], // [lat, lng] format for API
    ...DEFAULT_VRP_ORDER_PARAMS,
    customData: orderId,
  };
}

/**
 * Builds the base VRP optimization payload structure.
 *
 * Creates the foundational configuration for route optimization including
 * starting point, destination, vehicle specifications, and optimization
 * parameters. Configured for stop sequencing optimization.
 *
 * @param {WaypointResponse} startingPoint - Route origin waypoint with coordinates
 * @param {WaypointResponse} endPoint - Route destination waypoint with coordinates
 * @returns {VRPOptimizationPayload} Base VRP payload structure ready for order insertion
 */
function buildVrpPayload(startingPoint: WaypointResponse, endPoint: WaypointResponse): VRPOptimizationPayload {
  return {
    configurationParameters: DEFAULT_VRP_CONFIG,
    orders: [],
    departures: [
      {
        alias: 'Starting point',
        location: [startingPoint.coordinates[1], startingPoint.coordinates[0]],
      },
    ],
    destinations: [
      {
        alias: 'End point',
        location: [endPoint.coordinates[1], endPoint.coordinates[0]],
      },
    ],
    vehicles: [DEFAULT_VRP_VEHICLE],
    vehiclesConstraints: [
      {
        ...DEFAULT_VRP_VEHICLE_CONSTRAINTS,
        startDate: Math.floor(Date.now() / 1000),
      },
    ],
    matrixBuildType: 1,
  };
}

/**
 * Optimizes the order of stops along a route using VRP algorithms.
 *
 * Main service function that takes waypoints and potential stops, submits them
 * to the VRP optimization service, and returns the optimally ordered sequence.
 * Combines user-defined waypoints with discovered stops for comprehensive
 * route optimization.
 *
 * @param {WaypointResponse[]} foundPOIs - Array of discovered stops/POIs along the route to be included in optimization
 * @param {WaypointResponse[]} fixedWaypoints - Existing route waypoints including start and end points
 * @returns {Promise<WaypointResponse[] | ErrorResponse>} Promise resolving to optimally ordered array of stops
 */
export async function orderStopsViaVRPOptimization(
  foundPOIs: WaypointResponse[],
  fixedWaypoints: WaypointResponse[]
): Promise<WaypointResponse[] | ErrorResponse> {
  const startingPoint = fixedWaypoints[0];
  const endPoint = fixedWaypoints[fixedWaypoints.length - 1];
  const payload = buildVrpPayload(startingPoint, endPoint);

  // Every order, by order id: the discovered POIs, then the mandatory intermediate waypoints.
  // A copy, so the caller's array is left as it was.
  const ordered: WaypointResponse[] = [...foundPOIs];

  // Add discovered elements as VRP orders
  let orderId = 0;
  for (const element of foundPOIs) {
    const vrpOrder = convertWaypointToVrpOrder(element, orderId++);
    payload.orders.push(vrpOrder);
  }

  // Add intermediate waypoints as mandatory orders
  for (let i = 1; i < fixedWaypoints.length - 1; i++) {
    const waypointOrder = convertWaypointToVrpOrder(fixedWaypoints[i], orderId++);
    ordered.push(fixedWaypoints[i]);
    payload.orders.push(waypointOrder);
  }

  // Submit to VRP optimization service
  const optimizeResult = await fetchApiResponse<StopOptimizationResponse>(
    API_ENDPOINTS.FLEET_MANAGEMENT.OPTIMIZE,
    payload
  );
  if (isErrorResponse(optimizeResult)) {
    return wrapError('VRP optimization request failed', optimizeResult);
  }

  let optimizationStatus: StopOptimizationResponse = optimizeResult;

  let attempts = 0;
  const maxAttempts = HTTP_CONFIG.VRP_POLLING.MAX_ATTEMPTS;

  while (optimizationStatus && optimizationStatus.status !== 2 && optimizationStatus.status !== 3) {
    if (attempts++ >= maxAttempts) {
      return wrapError('VRP optimization request timed out', createErrorResponse('Timeout', 504));
    }

    // Wait for polling interval before status update
    await new Promise((resolve) => setTimeout(resolve, HTTP_CONFIG.VRP_POLLING.POLL_INTERVAL_MS));

    const currentStatus = await fetchGetApiResponse<StopOptimizationResponse>(
      `${API_ENDPOINTS.FLEET_MANAGEMENT.STATUS}/${optimizationStatus.id}`
    );
    if (isErrorResponse(currentStatus)) {
      return wrapError('Failed to poll optimization status', currentStatus);
    }
    optimizationStatus = currentStatus as StopOptimizationResponse;
  }

  // A finished request is not necessarily a solved one: since API 1.4.0 a request that ends with
  // an error also has status 2, with `failed: true` and the reason in `message`.
  if (optimizationStatus.failed || optimizationStatus.status === 3) {
    const reason = optimizationStatus.failed ? 'failed' : 'was cancelled';
    return createErrorResponse(
      `VRP optimization ${reason}${optimizationStatus.message ? `: ${optimizationStatus.message}` : ''}`,
      502
    );
  }

  const result = await fetchGetApiResponse<VRPSolutionResult>(
    `${API_ENDPOINTS.FLEET_MANAGEMENT.OPTIMIZE}/${optimizationStatus.solutionId}/solution`
  );
  if (isErrorResponse(result)) {
    return wrapError('Failed to retrieve optimization solution', result);
  }

  const resultData = result as VRPSolutionResult;
  if (!resultData || !resultData.routes || resultData.routes.length === 0) {
    return createErrorResponse('Unable to optimize stops along the route.', 500);
  }

  // Transform optimized results back to waypoint format
  const optimizedWaypoints: WaypointResponse[] = resultData.routes[0].orders.map(({ alias, location, customData }) => ({
    name: alias,
    coordinates: [location[1], location[0]] as Coordinates, // Convert back to object format
    description: ordered[Number(customData)]?.description ?? WAYPOINT_DEFAULTS.DESCRIPTION,
    address: ordered[Number(customData)]?.address ?? WAYPOINT_DEFAULTS.ADDRESS,
    contact: ordered[Number(customData)]?.contact,
    native_name: ordered[Number(customData)]?.native_name ?? WAYPOINT_DEFAULTS.NATIVE_NAME,
  }));

  return optimizedWaypoints;
}
