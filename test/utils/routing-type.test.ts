/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { isochroneRoutingType, routingTypeNote, sanitizeRoutingType } from '../../src/utils/routing-type.js';
import type { IsochroneParameters } from '../../src/schemas/isochrone-parameters.js';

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
    expect(sanitizeRoutingType('economic', 'bike', 'road_spedelec')).toBe('economic');
    expect(sanitizeRoutingType('economic', 'bike', 'city_spedelec')).toBe('economic');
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

  it('keeps "economic" for an electric car or truck isochrone only when asked', () => {
    expect(sanitizeRoutingType('economic', 'car', undefined, true)).toBe('economic');
    expect(sanitizeRoutingType('economic', 'truck', undefined, true)).toBe('economic');
    expect(sanitizeRoutingType('economic', 'lorry', undefined, true)).toBe('economic');
    expect(sanitizeRoutingType('economic', 'pedestrian', undefined, true)).toBe('fastest');
    expect(sanitizeRoutingType('economic', 'bike', 'city', true)).toBe('fastest');
  });
});

describe('isochroneRoutingType', () => {
  const base = {
    transport: 'car',
    type: 'economic',
    departure: { coordinates: { longitude: 5.12, latitude: 52.09 } },
    ranges: [5000],
    avoid: [],
    locale: 'en',
  } as IsochroneParameters;

  it('keeps "economic" for an electric vehicle with a battery capacity', () => {
    expect(isochroneRoutingType({ ...base, vehicle: { fuel: 'electric', ev: { batt_capacity: 78000 } } })).toBe(
      'economic'
    );
  });

  it('falls back to "fastest" without a battery capacity or an electric fuel', () => {
    expect(isochroneRoutingType({ ...base, vehicle: { fuel: 'electric', ev: { range: 400000 } } })).toBe('fastest');
    expect(isochroneRoutingType({ ...base, vehicle: { fuel: 'petrol', ev: { batt_capacity: 78000 } } })).toBe(
      'fastest'
    );
    expect(isochroneRoutingType(base)).toBe('fastest');
  });

  it('reads the e-bike profile from the shortcut or the vehicle, the vehicle first', () => {
    const bike = { ...base, transport: 'bike' } as IsochroneParameters;
    expect(isochroneRoutingType({ ...bike, profile: 'city_pedelec' })).toBe('economic');
    expect(
      isochroneRoutingType({ ...bike, profile: 'city_pedelec', vehicle: { fuel: 'petrol', profile: 'city' } })
    ).toBe('fastest');
  });
});

describe('routingTypeNote', () => {
  it('says which type the route was calculated with when the asked one was replaced', () => {
    expect(routingTypeNote('scenic', 'fastest', 'bike')).toBe(
      'type "scenic" is not available for transport "bike": the route was calculated as "fastest"'
    );
  });

  it('says nothing when the type was used as asked', () => {
    expect(routingTypeNote('fastest', 'fastest', 'car')).toBeUndefined();
  });
});
