/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { TransportType, RoutingType, AvoidableFeature } from '../types/enums.js';
import { WaypointLocationSchema } from './waypoints-parameters.js';
import { VehicleSpecSchema } from './vehicle-parameters.js';
import { ISOCHRONE_DEFAULTS, ROUTING_DEFAULTS } from '../config/constants.js';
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
 *  - `type="economic"` is valid ONLY when `transport="bike"` AND `vehicle.profile`
 *    is a pedelec/spedelec eBike variant (e.g. `"city_pedelec"`).
 *  - `type="scenic"` is valid ONLY for motorized transports (car, truck/lorry);
 *    for bike, pedestrian, and public it is silently coerced to `fastest`.
 *  - `vehicle` is required for trucks (dimensions/weight) and for electric vehicles
 *    (`vehicle.fuel="electric"` plus a `vehicle.ev` block).
 */
export const IsochroneParametersSchema = z.object({
  transport: TransportType.default(ISOCHRONE_DEFAULTS.TRANSPORT).describe(
    'Transport mode used to compute reachability. Exactly one of: ' +
      '"car" (default), "lorry"/"truck", "pedestrian", "bike", "public".'
  ),

  type: RoutingType.default(ISOCHRONE_DEFAULTS.TYPE).describe(
    'Cost model and units for the values in `ranges`. Exactly one of: ' +
      '"fastest" — `ranges` interpreted as SECONDS of travel time (default; valid for all transport modes). ' +
      '"shortest" — `ranges` interpreted as METERS of travel distance (valid for all transport modes). ' +
      '"economic" — energy-minimizing cost model; VALID ONLY for e-bikes (requires transport="bike" AND ' +
      '`vehicle.profile` set to a pedelec/spedelec sub-profile such as "city_pedelec"). Range units same as "fastest". ' +
      'Do NOT use for cars, trucks, regular bikes, or pedestrians. ' +
      '"scenic" — prefers scenic roads; valid ONLY for motorized transports (car, truck/lorry). ' +
      'For bike, pedestrian, and public it is silently coerced to "fastest". Range units same as "fastest".'
  ),

  departure: WaypointLocationSchema.describe(
    'Origin point from which reachability is computed. ' +
      'Provide "coordinates" (longitude, latitude) when known, or "location" to resolve from a place/address.'
  ),

  ranges: z
    .array(z.number().positive('Range values must be positive'))
    .min(1, 'At least one range value is required')
    .describe(
      'One or more range thresholds; each produces a separate isochrone polygon. ' +
        'UNITS depend on `type`: SECONDS when type="fastest"/"economic"/"scenic", METERS when type="shortest". ' +
        'Example: [600, 1800, 3600] with type="fastest": 10 min, 30 min, 60 min reachable areas. ' +
        'All values must be positive.'
    ),

  avoid: z
    .array(AvoidableFeature)
    .default(ROUTING_DEFAULTS.AVOID as [])
    .describe(
      'Road features to exclude. Array of zero or more of: ' +
        '"highway", "toll", "ferry", "unpaved", "turnaround", "traffic", "roadblocks". ' +
        'Empty array (default) means avoid nothing.'
    ),

  locale: z
    .string()
    .default(ISOCHRONE_DEFAULTS.LOCALE)
    .describe('ISO 639-2 / ISO 639-3 language code for any place names in the response. Default "en".'),

  vehicle: VehicleSpecSchema.optional().describe(
    'Vehicle profile used to apply road restrictions and energy modelling to the reachability calculation. ' +
      'REQUIRED for transport="truck"/"lorry" (dimensions/weight to avoid restricted roads). ' +
      'REQUIRED for electric vehicles (set `vehicle.fuel="electric"` and `vehicle.ev` for range-aware isochrones). ' +
      'REQUIRED for bike with type="economic" — set `vehicle.profile` to a pedelec/spedelec eBike variant. ' +
      'OPTIONAL for car/regular-bike/pedestrian — defaults apply when omitted.'
  ),
});

/**
 * Type definition for validated isochrone parameters.
 * Inferred from the IsochroneParametersSchema for type safety.
 */
export type IsochroneParameters = z.infer<typeof IsochroneParametersSchema>;

/**
 * Interface for isochrone area geometry representation.
 *
 * Defines the spatial representation of reachable areas, supporting both
 * encoded polyline format and raw coordinate arrays for boundary definition.
 */
export interface IsochronePoints {
  /** Geometry encoding format type: polyline or lineString */
  type: 'polyline' | 'lineString';
  /** Google polyline encoded isochrone boundary string */
  polyline: string;
  /** Raw coordinate [longitude, latitude, altitude] array, defining the isochrone boundary */
  coordinates: number[][];
}

/**
 * Isochrone response interface containing calculated reachable areas.
 *
 * Comprehensive isochrone data including area metrics, bounding box,
 * and geometric representation of areas reachable within specified limits.
 */
export interface IsochroneResponse {
  /** Maximum distance covered within the isochrone area in meters */
  distance: number;
  /** Maximum travel time within the isochrone area in seconds */
  time: number;
  /** Bounding box [min_longitude, min_latitude, max_longitude, max_latitude] */
  bbox: number[];
  /** The result area, contains boundary coordinates defining the isochrone polygon */
  points: IsochronePoints;
}

/**
 * Isochrone API response interface containing calculated reachable areas.
 *
 * Comprehensive isochrone data including area metrics, bounding box,
 * and geometric representation of areas reachable within specified limits.
 */
export interface IsochroneAPIResponse {
  routes: IsochroneResponse[];
}
