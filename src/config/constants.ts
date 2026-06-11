/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * API Endpoints Configuration
 * Centralized location for all MagicLane API endpoint URLs
 */
export const API_ENDPOINTS = {
  ROUTING: 'https://api.magiclane.net/api/v1/routing',
  ISOCHRONE: 'https://api.magiclane.net/api/v1/isochrones',
  SEARCH: 'https://api.magiclane.net/api/v1/locate',
  REVERSE_GEOCODE: 'https://api.magiclane.net/api/v1/revgeocode',
  MAP_RENDER: 'https://api.magiclane.net/api/v1/scene/render',
  GEOFENCE: {
    ADD_AREA: 'https://api.magiclane.net/api/v1/add_geofence_area',
    GET_AREAS: 'https://api.magiclane.net/api/v1/get_geofence_areas',
    GET_AREA_BY_KEY: 'https://api.magiclane.net/api/v1/get_geofences_by_keywords',
    GET_PROXIMITY_AREAS: 'https://api.magiclane.net/api/v1/get_geofence_proximity_areas',
    CHECK_CONTAIN_LOCATION: 'https://api.magiclane.net/api/v1/geofences_contain_locations',
    UPDATE_AREA: 'https://api.magiclane.net/api/v1/update_geofence_area',
    DELETE_AREAS: 'https://api.magiclane.net/api/v1/remove_geofence_areas',
  },
  VECTOR_TILES: 'https://api.magiclane.net/api/v1/tiles',
  FLEET_MANAGEMENT: {
    OPTIMIZE: 'https://api.magiclane.net/api/v1/fleetmanagement/optimize',
    STATUS: 'https://api.magiclane.net/api/v1/fleetmanagement/requests',
  },
} as const;

/**
 * HTTP Configuration
 * Timeout, retry, and polling settings for API requests
 */
export const HTTP_CONFIG = {
  DEFAULT_TIMEOUT_SECONDS: 30,
  RETRY: {
    MAX_ATTEMPTS: 3,
    INITIAL_DELAY_MS: 1000,
    BACKOFF_MULTIPLIER: 2,
    RETRYABLE_STATUS_CODES: [408, 429, 500, 502, 503, 504],
  },
  VRP_POLLING: {
    MAX_ATTEMPTS: 60,
    POLL_INTERVAL_MS: 500,
    TIMEOUT_SECONDS: 30, // 60 * 500ms = 30 seconds
  },
} as const;

/**
 * Default Routing Parameters
 * Standard values for route calculation requests
 */
export const ROUTING_DEFAULTS = {
  TRANSPORT: 'car',
  TYPE: 'fastest',
  LOCALE: 'en',
  DETAILS_LEVEL: 'full',
  NUMBER_OF_ROUTES: 1,
  FITNESS_FACTOR: 0.5,
  EMERGENCY: false,
  AVOID: [],
  MAX_DEVIATION_METERS: 1000,
  FUEL: 'petrol',
} as const;

/**
 * Default Search Parameters
 * Standard values for location search requests
 */
export const SEARCH_DEFAULTS = {
  LOCALE: 'en',
  LIMIT: 5,
  EXACT: false,
  FUZZY: true,
  DEBUG: false,
} as const;

/**
 * Map Rendering Defaults
 * Standard dimensions and settings for static map generation
 */
export const MAP_RENDER_DEFAULTS = {
  WIDTH_PX: 800,
  HEIGHT_PX: 600,
  MIN_SIZE_PX: 200,
  MAX_SIZE_PX: 2000,
  SEARCH_RADIUS_METERS: 500,
  OUTPUT_FORMAT: 'image/png',
} as const;

/**
 * Vehicle Parameter Limits
 * Validation ranges for vehicle specifications
 */
export const VEHICLE_LIMITS = {
  MASS: {
    MIN_KG: 5, // bicycle
    MAX_KG: 60000, // heavy truck
  },
  SPEED: {
    MIN_MS: 0.1, // 0.36 km/h
    MAX_MS: 83.33, // 300 km/h
  },
  DIMENSIONS: {
    HEIGHT: { MIN_CM: 50, MAX_CM: 500 },
    LENGTH: { MIN_CM: 100, MAX_CM: 2500 },
    WIDTH: { MIN_CM: 50, MAX_CM: 300 },
  },
  AXLE_WEIGHT: {
    MIN_KG: 100,
    MAX_KG: 20000,
  },
  EV: {
    BATTERY: { MIN_WH: 100, MAX_WH: 200000 },
    SOC: { MIN: 0, MAX: 1 },
    CHARGER_OVERHEAD_MINUTES: { MIN: 0, MAX: 60 },
    MIN_CHARGING_PORTS: 1,
    MIN_RANGE_METERS: 5000,
  },
} as const;

/**
 * Coordinate Limits
 * Valid ranges for geographic coordinates
 */
export const GEO_LIMITS = {
  LONGITUDE: { MIN: -180, MAX: 180 },
  LATITUDE: { MIN: -90, MAX: 90 },
} as const;

/**
 * Round Trip Defaults
 * Standard values for circular route generation
 */
export const ROUND_TRIP_DEFAULTS = {
  TRANSPORT: 'car',
  TYPE: 'fastest',
  LOCALE: 'en',
  PROFILE: 'city',
  NUMBER_OF_ROUTES: 1,
  TERRAIN: false,
  RANDOM_SEED: 0,
  DEPARTURE_TIME: 0, // current time
} as const;

/**
 * Isochrone Defaults
 * Standard values for reachability analysis
 */
export const ISOCHRONE_DEFAULTS = {
  TRANSPORT: 'car',
  TYPE: 'fastest',
  LOCALE: 'en',
  GEOMETRY: 'lineString',
  DEBUG: false,
} as const;

/**
 * Waypoint Response Defaults
 * Default values for missing waypoint properties
 */
export const WAYPOINT_DEFAULTS = {
  DESCRIPTION: '',
  ADDRESS: undefined,
  NATIVE_NAME: '',
  STOP_PREFERENCE: 'no matter',
} as const;

/**
 * Geofence Defaults
 * Default values for geofence operations
 */
export const GEOFENCE_DEFAULTS = {
  PROXIMITY_DISTANCE_METERS: 1000,
  PROXIMITY_LIMIT: 10,
  MIN_POLYGON_POINTS: 3,
  MIN_GEOFENCE_COUNT: 1,
  MIN_LOCATION_COUNT: 1,
} as const;

/**
 * Polygon and Area Defaults
 * Default values for polygon and area definitions
 */
export const POLYGON_DEFAULTS = {
  MIN_POINTS: 3,
  MIN_CORNERS: 2,
} as const;

/**
 * Search Along Route Configuration
 * Tuning parameters for windowed POI search along a route polyline
 */
export const SEARCH_ALONG_ROUTE_CONFIG = {
  WINDOW_RATIO: 0.3,
  FALLBACK_WINDOW_RATIO: 0.65,
  FALLBACK_EXPANDED_RADIUS: 5000,
  RESULT_LIMIT: 30,
} as const;

/**
 * Error Handling Configuration
 * Settings for error message formatting and truncation
 */
export const ERROR_CONFIG = {
  MAX_DETAILS_LENGTH: 500,
  TRUNCATION_SUFFIX: '...',
} as const;
