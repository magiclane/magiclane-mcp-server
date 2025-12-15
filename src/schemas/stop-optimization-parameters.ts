/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';

/**
 * Configuration parameters for VRP (Vehicle Routing Problem) optimization.
 * These settings control how the optimization algorithm processes and sequences stops.
 */
export const VRPConfigurationParametersSchema = z.object({
  name: z.string().describe('Name/label for the optimization request'),
  ignoreTimeWindow: z.boolean().describe('Whether to ignore time window constraints'),
  allowDroppingOrders: z.boolean().describe('Whether to allow dropping orders if they cannot be fulfilled'),
  groupingOrders: z.boolean().describe('Whether to group orders together'),
  balancedRoutes: z.number().describe('Balance routes criterion (0 = disabled)'),
  optimizationCriterion: z.number().describe('Optimization criterion (0 = time-based, 1 = distance-based)'),
  arrangeCriterion: z.number().describe('Arrange criterion for order sequencing'),
  optimizationQuality: z.number().min(0).max(2).describe('Optimization quality level (0 = low, 1 = medium, 2 = high)'),
  maxTimeToOptimize: z.number().positive().describe('Maximum time to spend optimizing in seconds'),
  maxWaitTime: z.number().positive().describe('Maximum wait time allowed in seconds'),
  routeType: z.number().describe('Route type (2 = road routing)'),
  restrictions: z.number().describe('Restrictions flags'),
  distanceUnit: z.number().describe('Distance unit (0 = kilometers, 1 = miles)'),
});

export type VRPConfigurationParameters = z.infer<typeof VRPConfigurationParametersSchema>;

/**
 * Vehicle specification for VRP optimization.
 */
export const VRPVehicleSchema = z.object({
  name: z.string().describe('Vehicle name/identifier'),
  type: z.number().describe('Vehicle type identifier'),
  maxLoadWeight: z.number().positive().describe('Maximum load weight capacity'),
  maxLoadCube: z.number().positive().describe('Maximum load volume capacity'),
  startTime: z.number().min(0).max(1439).describe('Start time in minutes from midnight (0 = 00:00)'),
  endTime: z.number().min(0).max(1439).describe('End time in minutes from midnight (1439 = 23:59)'),
  licensePlate: z.string().describe('Vehicle license plate'),
  consumption: z.number().positive().describe('Fuel consumption (L/100km or mpg)'),
});

export type VRPVehicle = z.infer<typeof VRPVehicleSchema>;

/**
 * Vehicle constraints for VRP optimization.
 */
export const VRPVehicleConstraintsSchema = z.object({
  startDate: z.number().describe('Start date as Unix timestamp'),
  maxNumberOfPackages: z.number().positive().describe('Maximum number of packages allowed'),
  minNumberOfOrders: z.number().nonnegative().describe('Minimum number of orders'),
  maxNumberOfOrders: z.number().positive().describe('Maximum number of orders'),
  minDistance: z.number().nonnegative().describe('Minimum distance constraint'),
  maxDistance: z.number().positive().describe('Maximum distance constraint'),
  maxRevenue: z.number().positive().describe('Maximum revenue constraint'),
});

export type VRPVehicleConstraints = z.infer<typeof VRPVehicleConstraintsSchema>;

/**
 * Location point for VRP (departure, destination, or order location).
 */
export const VRPLocationSchema = z.object({
  alias: z.string().describe('Location alias/name'),
  location: z.array(z.number()).describe('Location coordinates'),
});

export type VRPLocation = z.infer<typeof VRPLocationSchema>;

/**
 * Order/stop in VRP optimization.
 */
export const VRPOrderSchema = VRPLocationSchema.extend({
  type: z.number().describe('Order type identifier'),
  numberOfPackages: z.number().nonnegative().describe('Number of packages for this order'),
  weight: z.number().nonnegative().describe('Weight of the order'),
  cube: z.number().nonnegative().describe('Volume/cube of the order'),
  timeWindow: z.array(z.number()).describe('Time window [start, end] in minutes from midnight'),
  serviceTime: z.number().nonnegative().describe('Service time required at this stop in minutes'),
  revenue: z.number().describe('Revenue for completing this order'),
  priority: z.number().positive().describe('Priority level (1 = highest)'),
  customData: z.union([z.number(), z.string()]).describe('Custom data/identifier for the order'),
});

export type VRPOrder = z.infer<typeof VRPOrderSchema>;

/**
 * Complete VRP optimization payload.
 */
export const VRPOptimizationPayloadSchema = z.object({
  configurationParameters: VRPConfigurationParametersSchema,
  orders: z.array(VRPOrderSchema),
  departures: z.array(VRPLocationSchema),
  destinations: z.array(VRPLocationSchema),
  vehicles: z.array(VRPVehicleSchema),
  vehiclesConstraints: z.array(VRPVehicleConstraintsSchema),
  matrixBuildType: z.number(),
});

export type VRPOptimizationPayload = z.infer<typeof VRPOptimizationPayloadSchema>;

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
  timeWindow: [0, 1439] as number[], // 00:00 to 23:59
  serviceTime: 0,
  revenue: 2.9,
  priority: 1,
};

/**
 * Stop optimization operation status response schema
 *
 * Defines the structure for stop optimization operation tracking,
 * including operation ID, status, and timing information.
 */
export const StopOptimizationResponseSchema = z.object({
  id: z.number().describe('Operation identifier'),

  solutionId: z.number().describe('Solution identifier for the optimization'),

  status: z.number().min(0).max(3).describe('Operation status code (0=created, 1=pending, 2=completed, 3=cancelled)'),

  message: z.string().describe('Status message describing current operation state'),

  creationTimestamp: z.number().describe('Unix timestamp when operation was created'),
});

/**
 * Type definitions of the stop optimization operation status response
 */
export type StopOptimizationResponse = z.infer<typeof StopOptimizationResponseSchema>;
