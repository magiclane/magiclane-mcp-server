/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { sanitizeRoutingType } from '../../src/utils/routing-type.js';

describe('sanitizeRoutingType', () => {
  it('returns "fastest" unchanged for car (no coercion)', () => {
    expect(sanitizeRoutingType('fastest', 'car')).toBe('fastest');
  });

  it('returns "shortest" unchanged for any transport', () => {
    expect(sanitizeRoutingType('shortest', 'truck')).toBe('shortest');
    expect(sanitizeRoutingType('shortest', 'bike')).toBe('shortest');
    expect(sanitizeRoutingType('shortest', 'pedestrian')).toBe('shortest');
    expect(sanitizeRoutingType('shortest', 'public')).toBe('shortest');
    expect(sanitizeRoutingType('shortest', 'lorry')).toBe('shortest');
  });

  it('keeps "scenic" for motor-vehicle transports (car/truck/lorry)', () => {
    expect(sanitizeRoutingType('scenic', 'car')).toBe('scenic');
    expect(sanitizeRoutingType('scenic', 'truck')).toBe('scenic');
    expect(sanitizeRoutingType('scenic', 'lorry')).toBe('scenic');
  });

  it('downgrades "scenic" to "fastest" for bike/pedestrian/public', () => {
    // The MagicLane engine only supports scenic for motor vehicles. Bike,
    // pedestrian, and public-transport routing all reject it.
    expect(sanitizeRoutingType('scenic', 'bike')).toBe('fastest');
    expect(sanitizeRoutingType('scenic', 'pedestrian')).toBe('fastest');
    expect(sanitizeRoutingType('scenic', 'public')).toBe('fastest');
  });

  it('keeps "economic" for bike WITH a pedelec profile (eBike)', () => {
    expect(sanitizeRoutingType('economic', 'bike', 'city_pedelec')).toBe('economic');
    expect(sanitizeRoutingType('economic', 'bike', 'road_pedelec')).toBe('economic');
    expect(sanitizeRoutingType('economic', 'bike', 'cross_pedelec')).toBe('economic');
    expect(sanitizeRoutingType('economic', 'bike', 'mountain_pedelec')).toBe('economic');
  });

  it('keeps "economic" for bike WITH a spedelec profile (eBike)', () => {
    // Schema currently only ships `_pedelec` variants, but the helper supports
    // `_spedelec` for forward-compat — verify both suffixes are recognised.
    expect(sanitizeRoutingType('economic', 'bike', 'road_spedelec' as any)).toBe('economic');
  });

  it('downgrades "economic" to "fastest" for bike without an eBike profile', () => {
    expect(sanitizeRoutingType('economic', 'bike', 'city')).toBe('fastest');
    expect(sanitizeRoutingType('economic', 'bike', 'road')).toBe('fastest');
    expect(sanitizeRoutingType('economic', 'bike', 'cross')).toBe('fastest');
    expect(sanitizeRoutingType('economic', 'bike', 'mountain')).toBe('fastest');
  });

  it('downgrades "economic" to "fastest" for bike with no profile at all', () => {
    expect(sanitizeRoutingType('economic', 'bike')).toBe('fastest');
    expect(sanitizeRoutingType('economic', 'bike', undefined)).toBe('fastest');
  });

  it('downgrades "economic" to "fastest" for car/truck/lorry/pedestrian/public', () => {
    expect(sanitizeRoutingType('economic', 'car')).toBe('fastest');
    expect(sanitizeRoutingType('economic', 'truck')).toBe('fastest');
    expect(sanitizeRoutingType('economic', 'lorry')).toBe('fastest');
    expect(sanitizeRoutingType('economic', 'pedestrian')).toBe('fastest');
    expect(sanitizeRoutingType('economic', 'public')).toBe('fastest');
  });

  it('ignores the profile argument for legal non-economic combinations', () => {
    // profile only matters for type="economic"; it must not affect other types.
    expect(sanitizeRoutingType('fastest', 'bike', 'city_pedelec')).toBe('fastest');
    expect(sanitizeRoutingType('shortest', 'bike', 'city')).toBe('shortest');
    expect(sanitizeRoutingType('scenic', 'car', 'city_pedelec' as any)).toBe('scenic');
  });
});
