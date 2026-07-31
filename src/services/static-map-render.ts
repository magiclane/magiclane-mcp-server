/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { createErrorResponse, fetchImageBuffer, wrapError } from '../utils/requests.js';
import type { ErrorResponse } from '../types/index.js';
import { isErrorResponse } from '../types/index.js';
import type { SimpleMapParameters } from '../schemas/render-parameters.js';
import { getCoordinateLocation } from './search.js';
import { API_ENDPOINTS } from '../config/constants.js';
import type { Coordinates } from '../schemas/waypoints-parameters.js';

/**
 * Extracts the image format from a MIME type string
 *
 * @param {string} mimeType - MIME type string (e.g., 'image/png', 'image/jpeg', 'image/webp')
 * @returns {string} Extracted format (e.g., 'png', 'jpeg', 'webp')
 */
function extractImageFormat(mimeType: string): string {
  // If already in simple format (no slash), return as-is
  if (!mimeType.includes('/')) {
    return mimeType;
  }
  // Extract format from MIME type (e.g., 'image/png' -> 'png')
  const parts = mimeType.split('/');
  return parts[parts.length - 1];
}

/**
 * Service for rendering static map images based on provided parameters.
 */
interface MapRenderPayload {
  viewport: {
    width: number;
    height: number;
  };
  command: string;
  image_format: string;
  paths?: number[][][];
  area?: number[];
}

/**
 * Converts map rendering parameters to the API request payload format
 *
 * @param {number} width - Width of the rendered image frame in pixels
 * @param {number} height - Height of the rendered image frame in pixels
 * @param {number[][]} coordinatesPath - Array of coordinate pairs [longitude, latitude] defining the path to render
 * @param {string} imageFormat - Desired image format for the rendered output (e.g., 'jpeg', 'png', 'webp')
 * @returns {MapRenderPayload} API-compatible request payload for map rendering service
 */
function convertPathParamsToJson(
  width: number,
  height: number,
  coordinatesPath: number[][],
  imageFormat: string
): MapRenderPayload {
  return {
    viewport: { width, height },
    command: 'center_on_paths',
    image_format: extractImageFormat(imageFormat),
    paths: [coordinatesPath],
  };
}

/**
 * Converts map rendering parameters to the API request payload format
 *
 * @param {number} width - Width of the rendered image frame in pixels
 * @param {number} height - Height of the rendered image frame in pixels
 * @param {number[]} boxCoordinates - Box coordinates [longitude, latitude, longitude, latitude] defining the area to render
 * @param {string} imageFormat - Desired image format for the rendered output (e.g., 'jpeg', 'png', 'webp')
 * @returns {MapRenderPayload} API-compatible request payload for map rendering service
 */
function convertAreaParamsToJson(
  width: number,
  height: number,
  boxCoordinates: number[],
  imageFormat: string
): MapRenderPayload {
  return {
    viewport: { width, height },
    command: 'center_on_area',
    image_format: extractImageFormat(imageFormat),
    area: boxCoordinates,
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
 * - Returns JPEG image buffer or error response
 *
 * @param {number[][]} pathCoordinates - Array of coordinate pairs [longitude, latitude] defining the path
 * @param {string} outputFormat - Desired image format for the rendered output (e.g., 'jpeg', 'png', 'webp')
 * @returns {Promise<Uint8Array | ErrorResponse>} Promise resolving to image buffer data or ErrorResponse on failure
 * @throws {ErrorResponse} When no coordinates are provided or rendering fails
 */
export async function getRenderedPath(
  pathCoordinates: number[][],
  outputFormat: string
): Promise<Uint8Array | ErrorResponse> {
  if (pathCoordinates.length === 0) {
    return createErrorResponse('No path coordinates provided for rendering.', 400);
  }

  const minDimensions = 800 * 600;
  const maxDimensions = 1080 * 720;
  const minAspectRatio = 0.5;
  const maxAspectRatio = 2.0;

  const path = pathCoordinates.map((point) => [point[1], point[0]]);

  // Calculate optimal viewport dimensions based on geographical bounds.
  // Computed in a single loop (not `Math.max(...spread)`) because spreading a very
  // long route geometry (>100k points) into a call overflows the call stack.
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const [lat, lon] of path) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
  }
  const deltaLat = maxLat - minLat;
  const deltaLon = maxLon - minLon;
  // Guard against a zero span (single point or all-identical points), which would make
  // deltaLon/deltaLat NaN (0/0) or Infinity and produce a NaN viewport.
  let aspectRatio: number;
  if (deltaLat === 0 && deltaLon === 0) {
    aspectRatio = 1.0; // degenerate point -> square viewport
  } else if (deltaLat === 0) {
    aspectRatio = maxAspectRatio; // horizontal line -> widest allowed
  } else {
    aspectRatio = Math.min(Math.max(deltaLon / deltaLat, minAspectRatio), maxAspectRatio);
  }
  const normalizedRatio = (aspectRatio - minAspectRatio) / (maxAspectRatio - minAspectRatio);
  const maxPixels = minDimensions + (maxDimensions - minDimensions) * normalizedRatio;

  const height = Math.floor(Math.sqrt(maxPixels / aspectRatio));
  const width = Math.floor(height * aspectRatio);

  const payload = convertPathParamsToJson(width, height, path, outputFormat);
  const renderResult = await fetchImageBuffer(API_ENDPOINTS.MAP_RENDER, payload);

  return renderResult;
}

/**
 * Generates a static map image based on provided rendering parameters
 *
 * This function supports multiple map rendering modes:
 * - **Bounding Box Mode**: Renders a map area defined by corner coordinates
 * - **Around Location Mode**: Centers the map on a location with a specified radius distance
 *
 * @param {SimpleMapParameters} staticMapParams - Map rendering configuration parameters
 * @param {string} outputFormat - Desired image format for the rendered output (e.g., 'jpeg', 'png', 'webp')
 * @returns {Promise<Uint8Array | ErrorResponse>} Promise resolving to image buffer or ErrorResponse
 * @throws {ErrorResponse} When no valid rendering parameters are provided or location resolution fails
 */
export async function getRenderedMap(
  staticMapParams: SimpleMapParameters,
  outputFormat: string
): Promise<Uint8Array | ErrorResponse> {
  // if (staticMapParams.markers) {
  //   return getRenderedPath(staticMapParams.markers, outputFormat);
  // }

  if (staticMapParams.corners) {
    const boxCoordinates = [
      staticMapParams.corners[1],
      staticMapParams.corners[0],
      staticMapParams.corners[3],
      staticMapParams.corners[2],
    ];
    const payload = convertAreaParamsToJson(
      staticMapParams.width,
      staticMapParams.height,
      boxCoordinates,
      outputFormat
    );
    const renderResult = await fetchImageBuffer(API_ENDPOINTS.MAP_RENDER, payload);
    return renderResult;
  }

  if (staticMapParams.around_location) {
    const referenceCoordinates: Coordinates | ErrorResponse = await getCoordinateLocation(
      staticMapParams.around_location.referenceLocation
    );

    if (isErrorResponse(referenceCoordinates)) {
      return wrapError('Unable to resolve reference location for map rendering', referenceCoordinates);
    }

    // Calculate bounding box using Haversine-based distance approximation
    const EARTH_RADIUS_METERS = 6371000;
    const angularDistance = staticMapParams.around_location.distance / EARTH_RADIUS_METERS;

    const latDelta = angularDistance * (180 / Math.PI);
    const lonDelta = (angularDistance * (180 / Math.PI)) / Math.cos((referenceCoordinates[1] * Math.PI) / 180);

    const boxCoordinates = [
      referenceCoordinates[1] - latDelta,
      referenceCoordinates[0] - lonDelta,
      referenceCoordinates[1] + latDelta,
      referenceCoordinates[0] + lonDelta,
    ];

    const payload = convertAreaParamsToJson(
      staticMapParams.width,
      staticMapParams.height,
      boxCoordinates,
      outputFormat
    );
    const renderResult = await fetchImageBuffer(API_ENDPOINTS.MAP_RENDER, payload);
    return renderResult;
  }

  return createErrorResponse('No valid rendering parameters provided.', 400);
}
