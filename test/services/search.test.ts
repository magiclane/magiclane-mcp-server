/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { getSearchContent, getFirstSearchResult } from '../../src/services/search.js';
import type { SearchParameters } from '../../src/schemas/search-parameters.js';
import * as requests from '../../src/utils/requests.js';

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
  });

  afterAll(() => {
    vi.restoreAllMocks();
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
      type: 'free_text',
      text: 'Paris',
      reference_location: { location_text: 'France' },
      is_country_reference: true,
      locale: 'en',
      max_results: 5,
      estimate_hno: true,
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
    expect(firstResult.coordinates).toHaveProperty('longitude');
    expect(firstResult.coordinates).toHaveProperty('latitude');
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
      type: 'free_text',
      text: 'restaurant',
      reference_location: {
        location_text: 'Paris, France',
      },
      is_country_reference: false,
      poi_categories: ['food&drink'],
      locale: 'en',
      max_results: 5,
      estimate_hno: true,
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
      type: 'free_text',
      text: 'Paris',
      reference_location: {
        location_text: 'France',
      },
      is_country_reference: true,
      locale: 'en',
      max_results: 5,
      estimate_hno: true,
    };

    const result = await getFirstSearchResult(searchParams, {});

    expect(result).not.toHaveProperty('error');
    if ('error' in result) {
      throw new Error(`Search failed: ${result.error}`);
    }
    expect(result.name).toBe('Paris, France');
    expect(result.coordinates).toBeDefined();
    expect(result.coordinates).toHaveProperty('longitude');
    expect(result.coordinates).toHaveProperty('latitude');
  });

  it('should handle empty search results', async () => {
    mockApiResponse = { results: [] };

    const searchParams: SearchParameters = {
      type: 'free_text',
      text: 'NonexistentLocation12345',
      reference_location: {
        location_text: 'Nowhere',
      },
      is_country_reference: false,
      locale: 'en',
      max_results: 5,
      estimate_hno: true,
    };

    const result = await getSearchContent(searchParams);

    expect(result).toHaveProperty('error');
    if ('error' in result) {
      expect(result.error).toContain('No results found');
    }
  });

  it('should handle API errors', async () => {
    mockApiResponse = {
      error: 'Search service temporarily unavailable',
    };

    const searchParams: SearchParameters = {
      type: 'free_text',
      text: 'Paris',
      reference_location: { location_text: 'France' },
      is_country_reference: true,
      locale: 'en',
      max_results: 5,
      estimate_hno: true,
    };

    const result = await getSearchContent(searchParams);

    expect(result).toHaveProperty('error');
    if ('error' in result) {
      expect(result.error).toBe('Search service temporarily unavailable');
    }
  });

  it('should search with reference coordinates', async () => {
    const mockCoordinateResponse = {
      results: [
        {
          id: 'coord_001',
          name: 'Specific Location',
          coordinates: [2.3522, 48.8566],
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
      type: 'free_text',
      text: 'landmark',
      reference_location: {
        coordinates: { longitude: 2.3522, latitude: 48.8566 },
        location_text: 'Paris, France',
      },
      is_country_reference: false,
      locale: 'en',
      max_results: 5,
      estimate_hno: true,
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
});
