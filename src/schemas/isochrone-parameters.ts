/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { TransportType, RoutingType, AvoidableFeature, ProfilePreference } from '../types/enums.js';
import { CoordinatesSchema, WaypointLocationSchema } from './waypoints-parameters.js';
import { IsochroneVehicleSpecSchema } from './vehicle-parameters.js';
import { INPUT_LIMITS, ISOCHRONE_DEFAULTS, ROUTING_DEFAULTS } from '../config/constants.js';
import { z } from 'zod';

/**
 * Main isochrone parameters schema for travel time/distance area calculations.
 *
 * Validates and structures parameters needed for isochrone analysis, including
 * transport mode, cost model (`type`), origin point, range thresholds, road-feature
 * filters, locale, and an optional `vehicle` profile (dimensions, fuel, EV settings,
 * and bike/pedestrian sub-profile) that drives restriction- and energy-aware routing.
 * Isochrones represent areas reachable within specified time or distance limits.
 *
 * Cross-field rules enforced via description text (the underlying engine validates them):
 *  - `type="economic"` (ranges in Wh) is valid for an e-bike (`transport="bike"` with a
 *    pedelec/spedelec profile) and for an electric car or truck (`vehicle.fuel="electric"`
 *    with `vehicle.ev.batt_capacity`); otherwise it is coerced to `fastest`.
 *  - `type="scenic"` is valid ONLY for motorized transports (car, truck/lorry);
 *    for bike and pedestrian it is silently coerced to `fastest`.
 *  - `transport="public"` is not offered: the Isochrones API does not support it.
 *  - `vehicle` is required for trucks (dimensions/weight) and for electric vehicles
 *    (`vehicle.fuel="electric"` plus a `vehicle.ev` block).
 */
export const IsochroneParametersSchema = z.object({
  transport: TransportType.exclude(['public'])
    .default(ISOCHRONE_DEFAULTS.TRANSPORT)
    .describe(
      'Transport mode used to compute reachability. Exactly one of: ' +
        '"car" (default), "lorry"/"truck", "pedestrian", "bike". Public transport is not supported for isochrones.'
    ),

  type: RoutingType.default(ISOCHRONE_DEFAULTS.TYPE).describe(
    'Cost model and units for the values in `ranges`. Exactly one of: ' +
      '"fastest" — `ranges` interpreted as SECONDS of travel time (default; valid for all transport modes). ' +
      '"shortest" — `ranges` interpreted as METERS of travel distance (valid for all transport modes). ' +
      '"economic" — `ranges` interpreted as WATT-HOURS (Wh) of battery energy. Valid for e-bikes ' +
      '(transport="bike" with `profile` or `vehicle.profile` set to a pedelec/spedelec sub-profile such as ' +
      '"city_pedelec") and for electric cars/trucks (`vehicle.fuel="electric"` with `vehicle.ev.batt_capacity`, ' +
      'plus `vehicle.ev.consumption` or `vehicle.ev.range`). Otherwise it is coerced to "fastest". ' +
      '"scenic" — prefers scenic roads; valid ONLY for motorized transports (car, truck/lorry). ' +
      'For bike and pedestrian it is silently coerced to "fastest". Range units same as "fastest".'
  ),

  departure: WaypointLocationSchema.describe(
    'Origin point from which reachability is computed. ' +
      'Provide "coordinates" (longitude, latitude) when known, or "location" to resolve from a place/address.'
  ),

  ranges: z
    .array(z.number().positive('Range values must be positive'))
    .min(1, 'At least one range value is required')
    .max(INPUT_LIMITS.MAX_ISOCHRONE_RANGES)
    .describe(
      'One or more range thresholds; each produces a separate isochrone polygon. ' +
        'UNITS depend on `type`: SECONDS when type="fastest"/"scenic", METERS when type="shortest", ' +
        'WATT-HOURS when type="economic". ' +
        'Example: [600, 1800, 3600] with type="fastest": 10 min, 30 min, 60 min reachable areas. ' +
        'All values must be positive.'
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

  locale: z
    .string()
    .default(ISOCHRONE_DEFAULTS.LOCALE)
    .describe('ISO 639-2 / ISO 639-3 language code for any place names in the response. Default "en".'),

  profile: ProfilePreference.optional().describe(
    'Detailed sub-profile for bike/pedestrian modes, a shortcut for `vehicle.profile` ' +
      '(if both are set, `vehicle.profile` takes precedence). ' +
      'Bike: "city", "road", "cross", "mountain", or an e-bike variant ending in "_pedelec"/"_spedelec". ' +
      'Pedestrian: "walk" or "hike".'
  ),

  fitness_factor: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe(
      'Effort tolerance for bike and pedestrian isochrones, in [0.0, 1.0]. ' +
        '0.0 = avoid steep climbs (low fitness); 1.0 = accept steep terrain. Ignored for car/truck.'
    ),

  emergency: z
    .boolean()
    .optional()
    .describe(
      'Emergency-vehicle mode: relaxes traffic restrictions that do not apply to emergency services. ' +
        'Set to true ONLY for ambulance/fire/police coverage areas.'
    ),

  avoid_geofence_areas: z
    .array(z.string())
    .max(INPUT_LIMITS.MAX_LIST_VALUES)
    .optional()
    .describe('Geofence area tokens to avoid (Isochrones API `avoid_geofence_areas`).'),

  avoid_geofence_anti_areas: z
    .array(z.string())
    .max(INPUT_LIMITS.MAX_LIST_VALUES)
    .optional()
    .describe('Geofence anti-area tokens to avoid (Isochrones API `avoid_geofence_anti_areas`).'),

  unreliable_maneuver_penalty: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe('How strongly car and truck isochrones avoid unreliable maneuvers, in [0.0, 1.0]. API default 0.5.'),

  vehicle: IsochroneVehicleSpecSchema.optional().describe(
    'Vehicle profile used to apply road restrictions and energy modelling to the reachability calculation. ' +
      'REQUIRED for transport="truck"/"lorry" (dimensions/weight to avoid restricted roads). ' +
      'REQUIRED for electric vehicles (set `vehicle.fuel="electric"` and `vehicle.ev`; energy isochrones ' +
      'with type="economic" need `vehicle.ev.batt_capacity`). ' +
      'OPTIONAL for car/regular-bike/pedestrian — defaults apply when omitted.'
  ),
});

/**
 * Type definition for validated isochrone parameters.
 * Inferred from the IsochroneParametersSchema for type safety.
 */
export type IsochroneParameters = z.infer<typeof IsochroneParametersSchema>;

/**
 * Geometry of a reachable area: the boundary of the isochrone polygon.
 */
export const IsochronePointsSchema = z.object({
  type: z.string().describe("Geometry type of the boundary, 'LineString'"),
  coordinates: z.array(z.array(z.number())).describe('Boundary points as [longitude, latitude] pairs'),
});

/**
 * One calculated reachable area, for one value of `ranges`.
 */
export const IsochroneResponseSchema = z.object({
  distance: z
    .number()
    .describe(
      'The requested range of this isochrone, in the unit of `ranges`: seconds for "fastest"/"scenic", ' +
        'meters for "shortest", watt-hours for "economic"'
    ),
  time: z.number().describe('Same value as `distance` (the requested range)'),
  bbox: z.array(z.number()).describe('Bounding box [min_longitude, min_latitude, max_longitude, max_latitude]'),
  points: IsochronePointsSchema.describe('Boundary of the isochrone polygon'),
});

/**
 * Every reachable area of a request, one per value of `ranges` and in the same order:
 * the structured output of the isochrone tool, and the details behind a
 * rendered isochrone map.
 */
export const IsochroneResultsSchema = z.object({
  isochrones: z
    .array(IsochroneResponseSchema)
    .describe('One reachable area per requested range, in the order of `ranges`'),
  departure: CoordinatesSchema.optional().describe(
    'Only when the areas were computed from another point than the requested departure (see `note`): ' +
      'that point as [longitude, latitude]'
  ),
  note: z
    .string()
    .optional()
    .describe(
      'Something to tell the user about the result, e.g. that the departure lies on a road closed to the ' +
        'transport mode and the areas were computed from a nearby point'
    ),
});

export type IsochronePoints = z.infer<typeof IsochronePointsSchema>;
export type IsochroneResponse = z.infer<typeof IsochroneResponseSchema>;
export type IsochroneResults = z.infer<typeof IsochroneResultsSchema>;

/**
 * Isochrone API response interface containing calculated reachable areas.
 *
 * Comprehensive isochrone data including area metrics, bounding box,
 * and geometric representation of areas reachable within specified limits.
 */
export interface IsochroneAPIResponse {
  routes: IsochroneResponse[];
}
