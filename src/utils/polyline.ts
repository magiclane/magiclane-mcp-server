/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

/** [latitude, longitude] coordinate pair */
type LatLng = [number, number];

/**
 * Decodes a Google Encoded Polyline string into an array of [lat, lng] pairs.
 *
 * @param {string} encoded - Google Encoded Polyline Algorithm Format string
 * @returns {LatLng[]} Array of [latitude, longitude] coordinate pairs
 */
export function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    lng += result & 1 ? ~(result >> 1) : result >> 1;

    points.push([lat / 1e5, lng / 1e5]);
  }

  return points;
}

/**
 * Encodes an array of [lat, lng] pairs into a Google Encoded Polyline string.
 *
 * @param {LatLng[]} points - Array of [latitude, longitude] coordinate pairs
 * @returns {string} Google Encoded Polyline Algorithm Format string
 */
export function encodePolyline(points: LatLng[]): string {
  let encoded = '';
  let prevLat = 0;
  let prevLng = 0;

  for (const [lat, lng] of points) {
    encoded += encodeValue(Math.round(lat * 1e5) - prevLat);
    encoded += encodeValue(Math.round(lng * 1e5) - prevLng);
    prevLat = Math.round(lat * 1e5);
    prevLng = Math.round(lng * 1e5);
  }

  return encoded;
}

/**
 * Encodes a single signed integer into a Google Encoded Polyline character sequence.
 *
 * Applies two's-complement inversion for negative values, then emits 5-bit
 * chunks as ASCII characters offset by 63, with continuation bits.
 *
 * @param {number} value - Signed integer (delta-encoded coordinate scaled by 1e5)
 * @returns {string} Encoded character sequence for this value
 * @internal
 */
function encodeValue(value: number): string {
  let v = value < 0 ? ~(value << 1) : value << 1;
  let encoded = '';

  while (v >= 0x20) {
    encoded += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
    v >>= 5;
  }
  encoded += String.fromCharCode(v + 63);

  return encoded;
}

/**
 * Computes the Haversine distance in meters between two [lat, lng] points.
 */
function haversineDistance(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const toRad = (deg: number): number => (deg * Math.PI) / 180;

  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);

  const h = sinLat * sinLat + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Computes cumulative distances along a polyline.
 *
 * @param {LatLng[]} points - Decoded polyline points
 * @returns {number[]} Cumulative distance in meters at each point index (first element is 0)
 */
export function computeCumulativeDistances(points: LatLng[]): number[] {
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    distances.push(distances[i - 1] + haversineDistance(points[i - 1], points[i]));
  }
  return distances;
}

/**
 * Extracts and re-encodes a sub-polyline spanning a distance window.
 *
 * Returns the portion of the polyline between `fromMeters` and `toMeters`
 * along the route. Points are interpolated at the window boundaries so the
 * sub-polyline starts/ends precisely at the requested distances.
 *
 * @param {string} encodedPolyline - Full route encoded polyline
 * @param {number} fromMeters - Start distance in meters (clamped to 0)
 * @param {number} toMeters - End distance in meters (clamped to total length)
 * @returns {string} Re-encoded sub-polyline covering the requested window
 */
export function extractSubPolyline(encodedPolyline: string, fromMeters: number, toMeters: number): string {
  const points = decodePolyline(encodedPolyline);
  if (points.length < 2) return encodedPolyline;

  const cumDist = computeCumulativeDistances(points);
  const totalDistance = cumDist[cumDist.length - 1];

  const from = Math.max(0, fromMeters);
  const to = Math.min(totalDistance, toMeters);

  if (from >= to) return encodedPolyline;

  const subPoints: LatLng[] = [];

  for (let i = 1; i < points.length; i++) {
    const segStart = cumDist[i - 1];
    const segEnd = cumDist[i];

    if (segEnd < from) continue;
    if (segStart > to) break;

    if (subPoints.length === 0) {
      const t = segEnd > segStart ? (from - segStart) / (segEnd - segStart) : 0;
      subPoints.push(interpolate(points[i - 1], points[i], Math.max(0, t)));
    }

    if (segEnd <= to) {
      subPoints.push(points[i]);
    } else {
      /* v8 ignore next */
      const t = segEnd > segStart ? (to - segStart) / (segEnd - segStart) : 1;
      subPoints.push(interpolate(points[i - 1], points[i], t));
    }
  }

  /* v8 ignore next */
  if (subPoints.length < 2) return encodedPolyline;

  return encodePolyline(subPoints);
}

function interpolate(a: LatLng, b: LatLng, t: number): LatLng {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
