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
 * The broad POI categories of the Search API: each one covers every detailed category of
 * its group (for example "food&drink" covers "bakery", "restaurant" and "bar").
 */
export const POI_BROAD_CATEGORIES = [
  'gas_stations',
  'parking',
  'food&drink',
  'accommodation',
  'medical_services',
  'shopping',
  'car_services',
  'public_transport',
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
  'charging_stations',
  'bike_charging_stations',
  'bike_parking',
] as const;

/**
 * Point of Interest categories for filtered searches: every value of the Search API's
 * `categories`, broad and detailed, grouped as in its "POI Categories" list.
 */
export const PoiCategoriesType = z.enum([
  // Fuel Stations
  'gas_stations',
  'petrol_station',
  // Parking
  'park_and_ride',
  'car_park',
  'parking',
  'parking_meter',
  'rv_park',
  // Food & Drink
  'bakery',
  'bar',
  'coffee_shop',
  'drinking_water',
  'fast_food',
  'food&drink',
  'restaurant',
  'specialty_food_store',
  'tea_house',
  'wine_and_spirits',
  'winery',
  // Accommodation
  'accommodation',
  'alpine_hut',
  'booking.com_hotel',
  'camping',
  'chalet',
  'hotel',
  // Medical Services
  'dentist',
  'emergency_service',
  'health_care_service',
  'hospital',
  'medical_service',
  'medical_services',
  'optician',
  'pharmacy',
  'physician',
  'retirement_home',
  'veterinarian',
  // Shopping
  'agriculture',
  'automobile_dealership',
  'bicycle_shop',
  'bicycle_tube_vending_machine',
  'butcher',
  'cigarettes_vending_machine',
  'clothing_store',
  'coffee_vending_machine',
  'convenience_store',
  'department_store',
  'discount_store',
  'do_it_yourself',
  'drinks_vending_machine',
  'electronics_store',
  'entertainment_electronics',
  'floor_coverings_and_carpets',
  'flowers',
  'food_vending_machine',
  'furniture',
  'garden_centre',
  'gift_shop',
  'glass_and_windows',
  'grocery',
  'hairdresser',
  'hardware_store',
  'home_improvement',
  'home_improvement_centre',
  'home_specialty_store',
  'jewellery',
  'lottery_shop',
  'major_appliance',
  "men's_apparel",
  'motorcycle_dealership',
  'music',
  'newspaper_vending_machine',
  'office_supply_store',
  'other_general_merchandise',
  'paint_shop',
  'photography',
  'shoe_store',
  'shopping',
  'specialty_clothing_store',
  'specialty_store',
  'sporting_goods_store',
  'variety_store',
  'vending_machine',
  "women's_apparel",
  // Car Services
  'auto_dealership_-_used_cars',
  'auto_parts',
  'auto_service',
  'automobile_club',
  'car_services',
  'car_sharing',
  'car_wash',
  // Public Transport
  'airport',
  'bicycle_rental',
  'bus_station',
  'commuter_train_station',
  'ferry_terminal',
  'helipad',
  'local_transit',
  'marina',
  'public_transit_stop',
  'public_transit_tickets_kiosk',
  'public_transport',
  'ski_lift',
  'taxi_stand',
  'train_station',
  'tram_station',
  'transportation_service',
  // Wikipedia
  'wiki',
  'wikipedia',
  // Education
  'education',
  'higher_education',
  'library',
  'school',
  'science_and_research_institute',
  // Entertainment
  'amusement_park',
  'animal_park',
  'banquet_hall',
  'casino',
  'cinema',
  'cocktail_lounge',
  'entertainment',
  'night_club',
  'nightlife',
  'performing_arts',
  'video_rental',
  // Public Services
  'animal_waste_bags_dispenser',
  'child_care_centre',
  'city_hall',
  'civic_centre',
  'convention_centre',
  'county_council',
  'court_house',
  'embassy',
  'fire_station',
  'government_office',
  'military_base',
  'parcel_locker',
  'police_service',
  'police_station',
  'post_office',
  'public_services',
  'public_toilets',
  'recycling',
  'social_service',
  'waste_and_sanitary',
  // Geographical Area
  'archaeological_site',
  'border_crossing',
  'cave',
  'forest',
  'geographic_area',
  'island',
  'national_park',
  'neighbourhood',
  'peak',
  'playground',
  'recreation_area',
  'water',
  // Business
  'atm',
  'bank',
  'bicycle_service',
  'boats',
  'business',
  'business_facility',
  'business_services',
  'cheque_cashing_service',
  'communication',
  'computers_and_software',
  'currency_exchange',
  'dry_cleaning_and_laundry',
  'funeral_director',
  'industrial',
  'money_transferring_service',
  'mover',
  'real_estate_agency',
  'repair_service',
  'route_66',
  'storage',
  'tailor_shop',
  'tax_services',
  'telecom',
  'timber',
  'toll_station',
  'travel_agent',
  'weigh_station',
  // Sightseeing
  'historical_monument',
  'lighthouse',
  'museum',
  'sightseeing',
  'tourist_attraction',
  'tourist_information',
  'viewpoint',
  'windmill',
  // Religious Places
  'cemetery',
  'church',
  'mosque',
  'place_of_worship',
  'religious_places',
  'synagogue',
  'temple',
  // Roadside
  'bicycle_traffic_light',
  'give_way_sign',
  'pedestrian_crossing',
  'pedestrian_traffic_light',
  'race_track',
  'rest_area',
  'road_assistance',
  'roadside',
  'shelter',
  'stop_sign',
  'traffic_calming',
  'traffic_light',
  // Sports
  'bowling_centre',
  'golf_course',
  'golf_practice_range',
  'health_club',
  'ice_skating',
  'recreation',
  'ski_resort',
  'sporting_and_instructional_camp',
  'sports',
  'sports_activities',
  'sports_centre',
  'sports_complex',
  'swimming_pool',
  // Uncategorized
  'loading_dock',
  'rope',
  'tree',
  'uncategorized',
  // Hydrants
  'fire_hydrant',
  'hydrants',
  'pillar_hydrant',
  'pipe_hydrant',
  'pond_hydrant',
  'sump_buster',
  'underground_hydrant',
  'wall_hydrant',
  'water_tank_hydrant',
  // Emergency Services Support
  'ambulance_station',
  'defibrillator',
  'emergency_landing_site',
  'emergency_phone',
  'emergency_services_support',
  'emergency_ward_entrance',
  'emergency_ward_entrance_-_rescue_service',
  'emergency_ward_entrance_-_walk_in',
  'first_aid_kit',
  // Civil Emergency Infrastructure
  'air_raid_siren',
  'civil_emergency_infrastructure',
  'emergency_access_point',
  'emergency_assembly_point',
  'emergency_assembly_point_-_earthquake',
  'emergency_assembly_point_-_fire',
  'emergency_assembly_point_-_flood',
  'emergency_assembly_point_-_landslide',
  'emergency_assembly_point_-_tornado',
  'emergency_assembly_point_-_tsunami',
  'fire_siren',
  'siren',
  'tornado_siren',
  'tsunami_siren',
  // Charging Stations
  'charging_station',
  'charging_stations',
  // Bicycle Charging Stations
  'bicycle_charging_station',
  'bike_charging_stations',
  // Bicycle Parking
  'bicycle_parking',
  'bike_parking',
  // Other
  'advertising',
  'block',
  'bollard',
  'bus_trap',
  'chain',
  'gate',
  'hamlet',
  'lift_gate',
  'named_place',
  'power_tower',
  'public_sport_airport',
  'residential_area',
  'slipway',
  'utilities',
  'water_tower',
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
 * Route optimization strategies / cost models.
 *
 * - fastest: Minimize travel time (default; valid for all transport modes).
 * - shortest: Minimize distance (valid for all transport modes).
 * - economic: Energy-minimizing cost model. VALID ONLY for e-bikes —
 *   requires `transport="bike"` AND `vehicle.profile` set to a pedelec/spedelec
 *   sub-profile (e.g. `"city_pedelec"`, `"road_spedelec"`). Not valid for cars,
 *   trucks, regular bikes, or pedestrians.
 * - scenic: Prefers scenic roads at the cost of travel time. Valid ONLY for
 *   motorized transports (car, truck/lorry); for bike, pedestrian, and public
 *   it is silently coerced to `fastest`.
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
export const AvoidableFeature = z.enum([
  'highway',
  'toll',
  'ferry',
  'unpaved',
  'turnaround',
  'traffic',
  'roadblocks',
  'immutable_roadblocks',
]);

/**
 * Level of detail in routing responses
 * - full: Complete route with path and turn-by-turn instructions
 * - path: Route path only without detailed instructions
 * - timedistance: Only time and distance information
 */
export const DetailsLevel = z.enum(['full', 'path', 'timedistance']);

/**
 * How a route result describes the path of the route:
 * - instructions: turn-by-turn instructions (no geometry)
 * - points: the route line as a list of [longitude, latitude] points
 * - polyline: the route line as one encoded polyline string
 */
export const RouteOutputFormat = z.enum(['instructions', 'points', 'polyline']);

/**
 * Preferences for intermediate poi placement along routes
 */
export const StopPreference = z.enum([
  'based on reference location',
  'midpoint of the route',
  'after some distance from departure',
  'no matter',
]);

/**
 * Waypoint types for routing
 * - reference_poi: Points of Interest (businesses, landmarks, etc.) around a reference location
 * - along_route_poi: Points of Interest (businesses, landmarks, etc.) searched along the route
 * - address: Specific addresses, locations or cities
 * - coordinates: Raw geographic coordinates [longitude, latitude]
 */
export const WaypointType = z.enum(['reference_poi', 'along_route_poi', 'address', 'coordinates']);

// === ROUND TRIP / ISOCHRONE ENUMS ---

/**
 * Transport mode detailed profiles for specialized routing
 *
 * - road / cross / city / mountain: for bike transport mode. Default value is 'city'
 * - road_pedelec / cross_pedelec / city_pedelec / mountain_pedelec: for bike transport mode with eBike pedelec tuning
 * - road_spedelec / cross_spedelec / city_spedelec / mountain_spedelec: for bike transport mode with eBike s-pedelec tuning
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
  'road_spedelec',
  'cross_spedelec',
  'city_spedelec',
  'mountain_spedelec',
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

/**
 * EV charging connector types (`vehicle.charger_ports` of the Routing API).
 */
export const ChargerPortType = z.enum([
  'type1',
  'type2',
  'nacs',
  'ccs1',
  'ccs2',
  'chademo',
  'chaoji',
  'gbt_ac',
  'gbt_dc',
  'type3a',
  'type3c',
  'iec60309_1p16',
  'iec60309_3p16',
  'iec60309_3p32',
  'domestic_ef',
  'domestic_h',
]);

/**
 * How an EV route weighs charging stops (`vehicle.charge_stops_bias`).
 * - balanced: fastest arrival, charging included (API default)
 * - fewer: each stop costs 20 minutes extra in the planning
 * - more: the stop overhead is not counted, so shorter charges at a low battery win
 */
export const ChargeStopsBias = z.enum(['balanced', 'fewer', 'more']);

/**
 * Route sections the Routing API can return (`sections`).
 */
export const RouteSectionType = z.enum(['surface', 'road_class', 'speed_limit', 'country', 'restrictions']);

// === RENDERING ENUMS ---
/**
 * Render type enumeration
 */
export const RenderType = z.enum(['map_location', 'routing', 'isochrone', 'round_trip']);

/**
 * Output render format enumeration
 */
export const RenderFormat = z.enum(['image/png', 'image/jpeg', 'image/webp']);

/**
 * Display type for the interactive map.
 */
export const InteractiveMapDisplayType = z.enum([
  'location',
  'routing',
  'isochrone',
  'round_trip',
  'search_results',
  'geofence',
  'path',
]);

// === GEOfENCE ENUMS ---

/**
 * Geofence shape types
 */
export const GeofenceFormat = z.enum(['polygon', 'circle', 'rectangle']);

/**
 * Geofence operation types
 */
export const GeofenceOperation = z.enum(['create', 'read', 'update', 'delete', 'check_point']);
