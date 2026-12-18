/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Configuration parameters for VRP (Vehicle Routing Problem) optimization.
 * These settings control how the optimization algorithm processes and sequences stops.
 */
export interface VRPConfigurationParameters {
  /** Name/label for the optimization request */
  name: string;
  /** Whether to ignore time window constraints */
  ignoreTimeWindow: boolean;
  /** Whether to allow dropping orders if they cannot be fulfilled */
  allowDroppingOrders: boolean;
  /** Whether to group orders together */
  groupingOrders: boolean;
  /** Balance routes criterion (0 = disabled) */
  balancedRoutes: number;
  /** Optimization criterion (0 = time-based, 1 = distance-based) */
  optimizationCriterion: number;
  /** Arrange criterion for order sequencing */
  arrangeCriterion: number;
  /** Optimization quality level (0 = low, 1 = medium, 2 = high) */
  optimizationQuality: number;
  /** Maximum time to spend optimizing in seconds */
  maxTimeToOptimize: number;
  /** Maximum wait time allowed in seconds */
  maxWaitTime: number;
  /** Route type (2 = road routing) */
  routeType: number;
  /** Restrictions flags */
  restrictions: number;
  /** Distance unit (0 = kilometers, 1 = miles) */
  distanceUnit: number;
}

/**
 * Vehicle specification for VRP optimization.
 */
export interface VRPVehicle {
  /** Vehicle name/identifier */
  name: string;
  /** Vehicle type identifier */
  type: number;
  /** Maximum load weight capacity */
  maxLoadWeight: number;
  /** Maximum load volume capacity */
  maxLoadCube: number;
  /** Start time in minutes from midnight (0 = 00:00) */
  startTime: number;
  /** End time in minutes from midnight (1439 = 23:59) */
  endTime: number;
  /** Vehicle license plate */
  licensePlate: string;
  /** Fuel consumption (L/100km or mpg) */
  consumption: number;
}

/**
 * Vehicle constraints for VRP optimization.
 */
export interface VRPVehicleConstraints {
  /** Start date as Unix timestamp */
  startDate: number;
  /** Maximum number of packages allowed */
  maxNumberOfPackages: number;
  /** Minimum number of orders */
  minNumberOfOrders: number;
  /** Maximum number of orders */
  maxNumberOfOrders: number;
  /** Minimum distance constraint */
  minDistance: number;
  /** Maximum distance constraint */
  maxDistance: number;
  /** Maximum revenue constraint */
  maxRevenue: number;
}

/**
 * Location point for VRP (departure, destination, or order location).
 */
export interface VRPLocation {
  /** Location alias/name */
  alias: string;
  /** Location coordinates [latitude, longitude] */
  location: number[];
}

/**
 * Order/stop in VRP optimization.
 */
export interface VRPOrder extends VRPLocation {
  /** Order type identifier */
  type: number;
  /** Number of packages for this order */
  numberOfPackages: number;
  /** Weight of the order */
  weight: number;
  /** Volume/cube of the order */
  cube: number;
  /** Time window [start, end] in minutes from midnight */
  timeWindow: number[];
  /** Service time required at this stop in minutes */
  serviceTime: number;
  /** Revenue for completing this order */
  revenue: number;
  /** Priority level (1 = highest) */
  priority: number;
  /** Custom data/identifier for the order */
  customData: number | string;
}

/**
 * Complete VRP optimization payload.
 */
export interface VRPOptimizationPayload {
  configurationParameters: VRPConfigurationParameters;
  orders: VRPOrder[];
  departures: VRPLocation[];
  destinations: VRPLocation[];
  vehicles: VRPVehicle[];
  vehiclesConstraints: VRPVehicleConstraints[];
  matrixBuildType: number;
}

/**
 * Default VRP configuration parameters for route stop optimization.
 */
export const DEFAULT_VRP_CONFIG: VRPConfigurationParameters = {
  name: 'Route stops optimization',
  ignoreTimeWindow: true,
  allowDroppingOrders: true,
  groupingOrders: false,
  balancedRoutes: 0,
  optimizationCriterion: 0, // Time-based optimization
  arrangeCriterion: 0,
  optimizationQuality: 2, // High quality optimization
  maxTimeToOptimize: 300, // 5 minutes max optimization time
  maxWaitTime: 18000, // 5 hours max wait time
  routeType: 2, // Road routing
  restrictions: 0,
  distanceUnit: 0, // Kilometers
};

/**
 * Default vehicle specification for VRP optimization.
 */
export const DEFAULT_VRP_VEHICLE: VRPVehicle = {
  name: 'Vehicle',
  type: 0,
  maxLoadWeight: 60,
  maxLoadCube: 50,
  startTime: 0, // 00:00
  endTime: 1439, // 23:59
  licensePlate: 'AA-123-AA',
  consumption: 6.5, // L/100km
};

/**
 * Default vehicle constraints for VRP optimization.
 */
export const DEFAULT_VRP_VEHICLE_CONSTRAINTS: Omit<VRPVehicleConstraints, 'startDate'> = {
  maxNumberOfPackages: 9999999,
  minNumberOfOrders: 0,
  maxNumberOfOrders: 99999999,
  minDistance: 0,
  maxDistance: 99999999,
  maxRevenue: 99999999,
};

/**
 * Default order/stop parameters for VRP optimization.
 */
export const DEFAULT_VRP_ORDER_PARAMS = {
  type: 1,
  numberOfPackages: 0,
  weight: 0,
  cube: 0,
  timeWindow: [0, 1439] as [number, number], // 00:00 to 23:59
  serviceTime: 0,
  revenue: 2.9,
  priority: 1,
};

/**
 * Stop optimization operation status response interface
 *
 * Defines the structure for stop optimization operation tracking,
 * including operation ID, status, and timing information.
 */
export interface StopOptimizationResponse {
  /** Operation identifier */
  id: number;
  /** Solution identifier for the optimization */
  solutionId: number;
  /** Operation status code (0=created, 1=pending, 2=finished, 3=cancelled) */
  status: number;
  /** Since API 1.4.0: true when the request finished (status 2) with an error */
  failed?: boolean;
  /** Status message describing current operation state; the reason when the request failed */
  message: string;
  /** Unix timestamp when operation was created */
  creationTimestamp: number;
}
