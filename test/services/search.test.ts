/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import {
  getSearchContent,
  getFirstSearchResult,
  getCoordinateLocation,
  getLocation,
  searchCityByName,
  withPlaceName,
  farFromReferenceNote,
} from '../../src/services/search.js';
import type { SearchParameters } from '../../src/schemas/search-parameters.js';
import * as requests from '../../src/utils/requests.js';
import type { Coordinates, WaypointLocationParameters } from '../../src/schemas/waypoints-parameters.js';
import type { ErrorResponse } from '../../src/types/index.js';

// Mock the requests module
let mockApiResponse: any = null;

vi.spyOn(requests, 'fetchApiResponse').mockImplementation(async (url: string, _payload: any): Promise<any> => {
  if (mockApiResponse) {
    return mockApiResponse;
  }
  // Hermetic guard: never fall through to the live API from tests.
  return { error: `Unmocked fetchApiResponse call in test: ${url}`, status_code: 599 };
});

describe('Search Service', () => {
  beforeEach(() => {
    mockApiResponse = null;
    // Restore the original mock implementation
    vi.mocked(requests.fetchApiResponse).mockImplementation(async (url: string, _payload: any): Promise<any> => {
      if (mockApiResponse) {
        return mockApiResponse;
      }
      // Hermetic guard: never fall through to the live API from tests.
      return { error: `Unmocked fetchApiResponse call in test: ${url}`, status_code: 599 };
    });
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('should prefer city result in getFirstSearchResult for cities target', async () => {
    mockApiResponse = {
      results: [
        {
          name: 'Paris District',
          coordinates: [2.35, 48.85],
          description: 'Some other type',
        },
        {
          name: 'Paris',
          coordinates: [2.3522, 48.8566],
          description: 'Cities/District/Community',
        },
      ],
    };

    const searchParams: SearchParameters = {
      text: 'Paris',
      reference_location: { location_text: 'France' },
      target: 'cities',
      locale: 'en',
      limit: 5,
    };

    const result = await getFirstSearchResult(searchParams, {});

    expect(result).not.toHaveProperty('error');
    if (!('error' in result)) {
      expect(result.name).toBe('Paris');
      expect(result.description).toBe('Cities/District/Community');
    }
  });
  it('should prefer first result in getFirstSearchResult for cities target', async () => {
    mockApiResponse = {
      results: [
        {
          name: 'Paris District',
          coordinates: [2.35, 48.85],
          description: 'Some type',
        },
        {
          name: 'Paris',
          coordinates: [2.3522, 48.8566],
          description: 'Some other type',
        },
      ],
    };

    const searchParams: SearchParameters = {
      text: 'Paris',
      reference_location: { location_text: 'France' },
      target: 'cities',
      locale: 'en',
      limit: 5,
    };

    const result = await getFirstSearchResult(searchParams, {});

    expect(result).not.toHaveProperty('error');
    if (!('error' in result)) {
      expect(result.name).toBe('Paris District');
      expect(result.description).toBe('Some type');
    }
  });

  it('should perform basic location search', async () => {
    const mockSearchResponse = {
      results: [
        {
          id: 'paris_001',
          name: 'Paris',
          coordinates: [2.3522, 48.8566],
          description: 'Cities/District/Community',
          address: {
            city: 'Paris',
            state: 'Île-de-France',
            country: 'France',
            'country code': 'FRA',
          },
          distance: 0,
        },
      ],
    };

    mockApiResponse = mockSearchResponse;

    const searchParams: SearchParameters = {
      text: 'Paris, France',
      reference_location: { location_text: 'France' },
      target: 'cities',
      locale: 'en',
      limit: 5,
    };

    const result = await getSearchContent(searchParams);

    expect(result).not.toHaveProperty('error');
    if ('error' in result) {
      throw new Error(`Search failed: ${result.error}`);
    }
    expect(result).toBeInstanceOf(Array);
    expect(result).toHaveLength(1);

    const firstResult = result[0];
    expect(firstResult.name).toBe('Paris');
    expect(firstResult.coordinates).toBeDefined();
    expect(firstResult.coordinates).toBeInstanceOf(Array);
    expect(firstResult.coordinates).toHaveLength(2);
    expect(firstResult.coordinates[0]).toBe(2.3522);
    expect(firstResult.coordinates[1]).toBe(48.8566);
    expect(firstResult.description).toBe('Cities/District/Community');
    expect(firstResult.address).toBeDefined();
  });

  it('should search for POIs', async () => {
    const mockPOIResponse = {
      results: [
        {
          id: 'restaurant_001',
          name: 'Le Bistro',
          coordinates: [2.35, 48.8555],
          description: 'Restaurant',
          address: {
            'street name': 'Rue de la Paix',
            city: 'Paris',
            country: 'France',
          },
          contact: {
            Phone: '+33 1 23 45 67 89',
          },
        },
      ],
    };

    mockApiResponse = mockPOIResponse;

    const searchParams: SearchParameters = {
      text: 'restaurant',
      reference_location: {
        location_text: 'Paris, France',
      },
      target: 'pois',
      poi_categories: ['food&drink'],
      locale: 'en',
      limit: 5,
    };

    const result = await getSearchContent(searchParams);

    expect(result).not.toHaveProperty('error');
    if ('error' in result) {
      throw new Error(`Search failed: ${result.error}`);
    }
    expect(result).toBeInstanceOf(Array);

    const poi = result[0];
    expect(poi.description).toBe('Restaurant');
    expect(poi.contact).toBeDefined();
    if (poi.contact) {
      expect(poi.contact.Phone).toBeDefined();
    }
  });

  it('should return first search result', async () => {
    const mockMultipleResults = {
      results: [
        {
          id: 'paris_fr',
          name: 'Paris, France',
          coordinates: [2.3522, 48.8566],
          description: 'Cities/District/Community',
        },
        {
          id: 'paris_tx',
          name: 'Paris, Texas',
          coordinates: [-95.5555, 33.6609],
          description: 'Cities/District/Community',
        },
      ],
    };

    mockApiResponse = mockMultipleResults;

    const searchParams: SearchParameters = {
      text: 'Paris',
      reference_location: {
        location_text: 'France',
      },
      target: 'cities',
      locale: 'en',
      limit: 5,
    };

    const result = await getFirstSearchResult(searchParams, {});

    expect(result).not.toHaveProperty('error');
    if ('error' in result) {
      throw new Error(`Search failed: ${result.error}`);
    }
    expect(result.name).toBe('Paris, France');
    expect(result.coordinates).toBeDefined();
    expect(result.coordinates).toBeInstanceOf(Array);
    expect(result.coordinates).toHaveLength(2);
    expect(result.coordinates[0]).toBe(2.3522);
    expect(result.coordinates[1]).toBe(48.8566);
  });

  it('should handle empty search results', async () => {
    mockApiResponse = { results: [] };

    const searchParams: SearchParameters = {
      text: 'NonexistentLocation12345',
      reference_location: {
        location_text: 'Nowhere',
      },
      target: 'cities',
      locale: 'en',
      limit: 5,
    };

    const result = await getSearchContent(searchParams);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('No results found');
  });

  it('should handle API errors', async () => {
    mockApiResponse = {
      error: 'Search service temporarily unavailable',
      status_code: 500,
    };

    const searchParams: SearchParameters = {
      text: 'Paris',
      reference_location: { location_text: 'France' },
      target: 'cities',
      locale: 'en',
      limit: 5,
    };

    const result = await getSearchContent(searchParams);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toBe('Search service temporarily unavailable');
    expect((result as any).status_code).toBe(500);
  });

  it('should search with reference coordinates', async () => {
    const mockCoordinateResponse = {
      results: [
        {
          id: 'coord_001',
          name: 'Specific Location',
          coordinates: '2.3522, 48.8566',
          description: 'Precise coordinate result',
          address: {
            'street name': 'Avenue des Champs-Élysées',
            city: 'Paris',
            country: 'France',
          },
        },
      ],
    };

    mockApiResponse = mockCoordinateResponse;

    const searchParams: SearchParameters = {
      text: 'landmark',
      reference_location: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
        location_text: 'Paris, France',
      },
      target: 'pois',
      locale: 'en',
      limit: 5,
    };

    const result = await getSearchContent(searchParams);

    expect(result).not.toHaveProperty('error');
    if ('error' in result) {
      throw new Error(`Search failed: ${result.error}`);
    }
    expect(result).toBeInstanceOf(Array);

    const location = result[0];
    expect(location.address).toBeDefined();
    if (location.address) {
      expect(location.address['street name']).toBeDefined();
    }
  });

  it('should handle search city by name with empty results', async () => {
    mockApiResponse = { results: [] };

    const searchParams: SearchParameters = {
      text: 'UnknownCity',
      reference_location: { location_text: 'UnknownCountry' },
      target: 'cities',
      locale: 'en',
      limit: 5,
    };

    const result = await getSearchContent(searchParams);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('No results found');
    expect((result as any).status_code).toBe(404);
  });

  it('should handle POI search with missing coordinates', async () => {
    let callCount = 0;
    vi.mocked(requests.fetchApiResponse).mockImplementation(async (url: string, _payload: any): Promise<any> => {
      callCount++;
      if (callCount === 1) {
        // First call for reference location returns no coordinates
        return { results: [] };
      }
      return mockApiResponse || { error: `Unmocked fetchApiResponse call in test: ${url}`, status_code: 599 };
    });

    const searchParams: SearchParameters = {
      text: 'restaurant',
      reference_location: {
        location_text: 'InvalidLocation',
      },
      target: 'pois',
      poi_categories: ['food&drink'],
      locale: 'en',
      limit: 5,
    };

    const result = await getSearchContent(searchParams);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Coordinates or location text is required for POI searches');
    expect((result as any).status_code).toBe(400);
  });

  it('should cache reference location coordinates in getFirstSearchResult', async () => {
    let callCount = 0;
    vi.mocked(requests.fetchApiResponse).mockImplementation(async (_url: string, _payload: any): Promise<any> => {
      callCount++;
      if (callCount === 1) {
        // First call for reference location
        return {
          results: [
            {
              name: 'Paris',
              coordinates: [2.3522, 48.8566],
              description: 'Cities/District/Community',
            },
          ],
        };
      }
      // Second call for actual search
      return {
        results: [
          {
            name: 'Le Restaurant',
            coordinates: [2.35, 48.85],
            description: 'Restaurant',
          },
        ],
      };
    });

    const cache: Record<string, Coordinates> = {};
    const searchParams: SearchParameters = {
      text: 'restaurant',
      reference_location: {
        location_text: 'Paris',
      },
      target: 'pois',
      poi_categories: ['food&drink'],
      locale: 'en',
      limit: 5,
    };

    const result = await getFirstSearchResult(searchParams, cache);

    expect(result).not.toHaveProperty('error');
    expect((cache['Paris'] as Coordinates)[0]).toEqual(2.3522);
    expect((cache['Paris'] as Coordinates)[1]).toEqual(48.8566);
  });

  it('should handle getCoordinateLocation with direct coordinates', async () => {
    const waypointParams = {
      coordinates: {
        longitude: 2.3522,
        latitude: 48.8566,
      },
    };

    const result: Coordinates | ErrorResponse = await getCoordinateLocation(waypointParams);

    expect(result).not.toHaveProperty('error');
    expect(result).toBeInstanceOf(Array);
    expect(result).toHaveLength(2);
    expect((result as Coordinates)[0]).toBe(2.3522);
    expect((result as Coordinates)[1]).toBe(48.8566);
  });

  it('should handle getCoordinateLocation with missing location parameters', async () => {
    const waypointParams = {};

    const result: Coordinates | ErrorResponse = await getCoordinateLocation(waypointParams);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Location must specify either coordinates');
    expect((result as any).status_code).toBe(400);
  });

  it('should handle getCoordinateLocation with empty search results', async () => {
    mockApiResponse = { results: [] };

    const waypointParams: WaypointLocationParameters = {
      location: {
        text: 'NonexistentPlace12345',
        target: 'cities' as const,
        reference_location: { location_text: 'UnknownRegion' },
        locale: 'en',
        limit: 5,
      },
    };

    const result: Coordinates | ErrorResponse = await getCoordinateLocation(waypointParams);

    expect(result).toHaveProperty('error');
    expect((result as any).error).toContain('Unable to resolve location');
    expect((result as any).error).toContain('NonexistentPlace12345');
    expect((result as any).error).toContain('No results found for');
    expect((result as any).status_code).toBe(404);
  });

  describe('searchCityByName', () => {
    it('should perform free search and return first result', async () => {
      mockApiResponse = {
        results: [
          {
            name: 'Tokyo',
            coordinates: [139.6917, 35.6895],
            description: 'Capital of Japan',
          },
        ],
      };

      const result = await searchCityByName('Tokyo');

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.name).toBe('Tokyo');
        expect(result.coordinates[0]).toBe(139.6917);
        expect(result.coordinates[1]).toBe(35.6895);
      }
    });

    it('should handle empty results for search city by name', async () => {
      mockApiResponse = { results: [] };

      const result = await searchCityByName('NonexistentCity999');

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain("No results found for 'NonexistentCity999' location");
      expect((result as any).status_code).toBe(404);
    });

    it('should handle response without results field in search city by name', async () => {
      mockApiResponse = {}; // Missing results field

      const result = await searchCityByName('TestCity');

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain("No results found for 'TestCity' location");
      expect((result as any).status_code).toBe(404);
    });

    it('should return error when API itself errors in searchCityByName', async () => {
      mockApiResponse = { error: 'Search API unavailable', status_code: 503 };

      const result = await searchCityByName('Tokyo');

      expect(result).toHaveProperty('error');
      expect((result as any).error).toBe('Search API unavailable');
      expect((result as any).status_code).toBe(503);
    });
  });

  describe('getFirstSearchResult – cached coordinates', () => {
    it('should use cached coordinates instead of re-fetching', async () => {
      mockApiResponse = {
        results: [
          {
            name: 'Restaurant Bistro',
            coordinates: [2.35, 48.86],
            description: 'Restaurant',
          },
        ],
      };

      const cache: Record<string, [number, number]> = {
        Paris: [2.3522, 48.8566],
      };

      const searchParams: SearchParameters = {
        text: 'bistro',
        reference_location: { location_text: 'Paris' },
        target: 'addresses',
        locale: 'en',
        limit: 5,
      };

      const result = await getFirstSearchResult(searchParams, cache);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        // Coordinates should have been resolved from cache without an extra API call
        expect(result.name).toBe('Restaurant Bistro');
      }
    });
  });

  describe('getFirstSearchResult – POI target clears location_text', () => {
    it('should clear location_text for POI searches and succeed', async () => {
      mockApiResponse = {
        results: [
          {
            name: 'Gas Station',
            coordinates: [2.36, 48.87],
            description: 'Petrol',
          },
        ],
      };

      const searchParams: SearchParameters = {
        text: 'gas station',
        reference_location: {
          coordinates: { longitude: 2.3522, latitude: 48.8566 },
          location_text: 'Paris',
        },
        target: 'pois',
        poi_categories: ['gas_stations'],
        locale: 'en',
        limit: 5,
      };

      const result = await getFirstSearchResult(searchParams, {});

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.name).toBe('Gas Station');
      }
    });
  });

  describe('getCoordinateLocation – location text success path', () => {
    it('should resolve coordinates from location text when search succeeds', async () => {
      mockApiResponse = {
        results: [
          {
            name: 'Paris',
            coordinates: [2.3522, 48.8566],
            description: 'Cities/District/Community',
          },
        ],
      };

      const waypointParams = {
        location: {
          text: 'Paris',
          target: 'cities' as const,
          reference_location: { location_text: 'France' },
          locale: 'en',
          limit: 5,
        },
      };

      const result = await getCoordinateLocation(waypointParams);

      expect(result).not.toHaveProperty('error');
      expect(result).toBeInstanceOf(Array);
      expect((result as [number, number])[0]).toBe(2.3522);
      expect((result as [number, number])[1]).toBe(48.8566);
    });
  });

  describe('getLocation', () => {
    it('should resolve WaypointResponse via reverse geocode when coordinates provided', async () => {
      // The address of the point is asked from the reverse geocode API (fetchApiResponse)
      mockApiResponse = {
        results: [
          {
            name: 'Rue de Rivoli',
            coordinates: [2.3522, 48.8566],
            address: { 'street name': 'Rue de Rivoli', city: 'Paris', country: 'France' },
          },
        ],
      };

      const waypointParams = {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      };

      const result = await getLocation(waypointParams);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.coordinates).toBeDefined();
      }
    });

    it.each([{ results: [] }, {}])(
      'should return 404 when no address is found for the coordinates (%o)',
      async (answer) => {
        mockApiResponse = answer;

        const result = await getLocation({ coordinates: { longitude: 0, latitude: 0 } });

        expect(result).toEqual({
          error: 'Unable to resolve address for coordinates: No address found for the specified location.',
          status_code: 404,
        });
      }
    );

    it('should return error when reverse geocode fails for coordinates', async () => {
      mockApiResponse = { error: 'Reverse geocode failed', status_code: 500 };

      const waypointParams = {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
      };

      const result = await getLocation(waypointParams);

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Unable to resolve address for coordinates');
    });

    it('should resolve WaypointResponse via search when location text provided', async () => {
      mockApiResponse = {
        results: [
          {
            name: 'Eiffel Tower',
            coordinates: [2.2945, 48.8584],
            description: 'Monument',
          },
        ],
      };

      const waypointParams = {
        location: {
          text: 'Eiffel Tower',
          target: 'addresses' as const,
          reference_location: { location_text: 'Paris' },
          locale: 'en',
          limit: 5,
        },
      };

      const result = await getLocation(waypointParams);

      expect(result).not.toHaveProperty('error');
      if (!('error' in result)) {
        expect(result.name).toBe('Eiffel Tower');
        expect(result.coordinates).toEqual([2.2945, 48.8584]);
      }
    });

    it('should return error when search fails for location text', async () => {
      mockApiResponse = { results: [] };

      const waypointParams = {
        location: {
          text: 'Nonexistent Place XYZ',
          target: 'addresses' as const,
          reference_location: { location_text: 'Nowhere' },
          locale: 'en',
          limit: 5,
        },
      };

      const result = await getLocation(waypointParams);

      expect(result).toHaveProperty('error');
      expect((result as any).error).toContain('Unable to resolve location');
    });

    it('should return 400 error when neither coordinates nor location text provided', async () => {
      const waypointParams = {};

      const result = await getLocation(waypointParams as any);

      expect(result).toHaveProperty('error');
      expect((result as any).status_code).toBe(400);
      expect((result as any).error).toContain('Location must specify either coordinates');
    });
  });

  describe('getSearchContent – null results fallback', () => {
    it('should return 404 error when API response has null results in getSearchContent', async () => {
      mockApiResponse = { results: null };

      const searchParams: SearchParameters = {
        text: 'GhostTown',
        reference_location: { location_text: 'Nowhere' },
        target: 'cities',
        locale: 'en',
        limit: 5,
      };

      const result = await getSearchContent(searchParams);

      expect(result).toHaveProperty('error');
      expect((result as ErrorResponse).error).toContain("No results found for 'GhostTown' location.");
      expect((result as ErrorResponse).status_code).toBe(404);
    });

    it('should return 404 error when API response has undefined results in getSearchContent', async () => {
      mockApiResponse = {};

      const searchParams: SearchParameters = {
        text: 'GhostTown',
        reference_location: { location_text: 'Nowhere' },
        target: 'cities',
        locale: 'en',
        limit: 5,
      };

      const result = await getSearchContent(searchParams);

      expect(result).toHaveProperty('error');
      expect((result as ErrorResponse).error).toContain("No results found for 'GhostTown' location.");
      expect((result as ErrorResponse).status_code).toBe(404);
    });
  });

  describe('getFirstSearchResult – API error return', () => {
    it('should return error when the search API itself errors inside getFirstSearchResult', async () => {
      mockApiResponse = { error: 'Search API unavailable', status_code: 500 };

      const searchParams: SearchParameters = {
        text: 'Rome',
        reference_location: { location_text: 'Italy' },
        target: 'cities',
        locale: 'en',
        limit: 5,
      };

      const result = await getFirstSearchResult(searchParams, {});

      expect(result).toHaveProperty('error');
      expect((result as any).status_code).toBe(500);
    });
  });

  describe('places without a name', () => {
    it('keeps a name the API gave', () => {
      const place = { name: 'Rijksmuseum', coordinates: [4.885, 52.36] as Coordinates };
      expect(withPlaceName(place)).toBe(place);
    });

    it('names a nameless place after its street, its town or its coordinates', () => {
      const at = [-122.486778, 37.769397] as Coordinates;
      const name = (address?: Record<string, string>, given: unknown = undefined): string =>
        withPlaceName({ name: given as string, coordinates: at, address }).name;

      expect(name({ 'street name': 'Museumstraat', 'street number': '1', city: 'Amsterdam' })).toBe(
        'Museumstraat 1, Amsterdam'
      );
      // A point in Golden Gate Park: the API returns an address without a street or a name.
      expect(name({ city: 'San Francisco', country: 'United States' })).toBe('San Francisco');
      expect(name({ settlement: 'Mitte', city: 'Berlin' })).toBe('Mitte');
      expect(name({ county: 'Marin' })).toBe('Marin');
      expect(name({ state: 'California' })).toBe('California');
      expect(name({ country: 'Iceland' })).toBe('Iceland');
      expect(name(undefined, '   ')).toBe('37.76940, -122.48678');
    });

    it('names the nameless start of a route that is given by coordinates', async () => {
      mockApiResponse = { results: [{ coordinates: [-122.486778, 37.769397], address: { city: 'San Francisco' } }] };

      const result = await getLocation({ coordinates: { longitude: -122.4862, latitude: 37.7694 } });

      expect(result).toMatchObject({ name: 'San Francisco' });
    });
  });

  describe('results and the reference point', () => {
    const poiSearch = (): SearchParameters => ({
      text: 'Central Park',
      target: 'pois',
      poi_categories: ['sightseeing'],
      reference_location: { coordinates: { longitude: -73.98, latitude: 40.75 } },
      locale: 'en',
      limit: 5,
    });

    it('puts the results near the reference point before same-named places elsewhere', async () => {
      mockApiResponse = {
        results: [
          { name: 'Central Park', coordinates: [-78.83, 42.94], distance: 470410 },
          { name: 'Central Park Carousel', coordinates: [-73.97, 40.77], distance: 1589 },
          { name: 'No distance', coordinates: [-73.97, 40.77] },
          { name: 'Central Park', coordinates: [-75.51, 39.66], distance: 173702 },
        ],
      };

      const all = (await getSearchContent(poiSearch())) as { name: string; distance?: number }[];
      expect(all.map((place) => place.distance)).toEqual([1589, undefined, 470410, 173702]);

      const first = await getFirstSearchResult(poiSearch(), {});
      expect(first).toMatchObject({ name: 'Central Park Carousel' });
    });

    it('drops the distance when there is no reference point to measure it from', async () => {
      mockApiResponse = { results: [{ name: 'Brandenburg Gate', coordinates: [13.37, 52.51], distance: 12685069 }] };

      const result = await getSearchContent({
        text: 'Brandenburg Gate',
        target: 'cities',
        reference_location: { location_text: 'Berlin' },
        locale: 'en',
        limit: 1,
      });

      expect(result).toEqual([{ name: 'Brandenburg Gate', coordinates: [13.37, 52.51] }]);
    });
  });

  describe('reference location text', () => {
    /** Answers each Search API call by its target: the city search, the place search, the main search. */
    const answer = (city: unknown, place: unknown): any[] => {
      const calls: any[] = [];
      vi.mocked(requests.fetchApiResponse).mockImplementation(async (_url: string, payload: any): Promise<any> => {
        calls.push(payload);
        if (payload.target.length === 2) return place;
        if (payload.target[0] === 'cities') return city;
        return { results: [{ name: 'Result', coordinates: [1, 2], distance: 10 }] };
      });
      return calls;
    };
    const search = (location_text: string): SearchParameters => ({
      text: 'pharmacy',
      target: 'pois',
      poi_categories: ['pharmacy'],
      reference_location: { location_text },
      locale: 'en',
      limit: 5,
    });
    const anchor = (calls: any[]): unknown => calls[calls.length - 1].at;

    it('uses the city when the text names one, accents and abbreviations aside', async () => {
      const calls = answer(
        {
          results: [
            { name: 'Brasov', native_name: 'Brașov', coordinates: [25.61, 45.65], address: { country: 'Romania' } },
          ],
        },
        { error: 'not asked', status_code: 599 }
      );

      await getSearchContent(search('Brașov, RO'));

      expect(calls).toHaveLength(2);
      expect(anchor(calls)).toEqual([25.61, 45.65]);
    });

    it('searches a landmark as a place when the city found does not match it', async () => {
      const calls = answer(
        // "Millennium Park, Chicago" as a city: a place in Namibia.
        { results: [{ name: 'Millennium Park', coordinates: [19.78, -17.92], address: { city: 'Rundu' } }] },
        {
          results: [
            // The first result that matches the text is taken, not simply the first one.
            { name: 'Millennium Park', coordinates: [-87.8, 41.9], address: { city: 'Melrose Park' } },
            { name: 'Millennium Park', coordinates: [-87.62, 41.88], address: { city: 'Chicago', country: 'USA' } },
          ],
        }
      );

      await getSearchContent(search('Millennium Park, Chicago'));

      expect(calls[1]).toMatchObject({ text: 'Millennium Park, Chicago', target: ['pois', 'addresses'], limit: 5 });
      expect(anchor(calls)).toEqual([-87.62, 41.88]);
    });

    it('finds a landmark that no city search answers', async () => {
      const calls = answer(
        { error: 'No results', status_code: 404 },
        { results: [{ name: 'Times Square', coordinates: [-73.98, 40.75], address: { city: 'New York' } }] }
      );

      const first = await getFirstSearchResult(search('Times Square, New York'), {});

      expect(first).toMatchObject({ name: 'Result' });
      expect(anchor(calls)).toEqual([-73.98, 40.75]);
    });

    it('keeps the city when the place found does not match the text either', async () => {
      const calls = answer(
        { results: [{ name: 'Brandenburg', coordinates: [13.05, 52.4] }] },
        { results: [{ name: 'Gateway Hotel', coordinates: [0, 0] }] }
      );

      await getSearchContent(search('Brandenburg Gate'));

      expect(anchor(calls)).toEqual([13.05, 52.4]);

      // The same when the place search answers without a result list.
      const empty = answer({ results: [{ name: 'Brandenburg', coordinates: [13.05, 52.4] }] }, {});
      await getSearchContent(search('Brandenburg Gate'));
      expect(anchor(empty)).toEqual([13.05, 52.4]);
    });

    it('searches without a reference point when nothing was found for the text', async () => {
      const calls = answer({ results: [] }, { results: [{ name: 'Elsewhere' }] });

      const result = await getSearchContent({
        ...search('Nowhere At All'),
        target: 'addresses',
        poi_categories: undefined,
      });

      expect(anchor(calls)).toBeUndefined();
      expect(result).toEqual([{ name: 'Result', coordinates: [1, 2] }]);
    });
  });

  describe('a first result far from the reference point', () => {
    /** The main search answers with `main`; the retry (two targets) with `retry`. */
    const answer = (main: unknown, retry: unknown): any[] => {
      const calls: any[] = [];
      vi.mocked(requests.fetchApiResponse).mockImplementation(async (_url: string, payload: any): Promise<any> => {
        calls.push(payload);
        return payload.target.length === 2 ? retry : main;
      });
      return calls;
    };
    const square: WaypointLocationParameters = {
      location: {
        text: 'Piața Sfatului',
        target: 'pois',
        poi_categories: ['sightseeing'],
        reference_location: { coordinates: { longitude: 25.61, latitude: 45.65 } },
        locale: 'ro',
        limit: 5,
      },
    };
    const sibiu = { name: 'Turnul Sfatului', coordinates: [24.15, 45.8], distance: 114672 };

    it('searches the text again around the reference point and prefers a match near it', async () => {
      const calls = answer(
        { results: [sibiu] },
        {
          results: [
            // With a look-alike ranked first, the result named exactly as asked is taken.
            { name: 'Salon Terranova', coordinates: [25.626, 45.643], distance: 1588 },
            { coordinates: [25.5888, 45.6428], address: { 'street name': 'Piața Sfatului' }, distance: 2096 },
          ],
        }
      );

      expect(await getCoordinateLocation(square)).toEqual([25.5888, 45.6428]);
      expect(calls[1]).toEqual({
        text: 'Piața Sfatului',
        target: ['pois', 'addresses'],
        at: [25.61, 45.65],
        locale: 'ro',
        exact: false,
        limit: 5,
        fuzzy: true,
      });
      expect(await getLocation(square)).toMatchObject({ name: 'Piața Sfatului', distance: 2096 });
      expect(await getFirstSearchResult(square.location!, {})).toMatchObject({ distance: 2096 });
    });

    it('keeps the far result when nothing nearer is found', async () => {
      for (const retry of [
        { error: 'No results', status_code: 404 },
        { results: [] },
        {},
        { results: [{ name: 'Elsewhere', coordinates: [0, 0], distance: 900000 }] },
        { results: [{ name: 'No distance', coordinates: [0, 0] }] },
      ]) {
        answer({ results: [sibiu] }, retry);
        expect(await getCoordinateLocation(square)).toEqual([24.15, 45.8]);
      }
    });

    it('prefers the near result that carries exactly the name asked for', async () => {
      const cathedral: WaypointLocationParameters = {
        location: { ...square.location!, text: "St Paul's Cathedral", poi_categories: ['religious_places'] },
      };
      const calls = answer(
        {
          results: [
            { name: "Saint Paul's Cathedral", coordinates: [-0.1367, 51.519], distance: 1426 },
            { name: "St. Paul's CATHEDRAL", coordinates: [-0.0985, 51.5138], distance: 2151 },
            { name: "St Paul's Cathedral", coordinates: [151.2, -33.9], distance: 16990000 },
          ],
        },
        {}
      );

      expect(await getCoordinateLocation(cathedral)).toEqual([-0.0985, 51.5138]);
      expect(calls).toHaveLength(1);
    });

    it('does not search again for a near result or one without a distance', async () => {
      const near = answer({ results: [{ name: 'Near', coordinates: [25.6, 45.6], distance: 50000 }] }, {});
      await getCoordinateLocation(square);
      expect(near).toHaveLength(1);

      const unmeasured = answer({ results: [{ name: 'Unmeasured', coordinates: [25.6, 45.6] }] }, {});
      await getCoordinateLocation(square);
      expect(unmeasured).toHaveLength(1);
    });
  });

  describe('farFromReferenceNote', () => {
    it('warns about a place resolved far from its reference location', () => {
      const note = farFromReferenceNote('departure', {
        name: 'Central Park',
        coordinates: [-78.83, 42.94],
        address: { city: 'Buffalo', state: 'New York', country: 'United States' },
        distance: 470410,
      });

      expect(note).toBe(
        'the departure was resolved to "Central Park" (Buffalo, New York, United States), 470 km from the ' +
          'reference location given for it: check that it is the place meant, or pass its coordinates'
      );
      expect(
        farFromReferenceNote('origin', {
          name: 'X',
          coordinates: [0, 0],
          address: { settlement: 'Y' },
          distance: 31000,
        })
      ).toContain('"X" (Y), 31 km');
      expect(farFromReferenceNote('origin', { name: 'X', coordinates: [0, 0], distance: 31000 })).toContain(
        '"X", 31 km'
      );
    });

    it('says nothing about a near place, a place without a distance or a bare coordinate pair', () => {
      expect(farFromReferenceNote('origin', { name: 'X', coordinates: [0, 0], distance: 30000 })).toBeUndefined();
      expect(farFromReferenceNote('origin', { name: 'X', coordinates: [0, 0] })).toBeUndefined();
      expect(farFromReferenceNote('origin', [0, 0])).toBeUndefined();
    });
  });
});
