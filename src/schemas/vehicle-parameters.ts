/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { ProfilePreference, FuelType, ChargerPortType, ChargeStopsBias } from '../types/enums.js';
import { INPUT_LIMITS, ROUTING_DEFAULTS, VEHICLE_LIMITS } from '../config/constants.js';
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
        'Example: a 60 kWh Tesla = 60000 Wh. Required with `consumption` and for energy isochrones.'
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
    .array(ChargerPortType)
    .max(INPUT_LIMITS.MAX_LIST_VALUES)
    .optional()
    .describe(
      'EV charging connector types the vehicle can use; REQUIRED for electric car/truck routes. ' +
        'Only charging stations with at least one matching plug are used. Values: ' +
        '"type1" (SAE J1772 AC), "type2" (IEC 62196 AC), "nacs" (Tesla), "ccs1", "ccs2", "chademo", ' +
        '"chaoji", "gbt_ac", "gbt_dc" (China), "type3a", "type3c" (SCAME, Italy/France), ' +
        '"iec60309_1p16" (blue CEE, single phase 16 A), "iec60309_3p16" / "iec60309_3p32" (red CEE, three phase ' +
        '16/32 A), "domestic_ef" (French/Schuko socket), "domestic_h" (Israel socket). ' +
        'Example: ["ccs2", "type2"] for a European EV.'
    ),

  range: z
    .number()
    .int()
    .min(VEHICLE_LIMITS.EV.MIN_RANGE_METERS)
    .optional()
    .describe(
      'Driving range on a FULL new battery, in METERS (not km). Example: 400 km range = 400000. ' +
        'Used when `consumption` is not given (the consumption is then `batt_capacity` / `range`). ' +
        'An electric vehicle needs `consumption` with `batt_capacity`, or `range`.'
    ),

  consumption: z
    .number()
    .int()
    .min(VEHICLE_LIMITS.EV.CONSUMPTION_WH_PER_KM.MIN)
    .max(VEHICLE_LIMITS.EV.CONSUMPTION_WH_PER_KM.MAX)
    .optional()
    .describe(
      'Energy consumption in Wh/km at a steady 110 km/h on a flat road: the vehicle energy model. ' +
        'Requires `batt_capacity`; replaces `range`. Example: 156 for a mid-size electric car.'
    ),

  battery_health: z
    .number()
    .gt(0)
    .max(1)
    .optional()
    .describe('Battery health in (0, 1], default 1: scales the usable battery capacity, and the range with it.'),

  outside_temperature: z
    .number()
    .min(VEHICLE_LIMITS.EV.TEMPERATURE_C.MIN)
    .max(VEHICLE_LIMITS.EV.TEMPERATURE_C.MAX)
    .optional()
    .describe('Fixed outside temperature in °C for the whole trip, -60 to 60. Omit to use the weather forecast.'),

  outside_temperature_fallback: z
    .number()
    .min(VEHICLE_LIMITS.EV.TEMPERATURE_C.MIN)
    .max(VEHICLE_LIMITS.EV.TEMPERATURE_C.MAX)
    .optional()
    .describe('Temperature in °C used where the forecast gives none, -60 to 60 (API default 20).'),

  heat_pump: z
    .boolean()
    .optional()
    .describe('True when the vehicle heats with a heat pump instead of a resistive heater (less energy in the cold).'),

  aux_power: z
    .number()
    .int()
    .min(0)
    .optional()
    .describe('Constant extra electric load in W while driving (e.g. a fridge), on top of the consumption. Default 0.'),

  preheated_at_departure: z
    .boolean()
    .optional()
    .describe(
      'True when the vehicle is already warm when it leaves (preconditioned or just driven): no warm-up energy.'
    ),

  charge: z
    .number()
    .int()
    .positive()
    .optional()
    .describe('Kilometers charged in one hour with the battery between 10% and 80% (sets the charging speed).'),

  dc_max_power: z
    .number()
    .int()
    .positive()
    .optional()
    .describe(
      'Maximum (peak) DC charge power in WATTS. Example: 170 kW = 170000. Give it for every electric car or ' +
        'truck route: without it the charging stops are planned at `ac_max_power` (11 kW) even at fast chargers.'
    ),

  ac_max_power: z
    .number()
    .int()
    .positive()
    .optional()
    .describe('Maximum AC charge power of the onboard charger in WATTS (API default 11000).'),

  charging_curve: z
    .array(
      z.array(z.number()).length(2).describe('[state of charge 0-1, DC charge power in W]') as unknown as z.ZodType<
        [number, number]
      >
    )
    .min(1)
    .max(VEHICLE_LIMITS.EV.MAX_CHARGING_CURVE_POINTS)
    .optional()
    .describe(
      'DC charge power by state of charge, as [[soc, power], ...] with soc 0-1 strictly increasing and power in ' +
        'W > 0; capped by `dc_max_power`. Omit to use the default curve.'
    ),

  min_charger_power: z
    .number()
    .int()
    .min(0)
    .optional()
    .describe('Chargers below this power in WATTS are not used. Default 0 (any charger). Example: 50 kW = 50000.'),

  charge_stops_bias: ChargeStopsBias.optional().describe(
    'How the plan weighs charging stops: "balanced" (default, fastest arrival), "fewer" (each stop costs ' +
      '20 minutes extra), "more" (shorter charges at a low battery).'
  ),

  excluded_chargers: z
    .array(z.string())
    .max(INPUT_LIMITS.MAX_LIST_VALUES)
    .optional()
    .describe('Charger ids that must not be used: the `chargerId` of a charging stop returned by an earlier route.'),

  use_live_charger_status: z
    .boolean()
    .optional()
    .describe(
      "Plan with the stations' real-time occupancy: a fully occupied station costs an expected wait. Default false. " +
        'It only changes which stations are chosen: the result does not list the occupancy.'
    ),

  use_opening_hours: z
    .boolean()
    .optional()
    .describe("Plan with the stations' opening hours (API default true); false plans without them."),

  charging_stops: z
    .boolean()
    .optional()
    .describe(
      'Plan charging stops (API default true). False: no stop, the route uses `departure_soc` alone and its ' +
        'battery levels go below 0 where it would run out.'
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
    'Electric-vehicle parameters: battery, energy model (`consumption` with `batt_capacity`, or `range`), ' +
      'state-of-charge thresholds, charging (ports, powers, curve, charger filters) and weather. ' +
      'REQUIRED when `fuel="electric"`. Ignored for non-electric fuel types. ' +
      'Enables range-aware routing with automatic charging-station insertion.'
  ),
});

/**
 * Type definition for validated vehicle parameters.
 */
export type VehicleSpec = z.infer<typeof VehicleSpecSchema>;

/**
 * EV parameters accepted by the Isochrones API.
 *
 * An isochrone plans no charging stops, so the charging and charging-stop settings of
 * routes (`charger_ports`, the charger SoC thresholds and overhead, charge powers and
 * curve, charger filters, live status, opening hours, `charging_stops`) are left out:
 * the API rejects them. The energy model, battery levels and weather fields stay.
 */
export const IsochroneEVParametersSchema = EVParametersSchema.omit({
  chargerArrival_soc: true,
  chargerDeparture_soc: true,
  charger_overhead: true,
  charger_ports: true,
  charge: true,
  dc_max_power: true,
  ac_max_power: true,
  charging_curve: true,
  min_charger_power: true,
  charge_stops_bias: true,
  excluded_chargers: true,
  use_live_charger_status: true,
  use_opening_hours: true,
  charging_stops: true,
});

/**
 * Vehicle specification accepted by the Isochrones API.
 *
 * The Isochrones API rejects (HTTP 400) the routing-only fields: the vehicle `plate`
 * and the charging-stop settings of the EV block (see {@link IsochroneEVParametersSchema}).
 */
export const IsochroneVehicleSpecSchema = VehicleSpecSchema.omit({ plate: true }).extend({
  ev: IsochroneEVParametersSchema.optional().describe(
    'Electric-vehicle parameters: battery capacity, energy model (`consumption` or `range`), and ' +
      'state of charge at departure and destination. REQUIRED when `fuel="electric"`; ignored for other fuels. ' +
      'For energy isochrones (`type="economic"` with car/truck) `batt_capacity` is REQUIRED: each range is capped ' +
      'at the usable battery, (departure_soc - destination_soc) x batt_capacity. ' +
      'Isochrones plan no charging stops, so the charging-stop settings of routes are not accepted here.'
  ),
});

/**
 * Vehicle specification accepted for round trips.
 *
 * The Routing API rejects a round trip of an electric vehicle (HTTP 400, "Invalid request
 * parameters"), so `fuel: "electric"` and the EV block are not offered here. E-bike loops
 * are unaffected: they are selected by the pedelec/spedelec `profile`.
 */
export const RoundTripVehicleSpecSchema = VehicleSpecSchema.omit({ ev: true }).extend({
  fuel: FuelType.exclude(['electric'])
    .default(ROUTING_DEFAULTS.FUEL)
    .describe(
      'Fuel type. Exactly one of: "petrol" (gasoline, default), "diesel", "lpg". ' +
        'Electric vehicles are not supported for round trips; use the `route_planner` tool for an EV trip.'
    ),
});

/**
 * Type definition for validated isochrone vehicle parameters.
 */
export type IsochroneVehicleSpec = z.infer<typeof IsochroneVehicleSpecSchema>;
