/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { SearchType, TargetType, PoiCategoriesType } from '../types/enums.js';
import { z } from 'zod';

/**
 * Reference location schema for geographic context
 *
 * IMPORTANT: At least one of 'coordinates' or 'location_text' must be provided.
 * You can provide either one or both, but not neither.
 */
export const ReferenceLocationSchema = z
  .object({
    coordinates: z
      .object({
        longitude: z.number().min(-180).max(180).describe('Longitude coordinate'),
        latitude: z.number().min(-90).max(90).describe('Latitude coordinate'),
      })
      .optional()
      .describe(
        'PREFERRED: Precise reference coordinates [longitude, latitude] for location context searches. \
                Either this OR location_text must be provided.'
      ),

    location_text: z.string().optional().describe(
      'Name of the city, county, or region to provide geographic context for the search. \
                Either this OR coordinates must be provided.'
    ),
  })
  .refine((data) => data.coordinates !== undefined || data.location_text !== undefined, {
    message: "Either 'coordinates' or 'location_text' must be provided",
    path: ['coordinates', 'location_text'],
  });

/**
 * Input parameters schema for search operations
 *
 * Defines the structure and validation rules for search requests.
 * All searches require a text query and can be enhanced with additional filters.
 */
export const SearchParametersSchema = z.object({
  type: SearchType.default('free_text').describe(
    "Search operation mode: 'free_text' performs text-based search (requires non-empty 'text' parameter)"
  ),

  text: z.string().describe('Primary search query text (mandatory for all search types)'),

  target: z
    .array(TargetType)
    .optional()
    .describe('Types of results to return, can include addresses, POIs, or both. If omitted, only cities are returned'),

  poi_categories: z.array(PoiCategoriesType).optional().describe(
    "List of Point Of Interest categories matching the 'text' keyword. \
                If omitted, 'text' will be used directly. In the best case, this list is not empty. \
                Valid categories: 'gas_stations', 'parking', 'food&drink', 'accommodation', 'medical_services', \
                'shopping' (e.g. shop, supermarket, mall, etc.), 'car_services', 'public_transport', \
                'wiki', 'education', 'entertainment', 'public_services', 'geographic_area', 'business', \
                'sightseeing', 'religious_places', 'roadside', 'sports', 'uncategorized', 'hydrants', \
                'emergency_services_support', 'civil_emergency_infrastructure'"
  ),

  reference_location: ReferenceLocationSchema.describe(
    "Reference location for geographic context in searches. Must provide either 'coordinates' (preferred) \
                or 'location_text' (city/region/country name)."
  ),

  is_country_reference: z
    .boolean()
    .default(false)
    .describe('Indicates if the reference_location field contains a country name rather than a city/region'),

  locale: z.string().default('en').describe("ISO 3166-1 language code for route instructions. Default 'en'"),

  max_results: z.number().default(5).describe('Maximum number of result locations'),

  estimate_hno: z
    .boolean()
    .default(true)
    .describe('Estimate house number by interpolation when only start and end house numbers exist'),
});

/**
 * TypeScript type derived from the search parameters schema
 */
export type SearchParameters = z.infer<typeof SearchParametersSchema>;

/**
 * Type definition for address information in search responses
 *
 * Provides detailed address breakdown including building details,
 * street information, and administrative divisions.
 */
const AddressSchema = z.object({
  extension: z.string().optional().describe('Building extension or additional address details'),
  building_floor: z.string().optional().describe('Floor number within the building'),
  building_name: z.string().optional().describe('Name of the building or complex'),
  building_room: z.string().optional().describe('Room or unit number within the building'),
  building_zone: z.string().optional().describe('Zone or section within the building'),

  street_name: z.string().optional().describe('Name of the street or road'),
  street_number: z.string().optional().describe('Street number or house number'),
  postal_code: z.string().optional().describe('Postal code or ZIP code'),

  settlement: z.string().optional().describe('Settlement or neighborhood name'),
  city: z.string().optional().describe('City or municipality name'),
  county: z.string().optional().describe('County or administrative district'),
  state: z.string().optional().describe('State or province name'),
  state_code: z.string().optional().describe('State or province abbreviation code'),
  country: z.string().optional().describe('Country name'),
  country_code: z.string().optional().describe("ISO country code (e.g., 'US', 'CA', 'GB')"),
  district: z.string().optional().describe('District or administrative subdivision'),
  crossing1: z.string().optional().describe('First intersecting street name'),
  crossing2: z.string().optional().describe('Second intersecting street name'),
  segment_name: z.string().optional().describe('Road segment or section name'),
});

/**
 * Schema for contact information in search results
 *
 * Contains optional contact details for businesses and POIs
 * including phone, website, and email information.
 */
const ContactSchema = z.object({
  Phone: z.string().optional().describe('Contact phone number for the business or location'),
  URL: z.string().optional().describe('Website URL for the business or location'),
  Email: z.string().optional().describe('Email address for the business or location'),
});

/**
 * Comprehensive schema for search response data
 *
 * Defines the structure of individual search results including
 * location details, contact information, and metadata.
 */
export const WaypointResponseSchema = z.object({
  name: z.string().describe('Location name'),

  native_name: z.string().optional().describe('Native location name'),

  coordinates: z
    .object({
      longitude: z.number(),
      latitude: z.number(),
    })
    .describe('Location coordinates'),

  description: z.string().describe('Location description'),

  address: AddressSchema.optional().describe('Address components'),

  contact: ContactSchema.optional().describe('Contact information'),

  distance: z.number().optional().describe('Distance from reference location in meters'),
});

/**
 * Type definition for individual search result items
 */
export type WaypointResponse = z.infer<typeof WaypointResponseSchema>;
