/**
 * SPDX-FileCopyrightText: 1995-2025 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { fetchImageBuffer } from '../utils/requests.js';
import type { ErrorResponse } from '../types/index.js';
import type { AxiosResponse } from 'axios';

/**
 * Base URL for the MagicLane map rendering service
 * @constant {string}
 */
const ML_MAP_RENDER_URL = 'https://render01.experimental.m71os.services.magiclaneapis.com/api/v1/scene/render';

/** Supported image formats for map rendering */
type ImageFormat = 'jpeg' | 'png' | 'webp';

/** Map rendering request payload structure */
interface RenderPayload {
  viewport: { width: number; height: number };
  command: string;
  image_format: ImageFormat;
  paths: number[][][];
}

/**
 * Converts map rendering parameters to the API request payload format
 *
 * @param {number} width - Width of the rendered image frame in pixels
 * @param {number} height - Height of the rendered image frame in pixels
 * @param {number[][]} coordinatesPath - Array of coordinate pairs [longitude, latitude] defining the path to render
 * @param {ImageFormat} format - Image format: 'jpeg' (smaller, no transparency), 'png' (larger, supports transparency), or 'webp' (modern, efficient compression)
 * @returns {RenderPayload} API-compatible request payload for map rendering service
 */
function convertParamsToJson(
  width: number,
  height: number,
  coordinatesPath: number[][],
  format: ImageFormat = 'jpeg'
): RenderPayload {
  return {
    viewport: { width, height },
    command: 'center_on_paths',
    image_format: format,
    paths: [coordinatesPath],
  };
}

/**
 * Generates a visual map image for the provided path coordinates
 *
 * This function creates a rendered image of the geographical path with automatically calculated
 * viewport dimensions based on the path's aspect ratio. The image size scales proportionally
 * between minimum (800x600) and maximum (1080x720) pixels based on the path's geographical bounds.
 *
 * The function:
 * - Calculates optimal viewport dimensions from coordinate bounds
 * - Applies aspect ratio constraints (0.5 - 2.0) for proper visualization
 * - Swaps coordinate order from [lng, lat] to [lat, lng] for the rendering API
 * - Returns image buffer or error response
 *
 * @param {number[][]} pathCoordinates - Array of coordinate pairs [longitude, latitude] defining the path
 * @param {ImageFormat} format - Image format: 'jpeg' (default, smaller), 'png' (supports transparency), or 'webp' (modern, efficient)
 * @returns {Promise<AxiosResponse | ErrorResponse>} Promise resolving to image buffer data or ErrorResponse on failure
 */
export async function getRenderedFrame(
  pathCoordinates: number[][],
  format: ImageFormat = 'png'
): Promise<AxiosResponse | ErrorResponse> {
  // Validate input coordinates
  if (pathCoordinates.length === 0) {
    return { error: 'No path coordinates provided for rendering.' };
  }

  const minDimensions = 800 * 600;
  const maxDimensions = 1080 * 720;
  const minAspectRatio = 0.5;
  const maxAspectRatio = 2.0;

  const path = pathCoordinates.map((point) => [point[1], point[0]]);
  const lats = path.map((point: number[]) => point[0]);
  const lons = path.map((point: number[]) => point[1]);

  // Calculate optimal viewport dimensions based on geographical bounds
  const deltaLat = Math.max(...lats) - Math.min(...lats) || 1;
  const deltaLon = Math.max(...lons) - Math.min(...lons) || 1;
  const aspectRatio = Math.min(Math.max(deltaLon / deltaLat, minAspectRatio), maxAspectRatio);
  const normalizedRatio = (aspectRatio - minAspectRatio) / (maxAspectRatio - minAspectRatio);
  const maxPixels = minDimensions + (maxDimensions - minDimensions) * normalizedRatio;

  const height = Math.floor(Math.sqrt(maxPixels / aspectRatio));
  const width = Math.floor(height * aspectRatio);

  const payload = convertParamsToJson(width, height, path, format);
  const renderResult = await fetchImageBuffer(ML_MAP_RENDER_URL, payload);

  return renderResult;
}
