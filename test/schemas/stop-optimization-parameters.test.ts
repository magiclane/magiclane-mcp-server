/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  VRPConfigurationParametersSchema,
  VRPVehicleSchema,
  VRPOrderSchema,
  VRPOptimizationPayloadSchema,
  StopOptimizationResponseSchema,
  DEFAULT_VRP_CONFIG,
  DEFAULT_VRP_VEHICLE,
  DEFAULT_VRP_VEHICLE_CONSTRAINTS,
  DEFAULT_VRP_ORDER_PARAMS,
} from '../../src/schemas/stop-optimization-parameters.js';

describe('Stop Optimization Parameters Schema', () => {
  it('should validate VRP configuration parameters', () => {
    const validConfig = {
      name: 'Route stops optimization',
      ignoreTimeWindow: true,
      allowDroppingOrders: true,
      groupingOrders: false,
      balancedRoutes: 0,
      optimizationCriterion: 0,
      arrangeCriterion: 0,
      optimizationQuality: 2,
      maxTimeToOptimize: 300,
      maxWaitTime: 18000,
      routeType: 2,
      restrictions: 0,
      distanceUnit: 0,
    };

    const result = VRPConfigurationParametersSchema.safeParse(validConfig);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.optimizationQuality).toBe(2);
      expect(result.data.optimizationCriterion).toBe(0);
    }
  });

  it('should reject invalid optimization quality', () => {
    const invalidConfig = {
      ...DEFAULT_VRP_CONFIG,
      optimizationQuality: 5, // Max is 2
    };

    const result = VRPConfigurationParametersSchema.safeParse(invalidConfig);
    expect(result.success).toBe(false);
  });

  it('should reject negative maxTimeToOptimize', () => {
    const invalidConfig = {
      ...DEFAULT_VRP_CONFIG,
      maxTimeToOptimize: -100,
    };

    const result = VRPConfigurationParametersSchema.safeParse(invalidConfig);
    expect(result.success).toBe(false);
  });

  it('should validate VRP vehicle specification', () => {
    const validVehicle = {
      name: 'Delivery Van',
      type: 0,
      maxLoadWeight: 1000,
      maxLoadCube: 15,
      startTime: 480, // 08:00
      endTime: 1020, // 17:00
      licensePlate: 'AB-123-CD',
      consumption: 8.5,
    };

    const result = VRPVehicleSchema.safeParse(validVehicle);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.name).toBe('Delivery Van');
      expect(result.data.startTime).toBe(480);
      expect(result.data.endTime).toBe(1020);
    }
  });

  it('should reject invalid vehicle time range', () => {
    const invalidVehicle = {
      ...DEFAULT_VRP_VEHICLE,
      startTime: -10, // Should be >= 0
    };

    const result = VRPVehicleSchema.safeParse(invalidVehicle);
    expect(result.success).toBe(false);
  });

  it('should reject vehicle with endTime > 1439', () => {
    const invalidVehicle = {
      ...DEFAULT_VRP_VEHICLE,
      endTime: 1500, // Should be <= 1439 (23:59)
    };

    const result = VRPVehicleSchema.safeParse(invalidVehicle);
    expect(result.success).toBe(false);
  });

  it('should validate VRP order specification', () => {
    const validOrder = {
      alias: 'Stop at Restaurant',
      location: [48.8566, 2.3522], // [lat, lng]
      type: 1,
      numberOfPackages: 3,
      weight: 15,
      cube: 2.5,
      timeWindow: [540, 720] as [number, number], // 09:00 to 12:00
      serviceTime: 15,
      revenue: 50,
      priority: 1,
      customData: 1,
    };

    const result = VRPOrderSchema.safeParse(validOrder);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.alias).toBe('Stop at Restaurant');
      expect(result.data.location).toEqual([48.8566, 2.3522]);
      expect(result.data.timeWindow).toEqual([540, 720]);
    }
  });

  it('should reject order with invalid coordinates', () => {
    const invalidOrder = {
      alias: 'Invalid Stop',
      location: { latitude: 48.8566 }, // Missing longitude
      type: 1,
      numberOfPackages: 1,
      weight: 5,
      cube: 1,
      timeWindow: [0, 1439] as [number, number],
      serviceTime: 10,
      revenue: 20,
      priority: 1,
      customData: 1,
    };

    const result = VRPOrderSchema.safeParse(invalidOrder);
    expect(result.success).toBe(false);
  });

  it('should validate complete VRP optimization payload', () => {
    const validPayload = {
      configurationParameters: DEFAULT_VRP_CONFIG,
      orders: [
        {
          alias: 'Stop 1',
          location: [48.8566, 2.3522],
          ...DEFAULT_VRP_ORDER_PARAMS,
          customData: 1,
        },
      ],
      departures: [
        {
          alias: 'Start',
          location: [48.8566, 2.3522],
        },
      ],
      destinations: [
        {
          alias: 'End',
          location: [48.8584, 2.2945],
        },
      ],
      vehicles: [DEFAULT_VRP_VEHICLE],
      vehiclesConstraints: [
        {
          ...DEFAULT_VRP_VEHICLE_CONSTRAINTS,
          startDate: 1733328000,
        },
      ],
      matrixBuildType: 0,
    };

    const result = VRPOptimizationPayloadSchema.safeParse(validPayload);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.vehicles).toHaveLength(1);
      expect(result.data.orders).toHaveLength(1);
    }
  });

  it('should validate stop optimization response', () => {
    const validResponse = {
      id: 12345,
      solutionId: 67890,
      status: 2, // completed
      message: 'Optimization completed successfully',
      creationTimestamp: 1733328000,
    };

    const result = StopOptimizationResponseSchema.safeParse(validResponse);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.id).toBe(12345);
      expect(result.data.status).toBe(2);
    }
  });

  it('should reject stop optimization response with invalid status', () => {
    const invalidResponse = {
      id: 12345,
      solutionId: 67890,
      status: 5, // Max is 3
      message: 'Invalid status',
      creationTimestamp: 1733328000,
    };

    const result = StopOptimizationResponseSchema.safeParse(invalidResponse);
    expect(result.success).toBe(false);
  });

  it('should use default VRP configuration values', () => {
    expect(DEFAULT_VRP_CONFIG.optimizationQuality).toBe(2);
    expect(DEFAULT_VRP_CONFIG.maxTimeToOptimize).toBe(300);
    expect(DEFAULT_VRP_CONFIG.distanceUnit).toBe(0);
  });

  it('should use default VRP vehicle values', () => {
    expect(DEFAULT_VRP_VEHICLE.name).toBe('Vehicle');
    expect(DEFAULT_VRP_VEHICLE.startTime).toBe(0);
    expect(DEFAULT_VRP_VEHICLE.endTime).toBe(1439);
  });

  it('should use default VRP order parameters', () => {
    expect(DEFAULT_VRP_ORDER_PARAMS.type).toBe(1);
    expect(DEFAULT_VRP_ORDER_PARAMS.timeWindow).toEqual([0, 1439]);
    expect(DEFAULT_VRP_ORDER_PARAMS.priority).toBe(1);
  });
});
