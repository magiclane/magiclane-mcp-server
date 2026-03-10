/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { z } from 'zod';

// === SEARCH ENUMS ===

/**
 * Target types for search results
 * - pois: Points of Interest (businesses, landmarks, etc.)
 * - addresses: Specific addresses and locations
 * - cities: Cities, districts, and communities
 */
export const TargetType = z.enum(['pois', 'addresses', 'cities']);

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
 * - economic: Optimize for fuel efficiency
 * - scenic: Prefer scenic routes
 */
export const RoutingType = z.enum(['fastest', 'shortest', 'economic', 'scenic']);

/**
 * Geometry format for route responses
 * - lineString: GeoJSON LineString format
 * - polyline: Encoded polyline format
 */
export const GeometryFormat = z.enum(['lineString', 'polyline']);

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
 * Transport mode detailed profiles for specialized routing
 *
 * - road / cross / city / mountain: for bike transport mode. Default value is 'city'
 * - road_pedelec / cross_pedelec / city_pedelec / mountain_pedelec: for bike transport mode with eBike pedelec tuning
 * - hike / walk: for pedestrian transport mode. Default value is 'walk'
 */
export const ProfilePreference = z.enum([
  'road',
  'cross',
  'city',
  'mountain',
  'road_pedelec',
  'cross_pedelec',
  'city_pedelec',
  'mountain_pedelec',
  'hike',
  'walk',
]);

/**
 * Fuel types for vehicle routing
 * - electric: Electric vehicles (enables EV routing with charging station stops)
 * - petrol: Gasoline/petrol vehicles
 * - diesel: Diesel vehicles
 * - lpg: LPG (Liquefied Petroleum Gas) vehicles
 */
export const FuelType = z.enum(['electric', 'petrol', 'diesel', 'lpg']);

// === ROUND TRIP ENUMS ---

/**
 * Transport modes available for round trip calculations
 */
export const RoundTripTransportType = z.enum(['car', 'bike', 'pedestrian']);

// === RENDERING ENUMS ---

/**
 * Render type enumeration
 */
export const RenderType = z.enum(['routing', 'isochrone', 'round_trip', 'static_map']);

/**
 * Output render format enumeration
 */
export const RenderFormat = z.enum(['image/png', 'image/jpeg', 'image/webp']);

// === GEOfENCE ENUMS ---

/**
 * Geofence shape types
 */
export const GeofenceFormat = z.enum(['polygon', 'circle', 'rectangle']);

/**
 * Geofence operation types
 */
export const GeofenceOperation = z.enum(['create', 'read', 'update', 'delete', 'check_point']);
