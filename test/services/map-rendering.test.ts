/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { getRenderedMap } from '../../src/services/static-map-render.js';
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

    const params = {
      width: 800,
      height: 600,
      corners: [2.2945, 48.8566, 2.3522, 48.8606] as [number, number, number, number],
    };

    const result = await getRenderedMap(params, 'image/jpeg');

    expect(result).toBeDefined();
    expect(requests.fetchImageBuffer).toHaveBeenCalledOnce();
  });

  it('should handle empty coordinates array', async () => {
    const params = {
      width: 800,
      height: 600,
    };
    const result = await getRenderedMap(params, 'image/png');

    expect(result).toBeDefined();
    expect((result as any).error).toContain('No valid rendering parameters');
  });

  it('should render map for single coordinate point', async () => {
    vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(mockImageResponse);

    const params = {
      width: 800,
      height: 600,
      corners: [2.3522, 48.8566, 2.3522, 48.8566] as [number, number, number, number],
    };

    const result = await getRenderedMap(params, 'image/jpeg');

    expect(result).toBeDefined();
    expect(requests.fetchImageBuffer).toHaveBeenCalled();
  });

  it('should render map for long route with many coordinates', async () => {
    vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(mockImageResponse);

    const params = {
      width: 800,
      height: 600,
      corners: [2.3522, 48.8566, 2.8422, 49.1066] as [number, number, number, number],
    };

    const result = await getRenderedMap(params, 'image/webp');

    expect(result).toBeDefined();
    expect(requests.fetchImageBuffer).toHaveBeenCalled();
  });

  it('should handle API errors gracefully', async () => {
    vi.spyOn(requests, 'fetchImageBuffer').mockRejectedValue(new Error('Rendering service unavailable'));

    const params = {
      width: 800,
      height: 600,
      corners: [2.3522, 48.8566, 2.3522, 48.8566] as [number, number, number, number],
    };

    await expect(getRenderedMap(params, 'image/png')).rejects.toThrow();
  });

  it('should calculate viewport for wide paths (low aspect ratio)', async () => {
    const fetchSpy = vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(mockImageResponse);

    const params = {
      width: 800,
      height: 600,
      corners: [0.0, 48.5, 5.0, 48.5] as [number, number, number, number],
    };

    await getRenderedMap(params, 'image/png');

    expect(fetchSpy).toHaveBeenCalled();
    const callArgs = fetchSpy.mock.calls[0];
    expect(callArgs[1]).toBeDefined();
    expect((callArgs[1] as any).viewport).toBeDefined();
  });

  it('should calculate viewport for tall paths (high aspect ratio)', async () => {
    const fetchSpy = vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(mockImageResponse);

    const params = {
      width: 800,
      height: 600,
      corners: [2.35, 45.0, 2.35, 50.0] as [number, number, number, number],
    };

    await getRenderedMap(params, 'image/png');

    expect(fetchSpy).toHaveBeenCalled();
    const callArgs = fetchSpy.mock.calls[0];
    expect((callArgs[1] as any).viewport).toBeDefined();
  });

  it('should swap coordinate order from [lng,lat] to [lat,lng]', async () => {
    const fetchSpy = vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(mockImageResponse);

    const params = {
      width: 800,
      height: 600,
      corners: [2.3522, 48.8566, 2.3522, 48.8566] as [number, number, number, number],
    };

    await getRenderedMap(params, 'image/jpeg');

    expect(fetchSpy).toHaveBeenCalled();
    const requestBody = fetchSpy.mock.calls[0][1] as any;
    expect(requestBody.area).toBeDefined();
    expect(requestBody.area).toEqual([48.8566, 2.3522, 48.8566, 2.3522]); // Output: [lat, lng, lat, lng]
  });

  it('should use correct image format and command', async () => {
    const fetchSpy = vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(mockImageResponse);

    const params = {
      width: 800,
      height: 600,
      corners: [2.3522, 48.8566, 2.3522, 48.8566] as [number, number, number, number],
    };
    await getRenderedMap(params, 'image/webp');

    const requestBody = fetchSpy.mock.calls[0][1] as any;
    expect(requestBody.image_format).toBe('webp');
    expect(requestBody.command).toBe('center_on_area');
  });

  it('should render with explicit png format', async () => {
    const fetchSpy = vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue({
      ...mockImageResponse,
      headers: { 'content-type': 'image/png' },
    });

    const params = {
      width: 800,
      height: 600,
      corners: [2.2945, 48.8566, 2.3522, 48.8584] as [number, number, number, number],
    };
    const result = await getRenderedMap(params, 'image/png');

    expect(result).toBeDefined();
    expect('error' in result).toBe(false);
    const requestBody = fetchSpy.mock.calls[0][1] as any;
    expect(requestBody.image_format).toBe('png');
  });

  it('should render with png format', async () => {
    const pngResponse = {
      ...mockImageResponse,
      headers: { 'content-type': 'image/png' },
    };
    const fetchSpy = vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(pngResponse);

    const params = {
      width: 800,
      height: 600,
      corners: [2.2945, 48.8566, 2.3522, 48.8584] as [number, number, number, number],
    };
    const result = await getRenderedMap(params, 'image/jpeg');

    expect(result).toBeDefined();
    expect('error' in result).toBe(false);
    const requestBody = fetchSpy.mock.calls[0][1] as any;
    expect(requestBody.image_format).toBe('jpeg');
  });

  it('should render with webp format', async () => {
    const webpResponse = {
      ...mockImageResponse,
      headers: { 'content-type': 'image/webp' },
    };
    const fetchSpy = vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(webpResponse);

    const params = {
      width: 800,
      height: 600,
      corners: [2.2945, 48.8566, 2.3522, 48.8584] as [number, number, number, number],
    };
    const result = await getRenderedMap(params, 'image/webp');

    expect(result).toBeDefined();
    expect('error' in result).toBe(false);
    const requestBody = fetchSpy.mock.calls[0][1] as any;
    expect(requestBody.image_format).toBe('webp');
  });

  it('should handle coordinates at map boundaries', async () => {
    vi.spyOn(requests, 'fetchImageBuffer').mockResolvedValue(mockImageResponse);

    const params = {
      width: 800,
      height: 600,
      corners: [-180, -90, 180, 90] as [number, number, number, number],
    };

    const result = await getRenderedMap(params, 'image/png');
    expect(result).toBeDefined();
  });
});
