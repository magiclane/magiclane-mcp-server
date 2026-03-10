import { TransportType, RoutingType, AvoidableFeature, ProfilePreference } from '../types/enums.js';
import { WaypointLocationSchema } from './waypoints-parameters.js';
import { ROUND_TRIP_DEFAULTS, ROUTING_DEFAULTS } from '../config/constants.js';
import { z } from 'zod';

export const RoundTripParametersSchema = z.object({
  transport: TransportType.default(ROUND_TRIP_DEFAULTS.TRANSPORT).describe('Mode of transport for round trip routing.'),

  type: RoutingType.default(ROUND_TRIP_DEFAULTS.TYPE).describe(
    'Routing strategy to use when calculating the path: shortest, fastest or economic'
  ),

  departure: WaypointLocationSchema.describe(
    'Structured location data, address or coordinates [longitude, latitude] representing the route starting point.'
  ),

  avoid: z
    .array(AvoidableFeature)
    .default(ROUTING_DEFAULTS.AVOID as [])
    .describe(
      "List of route elements to avoid. Examples include 'highway', 'toll', 'ferry', 'unpaved', \
              'turnaround', 'traffic', 'roadblocks'"
    ),

  number_of_routes: z
    .number()
    .default(ROUND_TRIP_DEFAULTS.NUMBER_OF_ROUTES)
    .describe(
      'Number of routes to return. Minimum 1 and maximum 3 for car/truck/bike, maximum 11 for public transport'
    ),

  terrain: z
    .boolean()
    .default(ROUND_TRIP_DEFAULTS.TERRAIN)
    .describe('Include terrain profile in the response route geometry.'),

  range: z
    .number()
    .positive('Range values must be positive')
    .describe("List of ranges to calculate: 'meters' if `type` is 'shortest' or 'seconds' if 'type' is 'fastest'"),

  random_seed: z
    .number()
    .default(ROUND_TRIP_DEFAULTS.RANDOM_SEED)
    .describe(
      'Seed value for randomization in route generation, ensuring reproducible results when non-determinism is involved.'
    ),

  locale: z
    .string()
    .default(ROUND_TRIP_DEFAULTS.LOCALE)
    .describe("ISO 3166-1 language code for the result (default: 'en')"),

  departure_time: z
    .number()
    .default(ROUND_TRIP_DEFAULTS.DEPARTURE_TIME)
    .describe('Departure time as Unix epoch timestamp in seconds. If 0, current time is used'),

  profile: ProfilePreference.default(ROUND_TRIP_DEFAULTS.PROFILE).describe(
    "Transport mode detailed profile. For bike: 'road', 'cross', 'city', 'mountain' (default: 'city'). \
              For eBike pedelec: 'road_pedelec', 'cross_pedelec', 'city_pedelec', 'mountain_pedelec'. \
              For pedestrian: 'hike', 'walk' (default: 'walk')"
  ),
});

export type RoundTripParameters = z.infer<typeof RoundTripParametersSchema>;
