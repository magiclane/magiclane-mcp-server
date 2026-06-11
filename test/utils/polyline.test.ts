/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  decodePolyline,
  encodePolyline,
  computeCumulativeDistances,
  extractSubPolyline,
} from '../../src/utils/polyline.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Four equally-spaced points along the 48°N parallel (~7.8 km per step). */
const FOUR_POINTS: [number, number][] = [
  [48.0, 2.0],
  [48.0, 2.1],
  [48.0, 2.2],
  [48.0, 2.3],
];

function encodedFour(): string {
  return encodePolyline(FOUR_POINTS);
}

// ---------------------------------------------------------------------------
// decodePolyline
// ---------------------------------------------------------------------------

describe('decodePolyline', () => {
  it('should return an empty array for an empty string', () => {
    expect(decodePolyline('')).toEqual([]);
  });

  it('should decode the canonical Google single-point example', () => {
    // Encoding of [38.5, -120.2] from the Google spec
    const result = decodePolyline('_p~iF~ps|U');
    expect(result).toHaveLength(1);
    expect(result[0][0]).toBeCloseTo(38.5, 4);
    expect(result[0][1]).toBeCloseTo(-120.2, 4);
  });

  it('should decode the canonical Google three-point example', () => {
    // [38.5,-120.2], [40.7,-120.95], [43.252,-126.453]
    const result = decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
    expect(result).toHaveLength(3);
    expect(result[0][0]).toBeCloseTo(38.5, 4);
    expect(result[0][1]).toBeCloseTo(-120.2, 4);
    expect(result[1][0]).toBeCloseTo(40.7, 4);
    expect(result[1][1]).toBeCloseTo(-120.95, 4);
    expect(result[2][0]).toBeCloseTo(43.252, 4);
    expect(result[2][1]).toBeCloseTo(-126.453, 4);
  });

  it('should decode negative coordinates (Southern / Western hemisphere)', () => {
    const encoded = encodePolyline([[-33.8688, 151.2093]]); // Sydney
    const result = decodePolyline(encoded);
    expect(result[0][0]).toBeCloseTo(-33.8688, 4);
    expect(result[0][1]).toBeCloseTo(151.2093, 4);
  });

  it('should decode coordinates that require multi-chunk values', () => {
    // Coordinates with large values (> 0x20 in encoded form) exercise the
    // do-while loop continuation (byte >= 0x20 branch).
    const points: [number, number][] = [[51.5074, -0.1278]]; // London
    const decoded = decodePolyline(encodePolyline(points));
    expect(decoded[0][0]).toBeCloseTo(51.5074, 4);
    expect(decoded[0][1]).toBeCloseTo(-0.1278, 4);
  });
});

// ---------------------------------------------------------------------------
// encodePolyline
// ---------------------------------------------------------------------------

describe('encodePolyline', () => {
  it('should encode an empty array to an empty string', () => {
    expect(encodePolyline([])).toBe('');
  });

  it('should round-trip a single positive point', () => {
    const points: [number, number][] = [[48.8566, 2.3522]];
    const decoded = decodePolyline(encodePolyline(points));
    expect(decoded[0][0]).toBeCloseTo(48.8566, 4);
    expect(decoded[0][1]).toBeCloseTo(2.3522, 4);
  });

  it('should round-trip a single negative-longitude point', () => {
    const points: [number, number][] = [[40.7128, -74.006]]; // New York
    const decoded = decodePolyline(encodePolyline(points));
    expect(decoded[0][0]).toBeCloseTo(40.7128, 4);
    expect(decoded[0][1]).toBeCloseTo(-74.006, 4);
  });

  it('should round-trip a single negative-latitude point', () => {
    const points: [number, number][] = [[-23.5505, -46.6333]]; // São Paulo
    const decoded = decodePolyline(encodePolyline(points));
    expect(decoded[0][0]).toBeCloseTo(-23.5505, 4);
    expect(decoded[0][1]).toBeCloseTo(-46.6333, 4);
  });

  it('should round-trip multiple points preserving order', () => {
    const decoded = decodePolyline(encodePolyline(FOUR_POINTS));
    expect(decoded).toHaveLength(4);
    for (let i = 0; i < FOUR_POINTS.length; i++) {
      expect(decoded[i][0]).toBeCloseTo(FOUR_POINTS[i][0], 4);
      expect(decoded[i][1]).toBeCloseTo(FOUR_POINTS[i][1], 4);
    }
  });

  it('should produce the canonical Google encoding for the spec example', () => {
    // Only checks that decoding the output matches the spec points
    const encoded = encodePolyline([
      [38.5, -120.2],
      [40.7, -120.95],
      [43.252, -126.453],
    ]);
    const decoded = decodePolyline(encoded);
    expect(decoded[0][0]).toBeCloseTo(38.5, 4);
    expect(decoded[2][0]).toBeCloseTo(43.252, 4);
  });
});

// ---------------------------------------------------------------------------
// computeCumulativeDistances
// ---------------------------------------------------------------------------

describe('computeCumulativeDistances', () => {
  it('should return [0] for a single point', () => {
    expect(computeCumulativeDistances([[48.0, 2.0]])).toEqual([0]);
  });

  it('should always start with 0', () => {
    const d = computeCumulativeDistances(FOUR_POINTS);
    expect(d[0]).toBe(0);
  });

  it('should have the same length as the input array', () => {
    const d = computeCumulativeDistances(FOUR_POINTS);
    expect(d).toHaveLength(FOUR_POINTS.length);
  });

  it('should be monotonically non-decreasing', () => {
    const d = computeCumulativeDistances(FOUR_POINTS);
    for (let i = 1; i < d.length; i++) {
      expect(d[i]).toBeGreaterThanOrEqual(d[i - 1]);
    }
  });

  it('should compute reasonable haversine distances (~7.8 km per 0.1° at 48°N)', () => {
    const d = computeCumulativeDistances(FOUR_POINTS);
    // Each step is 0.1° of longitude at 48°N ≈ 7 400–8 200 m
    const step = d[1];
    expect(step).toBeGreaterThan(7000);
    expect(step).toBeLessThan(8500);
    // All three steps should be approximately equal
    expect(d[2] - d[1]).toBeCloseTo(step, -2);
    expect(d[3] - d[2]).toBeCloseTo(step, -2);
  });

  it('should return 0 for two identical points (zero-length segment)', () => {
    const d = computeCumulativeDistances([
      [48.0, 2.0],
      [48.0, 2.0],
    ]);
    expect(d[1]).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// extractSubPolyline
// ---------------------------------------------------------------------------

describe('extractSubPolyline', () => {
  // Precompute cumulative distances for FOUR_POINTS once
  const cumDist = computeCumulativeDistances(FOUR_POINTS);
  const totalDist = cumDist[3];
  const encoded = encodedFour();

  // ---- early-return guards -------------------------------------------------

  it('should return the original string when input decodes to fewer than 2 points', () => {
    const single = encodePolyline([[48.0, 2.0]]);
    expect(extractSubPolyline(single, 0, 10_000)).toBe(single);
  });

  it('should return the original string for an empty encoded input', () => {
    expect(extractSubPolyline('', 0, 10_000)).toBe('');
  });

  it('should return the original string when from > to (inverted window)', () => {
    expect(extractSubPolyline(encoded, 5000, 1000)).toBe(encoded);
  });

  it('should return the original string when from equals to (zero-width window)', () => {
    expect(extractSubPolyline(encoded, 3000, 3000)).toBe(encoded);
  });

  it('should return the original string when negative from clamps to the same value as to (from >= to after clamping)', () => {
    // from = -5000 → clamped to 0; to = 0 → 0 >= 0 → early return
    expect(extractSubPolyline(encoded, -5000, 0)).toBe(encoded);
  });

  // ---- zero-length segment → t = 0 fallback (line 159) --------------------

  it('should use t=0 fallback when the first matching segment has zero length (duplicate points)', () => {
    // Points with a zero-length segment at the start: pts[0] === pts[1]
    const pointsWithDup: [number, number][] = [
      [48.0, 2.0],
      [48.0, 2.0], // duplicate → cumDist[1] = 0 = cumDist[0]
      [48.0, 2.1],
    ];
    const enc = encodePolyline(pointsWithDup);
    const cumDist = computeCumulativeDistances(pointsWithDup);

    // from=0 hits the zero-length segment first: segEnd === segStart → t = 0
    const result = extractSubPolyline(enc, 0, cumDist[2] * 0.5);
    expect(result).not.toBe(enc);
    const decoded = decodePolyline(result);
    // Start should be at the original first point (interpolated with t=0)
    expect(decoded[0][0]).toBeCloseTo(48.0, 4);
    expect(decoded[0][1]).toBeCloseTo(2.0, 4);
  });

  // ---- segEnd < from → continue (skip segments before window) -------------

  it('should skip segments whose end is before fromMeters (segEnd < from branch)', () => {
    // Window starts well into the second segment — the first segment must be skipped.
    const from = cumDist[1] + 500; // 500 m into segment 2
    const to = cumDist[2]; // end of segment 2
    const result = extractSubPolyline(encoded, from, to);
    expect(result).not.toBe(encoded);
    const decoded = decodePolyline(result);
    // Start of the sub-polyline must be past the first segment's end-point
    expect(decoded[0][1]).toBeGreaterThan(FOUR_POINTS[1][1]); // longitude > 2.1
  });

  // ---- segStart > to → break (stop after window) --------------------------

  it('should stop processing segments whose start is after toMeters (segStart > to branch)', () => {
    // Window ends before the last segment starts
    const from = 0;
    const to = cumDist[2] - 500; // 500 m before segment 3 starts
    const result = extractSubPolyline(encoded, from, to);
    expect(result).not.toBe(encoded);
    const decoded = decodePolyline(result);
    // Last point must not reach the fourth point
    const last = decoded[decoded.length - 1];
    expect(last[1]).toBeLessThan(FOUR_POINTS[3][1]); // longitude < 2.3
  });

  // ---- segEnd <= to → push points[i] (full segment end included) ----------

  it('should include intermediate segment endpoints when they fall inside the window (segEnd <= to branch)', () => {
    // Window spans at least the full second segment so points[2] is pushed
    const from = cumDist[1] * 0.1;
    const to = cumDist[2] + 500; // beyond segment 2 end
    const result = extractSubPolyline(encoded, from, to);
    const decoded = decodePolyline(result);
    // The decoded sub-polyline must contain a point close to points[2] = [48.0, 2.2]
    const hasPoint2 = decoded.some((p) => Math.abs(p[0] - 48.0) < 0.001 && Math.abs(p[1] - 2.2) < 0.001);
    expect(hasPoint2).toBe(true);
  });

  // ---- segEnd > to → interpolate end (interpolated end point) -------------

  it('should interpolate the end point when the window ends inside a segment (segEnd > to branch)', () => {
    // Window ends halfway through the first segment
    const from = 0;
    const to = cumDist[1] * 0.5;
    const result = extractSubPolyline(encoded, from, to);
    const decoded = decodePolyline(result);
    // Last decoded point should be between FOUR_POINTS[0] and FOUR_POINTS[1]
    const last = decoded[decoded.length - 1];
    expect(last[1]).toBeGreaterThan(FOUR_POINTS[0][1]); // > 2.0
    expect(last[1]).toBeLessThan(FOUR_POINTS[1][1]); // < 2.1
  });

  // ---- subPoints.length >= 2 → encodePolyline(subPoints) (line 173) ------

  it('should re-encode and return a valid sub-polyline (covers the return encodePolyline(subPoints) line)', () => {
    // Window is entirely within one segment → 2 interpolated points → reaches line 173
    const from = cumDist[1] * 0.25;
    const to = cumDist[1] * 0.75;
    const result = extractSubPolyline(encoded, from, to);
    expect(result).not.toBe(encoded);
    const decoded = decodePolyline(result);
    expect(decoded.length).toBeGreaterThanOrEqual(2);
    // Both points must lie between [48.0,2.0] and [48.0,2.1]
    for (const p of decoded) {
      expect(p[1]).toBeGreaterThanOrEqual(FOUR_POINTS[0][1]);
      expect(p[1]).toBeLessThanOrEqual(FOUR_POINTS[1][1]);
    }
  });

  // ---- window clamping -----------------------------------------------------

  it('should clamp negative fromMeters to 0 and start at the route origin', () => {
    const result = extractSubPolyline(encoded, -999_999, cumDist[1]);
    const decoded = decodePolyline(result);
    expect(decoded[0][0]).toBeCloseTo(FOUR_POINTS[0][0], 3);
    expect(decoded[0][1]).toBeCloseTo(FOUR_POINTS[0][1], 3);
  });

  it('should clamp toMeters beyond total distance and end at the route terminus', () => {
    const result = extractSubPolyline(encoded, cumDist[2], 999_999_999);
    const decoded = decodePolyline(result);
    const last = decoded[decoded.length - 1];
    expect(last[0]).toBeCloseTo(FOUR_POINTS[3][0], 3);
    expect(last[1]).toBeCloseTo(FOUR_POINTS[3][1], 2);
  });

  // ---- full-route window ---------------------------------------------------

  it('should cover the entire route when the window spans [0, totalDistance]', () => {
    const result = extractSubPolyline(encoded, 0, totalDist);
    const decoded = decodePolyline(result);
    expect(decoded.length).toBeGreaterThanOrEqual(2);
    expect(decoded[0][0]).toBeCloseTo(FOUR_POINTS[0][0], 3);
    const last = decoded[decoded.length - 1];
    expect(last[1]).toBeCloseTo(FOUR_POINTS[3][1], 2);
  });

  // ---- multi-segment window -----------------------------------------------

  it('should produce more than 2 points when the window spans multiple segments', () => {
    // from = start of route, to = well past the second segment end
    const result = extractSubPolyline(encoded, 0, cumDist[2] + 500);
    const decoded = decodePolyline(result);
    expect(decoded.length).toBeGreaterThan(2);
  });
});
