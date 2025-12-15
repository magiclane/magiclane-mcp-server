/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';

// === SEARCH ENUMS ===

/**
 * Available search types for location queries
 */
export const SearchType = z.enum(['free_text']);

/**
 * Target types for search results
 * - pois: Points of Interest (businesses, landmarks, etc.)
 * - addresses: Specific addresses and locations
 */
export const TargetType = z.enum(['pois', 'addresses']);

/**
 * Point of Interest categories for filtered searches
 * Comprehensive list covering transportation, services, entertainment, and infrastructure
 */
export const PoiCategoriesType = z.enum([
  'gas_stations',
  'parking',
  'food&drink',
  'accommodation',
  'medical_services',
  'shopping',
  'car_services',
  'public_transport',
  'wiki',
  'education',
  'entertainment',
  'public_services',
  'geographic_area',
  'business',
  'sightseeing',
  'religious_places',
  'roadside',
  'sports',
  'uncategorized',
  'hydrants',
  'emergency_services_support',
  'civil_emergency_infrastructure',
]);

// === ROUTING ENUMS ===

/**
 * Available transport modes for routing calculations
 * - car: Standard passenger vehicle
 * - lorry/truck: Heavy goods vehicles
 * - pedestrian: Walking routes
 * - bike: Bicycle routes
 * - public: Public transportation
 */
export const TransportType = z.enum(['car', 'lorry', 'truck', 'pedestrian', 'bike', 'public']);

/**
 * Route optimization strategies
 * - fastest: Minimize travel time
 * - shortest: Minimize distance
 * - eco: Optimize for fuel efficiency
 * - scenic: Prefer scenic routes
 */
export const RoutingType = z.enum(['fastest', 'shortest', 'eco', 'scenic']);

/**
 * Geometry format for route responses
 * - lineString: GeoJSON LineString format
 * - polyline: Encoded polyline format
 */
export const GeometryType = z.enum(['lineString', 'polyline']);

/**
 * Route features to avoid during calculation
 */
export const AvoidableFeature = z.enum(['highway', 'toll', 'ferry', 'unpaved', 'turnaround', 'traffic', 'roadblocks']);

/**
 * Level of detail in routing responses
 * - full: Complete route with path and turn-by-turn instructions
 * - path: Route path only without detailed instructions
 * - timedistance: Only time and distance information
 */
export const DetailsLevel = z.enum(['full', 'path', 'timedistance']);

/**
 * Preferences for intermediate stop placement along routes
 */
export const StopPreference = z.enum([
  'close to destination',
  'close to departure',
  'midpoint of the route',
  'no matter',
  'fix location',
]);

// === ROUND TRIP / ISOCHRONE ENUMS ===

/**
 * Transport modes available for round trip calculations
 */
export const RoundTripTransportType = z.enum(['car', 'bike', 'pedestrian']);

/**
 * Penalty types for route optimization algorithms
 */
export const PenaltyType = z.enum(['no penalty', 'multiple penalty', 'penalty per link']);

/**
 * Optimization types for round trip routes
 */
export const RoundTripType = z.enum(['fastest', 'shortest', 'eco']);

/**
 * Range measurement types for isochrone calculations
 * - distance: Calculate based on travel distance
 * - time: Calculate based on travel time
 */
export const RangeType = z.enum(['distance', 'time']);

/**
 * Units for distance-based range calculations
 */
export const DistanceRangeUnits = z.enum(['meters', 'kilometers']);

/**
 * Units for time-based range calculations
 */
export const TimeRangeUnits = z.enum(['seconds', 'minutes', 'hours']);
