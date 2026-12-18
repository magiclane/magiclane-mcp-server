/**
 * SPDX-FileCopyrightText: 2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';

/**
 * Schemas of the route data the Routing API returns beside the path and the
 * instructions: EV charging stops and energy, public transport fares and legs, and
 * route sections. Units are the API's own (meters, seconds, Wh, W), as each field says.
 */

// === EV charging ===

/** A charging stop ending a route segment (EV routes). */
export const ChargingStopSchema = z.object({
  chargerId: z.string().optional().describe('Charger id, the value `vehicle.ev.excluded_chargers` takes'),
  itemUid: z.string().optional().describe('Id of the station in the EV charging station overlay'),
  name: z.string().optional().describe('Station name'),
  operator: z.string().optional().describe('Operator name'),
  openingHours: z.string().optional().describe('Opening hours (OpenStreetMap opening_hours syntax, e.g. "24/7")'),
  position: z.array(z.number()).optional().describe('Station position [longitude, latitude]'),
  arrivalTime: z.number().optional().describe('Arrival at the stop, in seconds after the departure'),
  waitTime: z.number().optional().describe('Wait in seconds until the station is open for the whole charge'),
  arrivalSoC: z.number().optional().describe('State of charge on arrival, 0-1'),
  departureSoC: z.number().optional().describe('State of charge on departure, 0-1'),
  chargeEnergy: z.number().optional().describe('Energy charged, in Wh'),
  connector: z.string().optional().describe('Connector of the plug used (a `charger_ports` value)'),
  plugPower: z.number().optional().describe('Power of that plug, in W'),
  plugCount: z.number().optional().describe('Number of plugs of that kind at the station'),
  chargePower: z.number().optional().describe('Average charge power over the charge, in W'),
  pricePerKWh: z.number().optional().describe('Price per kWh without VAT'),
  currency: z.string().optional().describe('ISO 4217 currency of the price'),
  estimatedCost: z.number().optional().describe('Estimated cost of the charge, in `currency`'),
  temperature: z.number().optional().describe('Route temperature at the station, in °C'),
});

/** A part of the route between two waypoints, public transport legs and charging stops. */
export const RouteSegmentSchema = z.object({
  distance: z.number().optional().describe('Segment distance in meters'),
  time: z.number().optional().describe('Segment time in seconds, the wait and charge at its charging stop included'),
  beginSoC: z.number().optional().describe('State of charge at the segment start, 0-1 (EV and e-bike routes)'),
  endSoC: z.number().optional().describe('State of charge at the segment end, 0-1 (EV and e-bike routes)'),
  chargeTime: z
    .number()
    .optional()
    .describe('Charging time in seconds at the charging stop ending the segment, overhead included'),
  chargingStop: ChargingStopSchema.optional().describe('The charging stop ending the segment'),
});

// === Public transport ===

/** A translated text of a service alert. */
const TranslationSchema = z.object({
  language: z.string().optional().describe('Language code'),
  text: z.string().optional().describe('Text in that language'),
});

/**
 * A GTFS-RT enumeration value, as the feed gives it: a number or a name. The name carries a
 * bound so the union stays an `anyOf` when the descriptions are stripped (a union of bare
 * types becomes an array-valued `type`, which single-type JSON Schema dialects reject).
 */
const GtfsValueSchema = z.union([
  z.number().describe('Numeric GTFS-RT value'),
  z.string().min(1).describe('GTFS-RT value name'),
]);

/** A service alert of a public transport trip (GTFS-RT). */
const ServiceAlertSchema = z.object({
  cause: GtfsValueSchema.optional().describe('GTFS-RT Cause'),
  effect: GtfsValueSchema.optional().describe('GTFS-RT Effect'),
  severity_level: GtfsValueSchema.optional().describe('GTFS-RT SeverityLevel'),
  active_periods: z
    .array(
      z.object({
        start: z.number().optional().describe('Start, Unix timestamp in seconds (UTC)'),
        end: z.number().optional().describe('End, Unix timestamp in seconds (UTC)'),
      })
    )
    .optional()
    .describe('Periods when the alert applies'),
  url: z.array(TranslationSchema).optional().describe('Link to more information, per language'),
  header_text: z.array(TranslationSchema).optional().describe('Alert header, per language'),
  description_text: z.array(TranslationSchema).optional().describe('Alert description, per language'),
  cause_detail: z.array(TranslationSchema).optional().describe('Cause detail, per language'),
  effect_detail: z.array(TranslationSchema).optional().describe('Effect detail, per language'),
});

/** A stop of a public transport leg. */
const TransitStopSchema = z.object({
  name: z.string().optional().describe('Stop name'),
  platform: z.string().optional().describe('Platform code'),
  arrival: z.string().optional().describe('Arrival, YYYY-MM-DDThh:mm:ss in the local time of the stop'),
  departure: z.string().optional().describe('Departure, YYYY-MM-DDThh:mm:ss in the local time of the stop'),
  wheelchair_accessible: z.boolean().optional().describe('True when the stop can be boarded in a wheelchair'),
  wheelchair_boarding: z.number().optional().describe('GTFS wheelchair_boarding: 0 unknown, 1 yes, 2 no'),
});

/** One public transport leg of a route. */
export const TransitLegSchema = z.object({
  segment_index: z.number().optional().describe('Position of the leg among the route segments'),
  type: z
    .string()
    .optional()
    .describe(
      'Vehicle type: bus, underground, railway, tram, water_transport, other, shared_bike, shared_scooter, shared_car'
    ),
  line: z.string().optional().describe('Short name of the line'),
  name: z.string().optional().describe('Long name of the line'),
  from: z.string().optional().describe('First stop of the line'),
  towards: z.string().optional().describe('Heading of the line'),
  route_url: z.string().optional().describe('Page of the line on the operator website'),
  agency: z
    .object({
      name: z.string().optional().describe('Operator name'),
      url: z.string().optional().describe('Operator website'),
      phone: z.string().optional().describe('Operator phone'),
      fare_url: z.string().optional().describe('Where tickets can be bought'),
    })
    .optional()
    .describe('The operator'),
  departure: z.string().optional().describe('Departure from the boarding stop, local time, delays included'),
  arrival: z.string().optional().describe('Arrival at the alighting stop, local time, delays included'),
  realtime_status: z.string().optional().describe('delayed, on_time or not_available'),
  departure_delay: z.number().optional().describe('Delay at the boarding stop in seconds, negative when early'),
  arrival_delay: z.number().optional().describe('Delay at the alighting stop in seconds, negative when early'),
  wheelchair_accessible: z.boolean().optional().describe('True when the vehicle can take a wheelchair'),
  bikes_allowed: z.boolean().optional().describe('True when the vehicle can take bicycles'),
  wheelchair_accessibility: z.number().optional().describe('GTFS wheelchair_accessible: 0 unknown, 1 yes, 2 no'),
  bikes_allowance: z.number().optional().describe('GTFS bikes_allowed: 0 unknown, 1 yes, 2 no'),
  stay_on_same_transit: z.boolean().optional().describe('True when the next leg runs on the same vehicle'),
  block_id: z.number().optional().describe('Legs with the same non-zero value run on the same vehicle'),
  color: z.string().optional().describe('Line color, #rrggbb'),
  text_color: z.string().optional().describe('Line text color, #rrggbb'),
  vehicle: z
    .object({
      congestion_level: z.number().optional().describe('GTFS-RT CongestionLevel, 1-4'),
      occupancy_status: z.number().optional().describe('GTFS-RT OccupancyStatus, 0-8'),
      occupancy_percentage: z.number().optional().describe('Occupancy in percent, can exceed 100'),
    })
    .optional()
    .describe('Live crowding of the vehicle'),
  departure_occupancy_status: z
    .number()
    .optional()
    .describe('Occupancy predicted after the boarding stop (GTFS-RT OccupancyStatus, 0-8)'),
  alerts: z.array(ServiceAlertSchema).optional().describe('Service alerts of the trip'),
  stops: z.array(TransitStopSchema).optional().describe('Stops of the leg, boarding stop first'),
});

/** Public transport information of a route. */
export const PublicTransportInfoSchema = z.object({
  fare: z.string().optional().describe('Total ticket price, "<amount> <currency>" per currency, e.g. "10.00 EUR"'),
  frequency: z.number().optional().describe('Seconds between consecutive departures of the same journey'),
  respects_all_conditions: z.boolean().optional().describe('Currently always true'),
  buy_ticket_urls: z.array(z.string()).optional().describe('Links where tickets for this route can be bought'),
  legs: z.array(TransitLegSchema).optional().describe('One entry per public transport leg, in route order'),
});

// === Sections ===

/** Where a section lies on the route. */
const SectionRangeShape = {
  start_point: z.number().optional().describe('Start index in the path coordinates'),
  end_point: z.number().optional().describe('End index in the path coordinates'),
  start_distance: z.number().optional().describe('Start distance from the route start, in meters'),
  end_distance: z.number().optional().describe('End distance from the route start, in meters'),
};

/** Route sections, one array per section type requested in `sections`. */
export const RouteSectionsSchema = z.object({
  surface: z
    .array(z.object({ type: z.string().optional().describe('Surface type, e.g. paved, gravel'), ...SectionRangeShape }))
    .optional()
    .describe('Road surface sections'),
  road_class: z
    .array(
      z.object({ type: z.string().optional().describe('Road class, e.g. motorway, street'), ...SectionRangeShape })
    )
    .optional()
    .describe('Road class sections'),
  speed_limit: z
    .array(
      z.object({ speed: z.number().optional().describe('Speed limit in m/s, 0 when unknown'), ...SectionRangeShape })
    )
    .optional()
    .describe('Speed limit sections'),
  country: z
    .array(z.object({ iso: z.string().optional().describe('Country, ISO 3166-1 alpha-3'), ...SectionRangeShape }))
    .optional()
    .describe('Country sections'),
  restrictions: z
    .array(
      z.object({
        types: z
          .array(z.string())
          .optional()
          .describe('Restriction types on the stretch, e.g. transport_not_allowed, vehicle_width'),
        ...SectionRangeShape,
      })
    )
    .optional()
    .describe('Stretches the vehicle is not allowed on, or where the EV battery breaks its levels'),
});

export type RouteSegment = z.infer<typeof RouteSegmentSchema>;
export type PublicTransportInfo = z.infer<typeof PublicTransportInfoSchema>;
export type RouteSections = z.infer<typeof RouteSectionsSchema>;
