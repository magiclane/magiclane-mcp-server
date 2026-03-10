/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import {
  getSearchContent,
  getFirstSearchResult,
  getCoordinateLocation,
  searchCityByName,
} from '../../src/services/search.js';
import type { SearchParameters } from '../../src/schemas/search-parameters.js';
import * as requests from '../../src/utils/requests.js';
import type { Coordinates, WaypointLocationParameters } from '../../src/schemas/waypoints-parameters.js';
import type { ErrorResponse } from '../../src/types/index.js';

// Mock the requests module
const originalFetchApiResponse = requests.fetchApiResponse;
let mockApiResponse: any = null;

vi.spyOn(requests, 'fetchApiResponse').mockImplementation(async (url: string, payload: any): Promise<any> => {
  if (mockApiResponse) {
    return mockApiResponse;
  }
  return originalFetchApiResponse(url, payload);
});

describe('Search Service', () => {
  beforeEach(() => {
    mockApiResponse = null;
    // Restore the original mock implementation
    vi.mocked(requests.fetchApiResponse).mockImplementation(async (url: string, payload: any): Promise<any> => {
      if (mockApiResponse) {
        return mockApiResponse;
      }
      return originalFetchApiResponse(url, payload);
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
    vi.mocked(requests.fetchApiResponse).mockImplementation(async (url: string, payload: any): Promise<any> => {
      callCount++;
      if (callCount === 1) {
        // First call for reference location returns no coordinates
        return { results: [] };
      }
      return mockApiResponse || originalFetchApiResponse(url, payload);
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
    vi.mocked(requests.fetchApiResponse).mockImplementation(async (url: string, payload: any): Promise<any> => {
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
  });
});
