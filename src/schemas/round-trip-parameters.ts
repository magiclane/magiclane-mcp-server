import { TransportType, RoutingType, AvoidableFeature, ProfilePreference } from '../types/enums.js';
import { WaypointLocationSchema } from './waypoints-parameters.js';
import { RoundTripVehicleSpecSchema } from './vehicle-parameters.js';
import { ROUND_TRIP_DEFAULTS, ROUTING_DEFAULTS, INPUT_LIMITS } from '../config/constants.js';
import { z } from 'zod';

/**
 * Main round-trip parameters schema for circular route generation.
 *
 * Validates and structures parameters needed to plan a loop that starts AND ends
 * at the same point, including transport mode, cost model (`type`), departure
 * location, loop range, road-feature filters, the `terrain` flag (accepted, not used
 * yet), departure time, randomization seed, locale, an optional top-level
 * sub-`profile`, and an optional `vehicle` spec (dimensions, weight, fuel, profile)
 * for restriction-aware loops.
 *
 * Cross-field rules enforced via description text (the underlying engine validates them):
 *  - `type="economic"` is valid ONLY when `transport="bike"` AND `vehicle.profile`
 *    is a pedelec/spedelec eBike variant (e.g. `"city_pedelec"`).
 *  - `type="scenic"` is valid ONLY for motorized transports (car, truck/lorry);
 *    for bike, pedestrian, and public it is silently coerced to `fastest`.
 *  - `vehicle` is required for trucks (dimensions/weight). Electric cars and trucks are
 *    not offered: the Routing API rejects an electric round trip.
 *  - When both top-level `profile` and `vehicle.profile` are set, `vehicle.profile` wins.
 */
export const RoundTripParametersSchema = z.object({
  // The Routing API answers a public transport round trip with 400 "Invalid input".
  transport: TransportType.exclude(['public'])
    .default(ROUND_TRIP_DEFAULTS.TRANSPORT)
    .describe(
      'Transport mode for the round trip. Exactly one of: ' +
        '"car", "lorry"/"truck", "pedestrian", "bike" (default for leisure loops). ' +
        'Public transport is not supported for round trips.'
    ),

  type: RoutingType.default(ROUND_TRIP_DEFAULTS.TYPE).describe(
    'Optimization objective and units for `range`. Exactly one of: ' +
      '"fastest" — `range` interpreted as SECONDS of travel time (default; valid for all transport modes). ' +
      '"shortest" — `range` interpreted as METERS of travel distance (valid for all transport modes). ' +
      '"economic" — energy-minimizing cost model; VALID ONLY for e-bikes (requires transport="bike" AND ' +
      '`vehicle.profile` set to a pedelec/spedelec sub-profile such as "city_pedelec"). Range units same as "fastest". ' +
      'Do NOT use for cars, trucks, regular bikes, or pedestrians. ' +
      '"scenic" — prefers scenic roads; valid ONLY for motorized transports (car, truck/lorry). ' +
      'For bike, pedestrian, and public it is silently coerced to "fastest". Range units same as "fastest".'
  ),

  departure: WaypointLocationSchema.describe(
    'Start AND end point of the loop (round trips begin and end at the same location). ' +
      'Provide `coordinates` (longitude, latitude) when known, or `location` to resolve from a place/address.'
  ),

  avoid: z
    .array(AvoidableFeature)
    .max(INPUT_LIMITS.MAX_LIST_VALUES)
    .default(ROUTING_DEFAULTS.AVOID as [])
    .describe(
      'Road features to exclude. Array of zero or more of: ' +
        '"highway", "toll", "ferry", "unpaved", "turnaround", "traffic", "roadblocks", "immutable_roadblocks". ' +
        'Empty array (default) means avoid nothing.'
    ),

  terrain: z
    .boolean()
    .default(ROUND_TRIP_DEFAULTS.TERRAIN)
    .describe(
      'Reserved: accepted for compatibility, but it currently has NO effect. The result carries no ' +
        'elevation or terrain profile. Default false.'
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

  vehicle: RoundTripVehicleSpecSchema.optional().describe(
    'Vehicle profile used to apply road restrictions to the loop. ' +
      'REQUIRED for transport="truck"/"lorry" (dimensions/weight to avoid restricted roads). ' +
      'Electric cars and trucks are NOT supported for round trips (use the `route_planner` tool for an EV trip). ' +
      'REQUIRED for bike with type="economic" — set `vehicle.profile` to a pedelec/spedelec eBike variant. ' +
      'OPTIONAL for car/regular-bike/pedestrian — defaults apply when omitted. ' +
      'When `vehicle.profile` is set it overrides the top-level `profile` field.'
  ),
});

export type RoundTripParameters = z.infer<typeof RoundTripParametersSchema>;
