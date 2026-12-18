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

    const result = VehicleSpecSchema.safeParse(params);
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

    const result = VehicleSpecSchema.safeParse(params);
    expect(result.success).toBe(false);
  });

  it('accepts the full EV model of the Routing API', () => {
    const ev = {
      batt_capacity: 78000,
      consumption: 156,
      battery_health: 0.9,
      charge: 600,
      dc_max_power: 170000,
      ac_max_power: 11000,
      charging_curve: [
        [0.1, 170000],
        [0.8, 60000],
      ],
      outside_temperature: -10,
      outside_temperature_fallback: 20,
      heat_pump: true,
      aux_power: 0,
      preheated_at_departure: false,
      min_charger_power: 50000,
      charge_stops_bias: 'more',
      excluded_chargers: ['dotnl:NL*FAS*50758'],
      use_live_charger_status: true,
      use_opening_hours: true,
      charging_stops: false,
      charger_ports: [
        'type3a',
        'type3c',
        'iec60309_1p16',
        'iec60309_3p16',
        'iec60309_3p32',
        'domestic_ef',
        'domestic_h',
      ],
    };

    const result = EVParametersSchema.safeParse(ev);

    expect(result.success).toBe(true);
    expect(result.data).toEqual(ev);
  });

  it('needs no range when the energy model is given', () => {
    expect(EVParametersSchema.safeParse({ batt_capacity: 78000, consumption: 156 }).success).toBe(true);
  });

  it.each([
    ['an unknown charger port', { charger_ports: ['schuko'] }],
    ['a battery health of 0', { battery_health: 0 }],
    ['a battery health above 1', { battery_health: 1.1 }],
    ['a temperature above 60 °C', { outside_temperature: 61 }],
    ['a consumption below 50 Wh/km', { consumption: 40 }],
    ['a negative auxiliary load', { aux_power: -1 }],
    ['an unknown charging-stop bias', { charge_stops_bias: 'fastest' }],
    ['a charging curve point of three numbers', { charging_curve: [[0.1, 1000, 2]] }],
  ])('rejects %s', (_name, ev) => {
    expect(EVParametersSchema.safeParse(ev).success).toBe(false);
  });
});
