import { TransportType, RoutingType, AvoidableFeature, ProfilePreference } from '../types/enums.js';
import { WaypointLocationSchema } from './waypoints-parameters.js';
import { VehicleSpecSchema } from './vehicle-parameters.js';
import { ROUND_TRIP_DEFAULTS, ROUTING_DEFAULTS } from '../config/constants.js';
import { z } from 'zod';

/**
 * Main round-trip parameters schema for circular route generation.
 *
 * Validates and structures parameters needed to plan a loop that starts AND ends
 * at the same point, including transport mode, cost model (`type`), departure
 * location, loop range, road-feature filters, alternative-route count, terrain
 * profile flag, departure time, randomization seed, locale, an optional top-level
 * sub-`profile`, and an optional full `vehicle` spec (dimensions, fuel, EV settings)
 * for restriction- and energy-aware loops.
 *
 * Cross-field rules enforced via description text (the underlying engine validates them):
 *  - `type="economic"` is valid ONLY when `transport="bike"` AND `vehicle.profile`
 *    is a pedelec/spedelec eBike variant (e.g. `"city_pedelec"`).
 *  - `type="scenic"` is NOT valid for `transport="bike"`.
 *  - `vehicle` is required for trucks (dimensions/weight) and for electric vehicles
 *    (`vehicle.fuel="electric"` plus a `vehicle.ev` block).
 *  - When both top-level `profile` and `vehicle.profile` are set, `vehicle.profile` wins.
 */
export const RoundTripParametersSchema = z.object({
  transport: TransportType.default(ROUND_TRIP_DEFAULTS.TRANSPORT).describe(
    'Transport mode for the round trip. Exactly one of: ' +
      '"car", "lorry"/"truck", "pedestrian", "bike" (default for leisure loops), "public".'
  ),

  type: RoutingType.default(ROUND_TRIP_DEFAULTS.TYPE).describe(
    'Optimization objective and units for `range`. Exactly one of: ' +
      '"fastest" — `range` interpreted as SECONDS of travel time (default; valid for all transport modes). ' +
      '"shortest" — `range` interpreted as METERS of travel distance (valid for all transport modes). ' +
      '"economic" — energy-minimizing cost model; VALID ONLY for e-bikes (requires transport="bike" AND ' +
      '`vehicle.profile` set to a pedelec/spedelec sub-profile such as "city_pedelec"). Range units same as "fastest". ' +
      'Do NOT use for cars, trucks, regular bikes, or pedestrians. ' +
      '"scenic" — prefers scenic roads; valid for car, truck/lorry, and pedestrian. ' +
      'NOT valid for transport="bike". Range units same as "fastest".'
  ),

  departure: WaypointLocationSchema.describe(
    'Start AND end point of the loop (round trips begin and end at the same location). ' +
      'Provide `coordinates` (longitude, latitude) when known, or `location` to resolve from a place/address.'
  ),

  avoid: z
    .array(AvoidableFeature)
    .default(ROUTING_DEFAULTS.AVOID as [])
    .describe(
      'Road features to exclude. Array of zero or more of: ' +
        '"highway", "toll", "ferry", "unpaved", "turnaround", "traffic", "roadblocks". ' +
        'Empty array (default) means avoid nothing.'
    ),

  number_of_routes: z
    .number()
    .default(ROUND_TRIP_DEFAULTS.NUMBER_OF_ROUTES)
    .describe(
      'Number of distinct loop variants to return. ' +
        'Range: 1-3 for car/truck/bike/pedestrian; 1-11 for transport="public". Default 1. ' +
        'Use >1 to offer the user a few different loops of similar length.'
    ),

  terrain: z
    .boolean()
    .default(ROUND_TRIP_DEFAULTS.TERRAIN)
    .describe(
      'When true, include an elevation/terrain profile alongside the route geometry. Default false. ' +
        'Enable for hiking/cycling routes where elevation matters.'
    ),

  range: z
    .number()
    .positive('Range values must be positive')
    .describe(
      'Target size of the loop. Must be positive. ' +
        'UNITS depend on `type`: SECONDS when type="fastest"/"economic"/"scenic", METERS when type="shortest". ' +
        'Example: range=3600 with type="fastest" for 1-hour loop.'
    ),

  random_seed: z
    .number()
    .default(ROUND_TRIP_DEFAULTS.RANDOM_SEED)
    .describe(
      'Integer seed for the route-generation randomizer. ' +
        'Use the same seed to reproduce a loop; change it to get a different loop with the same parameters.'
    ),

  locale: z
    .string()
    .default(ROUND_TRIP_DEFAULTS.LOCALE)
    .describe('ISO 639-2 / ISO 639-3 language code for place names in the response. Default "en".'),

  departure_time: z
    .number()
    .default(ROUND_TRIP_DEFAULTS.DEPARTURE_TIME)
    .describe(
      'Departure time as a Unix epoch timestamp in SECONDS (not milliseconds). ' +
        'Pass 0 (default) to use the server-side current time. ' +
        'Used for traffic-aware and time-dependent routing.'
    ),

  profile: ProfilePreference.default(ROUND_TRIP_DEFAULTS.PROFILE).describe(
    'Detailed sub-profile for bike/pedestrian modes. ' +
      'For transport="bike": "city" (default), "road", "cross", "mountain". ' +
      'For e-bikes append "_pedelec" (≤25 km/h) or "_spedelec" (≤45 km/h). ' +
      'For transport="pedestrian": "walk" (default) or "hike". ' +
      'Ignored for car/truck/public. ' +
      'Shortcut for `vehicle.profile`; if both are set, `vehicle.profile` takes precedence.'
  ),

  vehicle: VehicleSpecSchema.optional().describe(
    'Vehicle profile used to apply road restrictions and energy modelling to the loop. ' +
      'REQUIRED for transport="truck"/"lorry" (dimensions/weight to avoid restricted roads). ' +
      'REQUIRED for electric vehicles (set `vehicle.fuel="electric"` and `vehicle.ev` for range-aware loops). ' +
      'REQUIRED for bike with type="economic" — set `vehicle.profile` to a pedelec/spedelec eBike variant. ' +
      'OPTIONAL for car/regular-bike/pedestrian — defaults apply when omitted. ' +
      'When `vehicle.profile` is set it overrides the top-level `profile` field.'
  ),
});

export type RoundTripParameters = z.infer<typeof RoundTripParametersSchema>;
