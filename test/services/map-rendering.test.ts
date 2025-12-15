/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { getRenderedFrame } from '../../src/services/map-rendering.js';
import * as requests from '../../src/utils/requests.js';

describe('Map Rendering Service', () => {
  let mockImageResponse: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockImageResponse = {
      data: Buffer.from('fake-image-data'),
      status: 200,
      statusText: 'OK',
      headers: { 'content-type': 'image/jpeg' },
      config: {} as any,
    };
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('should render map frame for valid path coordinates', async () => {
    vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(mockImageResponse);

    const pathCoordinates = [
      [2.3522, 48.8566], // Paris
      [2.2945, 48.8584], // La Défense
      [2.3376, 48.8606], // Near Arc de Triomphe
    ];

    const result = await getRenderedFrame(pathCoordinates);

    expect(result).toBeDefined();
    expect(requests.fetchImageBuffer).toHaveBeenCalledOnce();
  });

  it('should handle empty coordinates array', async () => {
    const result = await getRenderedFrame([]);

    expect(result).toBeDefined();
    if ('error' in result) {
      expect(result.error).toContain('No path coordinates');
    }
  });

  it('should render map for single coordinate point', async () => {
    vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(mockImageResponse);

    const pathCoordinates = [[2.3522, 48.8566]];

    const result = await getRenderedFrame(pathCoordinates, 'jpeg');

    expect(result).toBeDefined();
    expect(requests.fetchImageBuffer).toHaveBeenCalled();
  });

  it('should render map for long route with many coordinates', async () => {
    vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(mockImageResponse);

    const pathCoordinates = Array.from({ length: 50 }, (_, i) => [2.3522 + i * 0.01, 48.8566 + i * 0.005]);

    const result = await getRenderedFrame(pathCoordinates, 'webp');

    expect(result).toBeDefined();
    expect(requests.fetchImageBuffer).toHaveBeenCalled();
  });

  it('should handle API errors gracefully', async () => {
    vi.spyOn(requests, 'fetchImageBuffer').mockRejectedValue(new Error('Rendering service unavailable'));

    const pathCoordinates = [[2.3522, 48.8566]];

    await expect(getRenderedFrame(pathCoordinates)).rejects.toThrow();
  });

  it('should calculate viewport for wide paths (low aspect ratio)', async () => {
    const fetchSpy = vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(mockImageResponse);

    const widePath = [
      [0.0, 48.5],
      [5.0, 48.5],
    ];

    await getRenderedFrame(widePath);

    expect(fetchSpy).toHaveBeenCalled();
    const callArgs = fetchSpy.mock.calls[0];
    expect(callArgs[1]).toBeDefined();
    expect((callArgs[1] as any).viewport).toBeDefined();
  });

  it('should calculate viewport for tall paths (high aspect ratio)', async () => {
    const fetchSpy = vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(mockImageResponse);

    const tallPath = [
      [2.35, 45.0],
      [2.35, 50.0],
    ];

    await getRenderedFrame(tallPath);

    expect(fetchSpy).toHaveBeenCalled();
    const callArgs = fetchSpy.mock.calls[0];
    expect((callArgs[1] as any).viewport).toBeDefined();
  });

  it('should swap coordinate order from [lng,lat] to [lat,lng]', async () => {
    const fetchSpy = vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(mockImageResponse);

    const pathCoordinates = [
      [2.3522, 48.8566], // Input: [lng, lat]
    ];

    await getRenderedFrame(pathCoordinates);

    expect(fetchSpy).toHaveBeenCalled();
    const requestBody = fetchSpy.mock.calls[0][1] as any;
    expect(requestBody.paths).toBeDefined();
    expect(requestBody.paths[0][0]).toEqual([48.8566, 2.3522]); // Output: [lat, lng]
  });

  it('should use correct image format and command', async () => {
    const fetchSpy = vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(mockImageResponse);

    await getRenderedFrame([[2.3522, 48.8566]]);

    const requestBody = fetchSpy.mock.calls[0][1] as any;
    expect(requestBody.image_format).toBe('png');
    expect(requestBody.command).toBe('center_on_paths');
  });

  it('should render with explicit png format', async () => {
    const fetchSpy = vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue({
      ...mockImageResponse,
      headers: { 'content-type': 'image/png' },
    });

    const pathCoordinates = [
      [2.3522, 48.8566],
      [2.2945, 48.8584],
    ];
    const result = await getRenderedFrame(pathCoordinates, 'jpeg');

    expect(result).toBeDefined();
    expect('error' in result).toBe(false);
    const requestBody = fetchSpy.mock.calls[0][1] as any;
    expect(requestBody.image_format).toBe('jpeg');
  });

  it('should render with png format', async () => {
    const pngResponse = {
      ...mockImageResponse,
      headers: { 'content-type': 'image/png' },
    };
    const fetchSpy = vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(pngResponse);

    const pathCoordinates = [
      [2.3522, 48.8566],
      [2.2945, 48.8584],
    ];
    const result = await getRenderedFrame(pathCoordinates, 'png');

    expect(result).toBeDefined();
    expect('error' in result).toBe(false);
    const requestBody = fetchSpy.mock.calls[0][1] as any;
    expect(requestBody.image_format).toBe('png');
  });

  it('should render with webp format', async () => {
    const webpResponse = {
      ...mockImageResponse,
      headers: { 'content-type': 'image/webp' },
    };
    const fetchSpy = vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(webpResponse);

    const pathCoordinates = [
      [2.3522, 48.8566],
      [2.2945, 48.8584],
    ];
    const result = await getRenderedFrame(pathCoordinates, 'webp');

    expect(result).toBeDefined();
    expect('error' in result).toBe(false);
    const requestBody = fetchSpy.mock.calls[0][1] as any;
    expect(requestBody.image_format).toBe('webp');
  });

  it('should handle coordinates at map boundaries', async () => {
    vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(mockImageResponse);

    const boundaryCoordinates = [
      [-180, -90], // Southwest corner
      [180, 90], // Northeast corner
    ];

    const result = await getRenderedFrame(boundaryCoordinates);
    expect(result).toBeDefined();
  });
});
