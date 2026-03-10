/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { ProfilePreference, FuelType } from '../types/enums.js';
import { ROUTING_DEFAULTS, VEHICLE_LIMITS } from '../config/constants.js';
import { z } from 'zod';

/**
 * EV (Electric Vehicle) specific parameters schema.
 *
 * Defines battery and charging characteristics for electric vehicles,
 * including charging ports, battery capacity, range, and state of charge (SoC) requirements.
 */
export const EVParametersSchema = z.object({
  batt_capacity: z
    .number()
    .int()
    .min(VEHICLE_LIMITS.EV.BATTERY.MIN_WH)
    .max(VEHICLE_LIMITS.EV.BATTERY.MAX_WH)
    .optional()
    .describe(
      'Total battery capacity in watt-hours (Wh). Required for electric vehicles and e-bikes to calculate \
               range and charging needs. Range: 100 Wh (e-bike) to 200,000 Wh (200 kWh, large EV)'
    ),

  departure_soc: z
    .number()
    .min(VEHICLE_LIMITS.EV.SOC.MIN)
    .max(VEHICLE_LIMITS.EV.SOC.MAX)
    .optional()
    .describe(
      'Starting battery level as a decimal between 0.0 (empty) and 1.0 (full). Used to calculate if charging stops are needed'
    ),

  chargerArrival_soc: z
    .number()
    .min(VEHICLE_LIMITS.EV.SOC.MIN)
    .max(VEHICLE_LIMITS.EV.SOC.MAX)
    .optional()
    .describe(
      'Minimum acceptable battery level when reaching a charging station, as a decimal (0.0-1.0). Acts as a safety buffer.'
    ),

  chargerDeparture_soc: z
    .number()
    .min(VEHICLE_LIMITS.EV.SOC.MIN)
    .max(VEHICLE_LIMITS.EV.SOC.MAX)
    .optional()
    .describe('Target battery level to charge up to before leaving a charging station, as a decimal (0.0-1.0).'),

  destination_soc: z.number().min(VEHICLE_LIMITS.EV.SOC.MIN).max(VEHICLE_LIMITS.EV.SOC.MAX).optional().describe(
    'Minimum required battery level upon reaching the final destination, as a decimal (0.0-1.0). \
               Ensures enough charge remains for local driving or return trip.'
  ),

  charger_overhead: z
    .number()
    .min(VEHICLE_LIMITS.EV.CHARGER_OVERHEAD_MINUTES.MIN)
    .max(VEHICLE_LIMITS.EV.CHARGER_OVERHEAD_MINUTES.MAX)
    .optional()
    .describe(
      'Additional time in minutes to add to each charging stop for non-charging activities \
               (parking, payment, cable connection, bathroom breaks). Range: 0-60 minutes'
    ),

  range: z
    .number()
    .int()
    .min(VEHICLE_LIMITS.EV.MIN_RANGE_METERS)
    .describe(
      'Maximum range in meters the vehicle can travel on a full charge. Used for EV routing to determine if charging stops are needed.'
    ),
});

/**
 * Type definition for validated EV parameters.
 */
export type EVParameters = z.infer<typeof EVParametersSchema>;

/**
 * Vehicle specification parameters schema.
 *
 * Defines comprehensive vehicle characteristics including dimensions, weight,
 * performance, fuel type, and EV-specific parameters for accurate routing.
 */
export const VehicleSpecSchema = z.object({
  profile: ProfilePreference.optional().describe(
    "Specialized routing profile that affects route preferences based on terrain and vehicle type. \
        For regular bikes use: 'city' (urban/flat), 'road' (paved/fast), 'cross' (mixed terrain), 'mountain' (off-road). \
        For e-bikes add '_pedelec' suffix (max 25km/h) or '_spedelec' (max 45km/h). \
        For walking use: 'walk' (standard) or 'hike' (trail-focused)"
  ),

  mass: z.number().int().min(VEHICLE_LIMITS.MASS.MIN_KG).max(VEHICLE_LIMITS.MASS.MAX_KG).optional().describe(
    'Total vehicle weight in kilograms, including cargo. Affects routing by avoiding roads with weight restrictions \
               and calculating energy consumption for EVs. Range: 5 kg (bicycle) to 60,000 kg (heavy truck)'
  ),

  speed: z.number().min(VEHICLE_LIMITS.SPEED.MIN_MS).max(VEHICLE_LIMITS.SPEED.MAX_MS).optional().describe(
    'Expected cruising speed in meters per second (m/s). For trucks, this represents the maximum speed capability \
             which affects route selection to avoid high-speed roads the vehicle cannot safely travel. Range: 0.1 m/s (0.36 km/h)\
             to 83.33 m/s (300 km/h)'
  ),

  fuel: FuelType.default(ROUTING_DEFAULTS.FUEL).describe(
    "Type of fuel the vehicle uses. Options: 'electric' (activates EV routing with automatic charging station stops), 'petrol' (gasoline), \
               'diesel', 'lpg' (liquefied petroleum gas). Setting to 'electric' enables range-aware routing and charging stop planning"
  ),

  height: z
    .number()
    .int()
    .min(VEHICLE_LIMITS.DIMENSIONS.HEIGHT.MIN_CM)
    .max(VEHICLE_LIMITS.DIMENSIONS.HEIGHT.MAX_CM)
    .optional()
    .describe(
      'Vehicle height in centimeters. Used to avoid routes with low bridges, tunnels, or overhead obstructions. \
               Range: 50 cm (bicycle) to 500 cm (tall truck)'
    ),

  length: z
    .number()
    .int()
    .min(VEHICLE_LIMITS.DIMENSIONS.LENGTH.MIN_CM)
    .max(VEHICLE_LIMITS.DIMENSIONS.LENGTH.MAX_CM)
    .optional()
    .describe(
      'Vehicle length in centimeters. Used to avoid narrow roads, tight turns, and restricted areas for long vehicles. \
               Range: 100 cm (bicycle) to 2500 cm (25m, articulated truck)'
    ),

  width: z
    .number()
    .int()
    .min(VEHICLE_LIMITS.DIMENSIONS.WIDTH.MIN_CM)
    .max(VEHICLE_LIMITS.DIMENSIONS.WIDTH.MAX_CM)
    .optional()
    .describe(
      'Vehicle width in centimeters. Used to avoid narrow roads, tight passages, and width-restricted areas. \
               Range: 50 cm (bicycle) to 300 cm (wide truck)'
    ),

  axle: z
    .number()
    .int()
    .min(VEHICLE_LIMITS.AXLE_WEIGHT.MIN_KG)
    .max(VEHICLE_LIMITS.AXLE_WEIGHT.MAX_KG)
    .optional()
    .describe(
      'Maximum weight per axle in kilograms. Used for heavy vehicles to avoid roads with axle weight restrictions \
               (common for bridges and weak road surfaces). Range: 100 kg to 20,000 kg'
    ),

  plate: z.string().optional().describe(
    'Vehicle license plate number. Used to check against local traffic restrictions based on plate digits \
               (common in cities with odd/even day restrictions or last-digit bans).'
  ),

  ev: EVParametersSchema.optional().describe(
    "Electric vehicle specific settings including battery capacity, charging ports, range, and state-of-charge preferences. \
               Required when fuel type is 'electric' to enable charging station routing"
  ),
});
