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
      'Total usable battery capacity in WATT-HOURS (Wh) - NOT kWh. ' +
        'Range 100 Wh (e-bike) to 200000 Wh (200 kWh, large EV). ' +
        'Example: a 60 kWh Tesla = 60000 Wh. Used to plan charging stops.'
    ),

  departure_soc: z
    .number()
    .min(VEHICLE_LIMITS.EV.SOC.MIN)
    .max(VEHICLE_LIMITS.EV.SOC.MAX)
    .optional()
    .describe(
      'State of charge at departure, as a DECIMAL FRACTION in [0.0, 1.0] (0.0=empty, 1.0=full). ' +
        'Example: 80% charged = 0.8. Determines whether charging stops are inserted.'
    ),

  chargerArrival_soc: z
    .number()
    .min(VEHICLE_LIMITS.EV.SOC.MIN)
    .max(VEHICLE_LIMITS.EV.SOC.MAX)
    .optional()
    .describe(
      'Minimum state of charge ON ARRIVAL at any charging station, as a decimal in [0.0, 1.0]. ' +
        'Safety buffer to prevent reaching the charger empty. Typical value: 0.1 (10%).'
    ),

  chargerDeparture_soc: z
    .number()
    .min(VEHICLE_LIMITS.EV.SOC.MIN)
    .max(VEHICLE_LIMITS.EV.SOC.MAX)
    .optional()
    .describe(
      'Target state of charge WHEN LEAVING a charging station, as a decimal in [0.0, 1.0]. ' +
        'Typical value: 0.8 (80%) - most EVs charge slowly past 80%.'
    ),

  destination_soc: z
    .number()
    .min(VEHICLE_LIMITS.EV.SOC.MIN)
    .max(VEHICLE_LIMITS.EV.SOC.MAX)
    .optional()
    .describe(
      'Minimum state of charge required AT THE DESTINATION, as a decimal in [0.0, 1.0]. ' +
        'Reserves charge for local driving or return trip. Typical value: 0.2 (20%).'
    ),

  charger_overhead: z
    .number()
    .min(VEHICLE_LIMITS.EV.CHARGER_OVERHEAD_MINUTES.MIN)
    .max(VEHICLE_LIMITS.EV.CHARGER_OVERHEAD_MINUTES.MAX)
    .optional()
    .describe(
      'Fixed time overhead in MINUTES added to each charging stop for non-charging activities ' +
        '(parking, plugging in, payment, rest break). Range 0-60. Typical value: 5-10.'
    ),

  charger_ports: z
    .array(z.string())
    .optional()
    .describe(
      'List of EV charging connector types supported by the vehicle. ' +
        'Only charging stations with at least one matching port will be considered during route planning. ' +
        'Valid values: ' +
        '"type1" (Type 1 / SAE J1772 AC), ' +
        '"type2" (Type 2 / IEC 62196 AC), ' +
        '"nacs" (North American Charging Standard / Tesla), ' +
        '"ccs1" (Combined Charging System 1), ' +
        '"ccs2" (Combined Charging System 2), ' +
        '"chademo" (CHAdeMO DC), ' +
        '"chaoji" (ChaoJi high-power DC), ' +
        '"gbt_ac" (GB/T AC, China standard), ' +
        '"gbt_dc" (GB/T DC, China standard). ' +
        'Example: ["ccs2", "type2"] for a European EV with CCS2 fast-charging and Type 2 AC.'
    ),

  range: z
    .number()
    .int()
    .min(VEHICLE_LIMITS.EV.MIN_RANGE_METERS)
    .describe(
      'Maximum driving range on a FULL battery, in METERS (not km). ' +
        'Example: 400 km range = 400000. Used to decide when charging stops are needed.'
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
    'Detailed sub-profile for bike or pedestrian transport modes. Ignored for car/truck/public. ' +
      'For transport="bike" (regular bicycle): "city" (urban/flat, default), "road" (paved/fast), ' +
      '"cross" (mixed terrain), "mountain" (off-road). These regular-bike profiles support ' +
      'type="fastest"|"shortest" only. ' +
      'For e-bikes append "_pedelec" (electric assist up to 25 km/h) or "_spedelec" (up to 45 km/h), ' +
      'e.g. "city_pedelec", "road_spedelec". ' +
      'IMPORTANT: type="economic" REQUIRES one of these pedelec/spedelec eBike profiles — it is invalid ' +
      'for regular bike profiles and for any non-bike transport. ' +
      'For transport="pedestrian": "walk" (default, urban) or "hike" (trails/off-road).'
  ),

  mass: z
    .number()
    .int()
    .min(VEHICLE_LIMITS.MASS.MIN_KG)
    .max(VEHICLE_LIMITS.MASS.MAX_KG)
    .optional()
    .describe(
      'Total vehicle weight including cargo, in KILOGRAMS. Range 5 (bicycle) to 60000 (heavy truck). ' +
        'Used to avoid weight-restricted roads/bridges and to model energy consumption for EVs.'
    ),

  speed: z
    .number()
    .min(VEHICLE_LIMITS.SPEED.MIN_MS)
    .max(VEHICLE_LIMITS.SPEED.MAX_MS)
    .optional()
    .describe(
      'Cruising or maximum speed in METERS PER SECOND (m/s) - NOT km/h. ' +
        'Range 0.1 m/s (≈0.36 km/h) to 83.33 m/s (≈300 km/h). ' +
        'Convert: km/h ÷ 3.6 = m/s. For trucks: the max speed the vehicle can safely sustain - used to exclude high-speed roads.'
    ),

  fuel: FuelType.default(ROUTING_DEFAULTS.FUEL).describe(
    'Fuel/energy type. Exactly one of: ' +
      '"petrol" (gasoline, default), "diesel", "lpg" (liquefied petroleum gas), ' +
      '"electric" - enables EV-aware routing with automatic charging-stop planning; ' +
      'when "electric", you MUST also provide the `ev` field.'
  ),

  height: z
    .number()
    .int()
    .min(VEHICLE_LIMITS.DIMENSIONS.HEIGHT.MIN_CM)
    .max(VEHICLE_LIMITS.DIMENSIONS.HEIGHT.MAX_CM)
    .optional()
    .describe(
      'Vehicle height in CENTIMETERS - NOT meters. Range 50 (bicycle) to 500 (tall truck). ' +
        'Example: a 2.5 m van = 250. Avoids low bridges, tunnels, and overhead obstructions.'
    ),

  length: z
    .number()
    .int()
    .min(VEHICLE_LIMITS.DIMENSIONS.LENGTH.MIN_CM)
    .max(VEHICLE_LIMITS.DIMENSIONS.LENGTH.MAX_CM)
    .optional()
    .describe(
      'Vehicle length in CENTIMETERS - NOT meters. Range 100 (bicycle) to 2500 (25 m articulated truck). ' +
        'Example: a 5 m car = 500. Avoids tight turns and length-restricted roads.'
    ),

  width: z
    .number()
    .int()
    .min(VEHICLE_LIMITS.DIMENSIONS.WIDTH.MIN_CM)
    .max(VEHICLE_LIMITS.DIMENSIONS.WIDTH.MAX_CM)
    .optional()
    .describe(
      'Vehicle width in CENTIMETERS - NOT meters. Range 50 (bicycle) to 300 (wide truck). ' +
        'Example: a 1.8 m car = 180. Avoids narrow roads and width-restricted areas.'
    ),

  axle: z
    .number()
    .int()
    .min(VEHICLE_LIMITS.AXLE_WEIGHT.MIN_KG)
    .max(VEHICLE_LIMITS.AXLE_WEIGHT.MAX_KG)
    .optional()
    .describe(
      'Maximum weight per axle in KILOGRAMS. Range 100 to 20000. ' +
        'Critical for heavy vehicles to avoid bridges/roads with axle-weight limits.'
    ),

  plate: z
    .string()
    .optional()
    .describe(
      'License plate number (full string, including letters and digits). ' +
        'Used to apply plate-based traffic restrictions (e.g. odd/even day rules, last-digit bans in some cities).'
    ),

  ev: EVParametersSchema.optional().describe(
    'Electric-vehicle parameters: battery capacity, range, and state-of-charge thresholds. ' +
      'REQUIRED when `fuel="electric"`. Ignored for non-electric fuel types. ' +
      'Enables range-aware routing with automatic charging-station insertion.'
  ),
});
