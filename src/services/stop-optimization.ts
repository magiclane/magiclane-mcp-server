/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import type { WaypointResponse } from '../schemas/search-parameters.js';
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
import { fetchApiResponse, fetchGetApiResponse, wrapError } from '../utils/requests.js';

/** MagicLane fleet management API endpoint for route optimization */
const STOP_OPTIMIZER_URL = 'https://fleetmanagement.magiclaneapis.com/v1/optimize';
const STOP_OPTIMIZER_STATUS_URL = 'https://fleetmanagement.magiclaneapis.com/v1/requests';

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
 * @param waypointElement - Waypoint element with coordinates and metadata
 * @param orderId - Unique identifier for the order
 * @returns {VRPOrder} VRP-formatted order object
 */
function convertWaypointToVrpOrder(waypointElement: WaypointResponse, orderId: number): VRPOrder {
  return {
    alias: waypointElement.name,
    location: [waypointElement.coordinates.latitude, waypointElement.coordinates.longitude], // [lat, lng] format for API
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
 * @param startingPoint - Route origin waypoint with coordinates
 * @param endPoint - Route destination waypoint with coordinates
 * @returns {VRPOptimizationPayload} Base VRP payload structure ready for order insertion
 */
function buildPayload(startingPoint: WaypointResponse, endPoint: WaypointResponse): VRPOptimizationPayload {
  return {
    configurationParameters: DEFAULT_VRP_CONFIG,
    orders: [],
    departures: [
      {
        alias: 'Starting point',
        location: [startingPoint.coordinates.latitude, startingPoint.coordinates.longitude],
      },
    ],
    destinations: [
      {
        alias: 'End point',
        location: [endPoint.coordinates.latitude, endPoint.coordinates.longitude],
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
 * @param foundPOIs - Array of discovered stops/POIs along the route to be included in optimization
 * @param fixedWaypoints - Existing route waypoints including start and end points
 * @returns {Promise<WaypointResponse[] | ErrorResponse>} Promise resolving to optimally ordered array of stops
 */
export async function orderStopsViaVRPOptimization(
  foundPOIs: WaypointResponse[],
  fixedWaypoints: WaypointResponse[]
): Promise<WaypointResponse[] | ErrorResponse> {
  const startingPoint = fixedWaypoints[0];
  const endPoint = fixedWaypoints[fixedWaypoints.length - 1];
  const payload = buildPayload(startingPoint, endPoint);

  // Add discovered elements as VRP orders
  let orderId = 0;
  for (const element of foundPOIs) {
    const vrpOrder = convertWaypointToVrpOrder(element, orderId++);
    payload.orders.push(vrpOrder);
  }

  // Add intermediate waypoints as mandatory orders
  for (let i = 1; i < fixedWaypoints.length - 1; i++) {
    const waypointOrder = convertWaypointToVrpOrder(fixedWaypoints[i], orderId++);
    foundPOIs.push(fixedWaypoints[i]);
    payload.orders.push(waypointOrder);
  }

  // Submit to VRP optimization service
  const optimizeResult = await fetchApiResponse(STOP_OPTIMIZER_URL, payload);
  if (isErrorResponse(optimizeResult)) {
    return wrapError('VRP optimization request failed', optimizeResult);
  }

  let optimizationStatus: StopOptimizationResponse = optimizeResult as StopOptimizationResponse;

  let attempts = 0;
  const maxAttempts = 60; // 30 seconds max (60 * 500ms)

  while (optimizationStatus && optimizationStatus.status !== 2 && optimizationStatus.status !== 3) {
    if (attempts++ >= maxAttempts) {
      return { error: 'VRP optimization request timed out after 30 seconds' };
    }

    // Wait 500 milliseconds before polling for status update
    await new Promise((resolve) => setTimeout(resolve, 500));

    const currentStatus = await fetchGetApiResponse(`${STOP_OPTIMIZER_STATUS_URL}/${optimizationStatus.id}`);
    if (isErrorResponse(currentStatus)) {
      return wrapError('Failed to poll optimization status', currentStatus);
    }
    optimizationStatus = currentStatus as StopOptimizationResponse;
  }

  const result = await fetchGetApiResponse(`${STOP_OPTIMIZER_URL}/${optimizationStatus.solutionId}/solution`);
  if (isErrorResponse(result)) {
    return wrapError('Failed to retrieve optimization solution', result);
  }

  const resultData = result as VRPSolutionResult;
  if (!resultData || !resultData.routes || resultData.routes.length === 0) {
    return { error: 'VRP optimization returned no routes - stops could not be ordered' };
  }

  // Transform optimized results back to waypoint format
  const optimizedWaypoints: WaypointResponse[] = resultData.routes[0].orders.map(({ alias, location, customData }) => ({
    name: alias,
    coordinates: { longitude: location[1], latitude: location[0] }, // Convert back to object format
    description: foundPOIs[Number(customData)]?.description || '',
    address: foundPOIs[Number(customData)]?.address || undefined,
    contact: foundPOIs[Number(customData)]?.contact,
    native_name: foundPOIs[Number(customData)]?.native_name || '',
  }));

  return optimizedWaypoints;
}
