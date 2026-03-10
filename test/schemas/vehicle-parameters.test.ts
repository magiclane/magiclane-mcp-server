/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { EVParametersSchema, VehicleSpecSchema } from '../../src/schemas/vehicle-parameters.js';

describe('VehicleSpecSchema', () => {
  it('should validate basic vehicle parameters', () => {
    const params = {
      mass: 1500,
      height: 180,
      width: 200,
      length: 450,
    };

    const result = VehicleSpecSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should validate EV parameters', () => {
    const params = {
      fuel: 'electric',
      ev: {
        batt_capacity: 60000,
        departure_soc: 0.8,
        destination_soc: 0.2,
        chargerArrival_soc: 0.15,
        chargerDeparture_soc: 0.8,
        charger_ports: ['ccs2', 'type2'],
        charger_overhead: 10,
        range: 30000,
      },
    };

    const result = VehicleSpecSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should validate truck parameters', () => {
    const params = {
      mass: 18000,
      axle: 8000,
      height: 400,
      width: 250,
      length: 1600,
      speed: 25,
      fuel: 'diesel',
    };

    const result = VehicleSpecSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should validate bike profile', () => {
    const params = {
      profile: 'city',
      mass: 15,
    };

    const result = VehicleSpecSchema.safeParse(params);
    expect(result.success).toBe(true);
  });

  it('should reject invalid fuel type', () => {
    const params = {
      fuel: 'nuclear',
    };

    const result = VehicleSpecSchema.safeParse(params);
    expect(result.success).toBe(false);
  });

  it('should reject invalid mass', () => {
    const params = {
      mass: -100,
    };

    const result = VehicleSpecSchema.safeParse(params);
    expect(result.success).toBe(false);
  });

  it('should reject out of range dimensions', () => {
    const params = {
      height: 600, // Too tall
    };

    const result = VehicleSpecSchema.safeParse(params);
    expect(result.success).toBe(false);
  });

  it('should reject invalid EV battery capacity', () => {
    const params = {
      fuel: 'electric',
      ev: {
        batt_capacity: 50, // Too small
        charger_ports: ['type2'],
      },
    };

    const result = EVParametersSchema.safeParse(params);
    expect(result.success).toBe(false);
  });

  it('should reject invalid SOC values', () => {
    const params = {
      fuel: 'electric',
      ev: {
        batt_capacity: 60000,
        departure_soc: 1.5, // Out of range
        charger_ports: ['type2'],
      },
    };

    const result = EVParametersSchema.safeParse(params);
    expect(result.success).toBe(false);
  });
});
