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
            country_code: 'FRA',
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
            street_name: 'Rue de la Paix',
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
            street_name: 'Avenue des Champs-Élysées',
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
      expect(location.address.street_name).toBeDefined();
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
      // getReverseGeocodeContent will call fetchApiResponse
      mockApiResponse = {
        results: [
          {
            name: 'Rue de Rivoli',
            coordinates: [2.3522, 48.8566],
            address: { street_name: 'Rue de Rivoli', city: 'Paris', country: 'France' },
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
});
