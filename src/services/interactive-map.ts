import { getLocation, getSearchContent } from './search.js';
import { getRoutingApiResponse, buildRouteInstructionsSummary } from './routing.js';
import { isochroneRoutingType, sanitizeRoutingType } from '../utils/routing-type.js';
import { getIsochroneContent } from './isochrone.js';
import { getRoundTripApiResponse } from './round-trip.js';
import { getReverseGeocodeContent } from './reverse-geocode.js';
import { getGeofenceAreas } from './geofence.js';
import type {
  GetGeofencesParameters,
  GeofenceFeature,
  GeofenceProximityAreas,
} from '../schemas/geofence-parameters.js';
import type { RoutingParameters, RoutingResponse, RoutingResult } from '../schemas/routing-parameters.js';
import type { IsochroneParameters, IsochroneResponse, IsochroneResults } from '../schemas/isochrone-parameters.js';
import type { RoundTripParameters } from '../schemas/round-trip-parameters.js';
import type { SearchParameters } from '../schemas/search-parameters.js';
import { createErrorResponse } from '../utils/requests.js';
import type {
  InteractiveMapParameters,
  LocationDisplayParameters,
  PathDisplayParameters,
  OverlayParameters,
} from '../schemas/interactive-map-parameters.js';
import { OVERLAY_PARAMETER_SCHEMAS } from '../schemas/interactive-map-parameters.js';
import type { InteractiveMapOverlayData, RouteOverlay } from '../apps/interactive-map-html.js';
import type { ErrorResponse } from '../types/index.js';
import { isErrorResponse } from '../types/index.js';
import type { WaypointResponse } from '../schemas/waypoints-parameters.js';
import { InteractiveMapDisplayType } from '../types/enums.js';

/**
 * Matches the placeholder names the routing API returns for coordinate-only
 * waypoints (e.g. "Input origin coordinates", "Input destination coordinates").
 * These are not real place names and should be reverse-geocoded / hidden.
 */
const PLACEHOLDER_WAYPOINT_NAME = /^\s*input\b.*\bcoordinates\s*$/i;

/** True when `name` is missing or a routing "Input ... coordinates" placeholder. */
const isPlaceholderName = (name?: string): boolean => !name || PLACEHOLDER_WAYPOINT_NAME.test(name);

/**
 * Builds a human-readable popup label from all available WaypointResponse fields.
 * Placeholder names (see {@link PLACEHOLDER_WAYPOINT_NAME}) are ignored so the map
 * never shows "Input origin coordinates" and friends.
 */
const formatWaypointLabel = (wp: WaypointResponse): string => {
  const parts: string[] = [];
  if (!isPlaceholderName(wp.name)) parts.push(wp.name);
  if (wp.native_name && wp.native_name !== wp.name && !isPlaceholderName(wp.native_name)) {
    parts.push(`(${wp.native_name})`);
  }
  if (wp.description) parts.push(wp.description);
  if (wp.address) {
    const addrParts = [wp.address['street name'], wp.address.city, wp.address.country].filter(Boolean);
    if (addrParts.length > 0) parts.push(addrParts.join(', '));
  }
  return parts.join(' · ');
};

/**
 * A concise place name for panel/legend headers: prefers the resolved name, then
 * city/country, then the street, then a rounded coordinate pair.
 */
const shortWaypointName = (wp: WaypointResponse): string => {
  if (wp.name && !isPlaceholderName(wp.name)) return wp.name;
  if (wp.address) {
    const cityCountry = [wp.address.city, wp.address.country].filter(Boolean);
    if (cityCountry.length > 0) return cityCountry.join(', ');
    if (wp.address['street name']) return wp.address['street name'];
  }
  if (Array.isArray(wp.coordinates) && wp.coordinates.length >= 2) {
    return `${wp.coordinates[1].toFixed(4)}, ${wp.coordinates[0].toFixed(4)}`;
  }
  return 'point';
};

/** Maps route point coordinates to [lon, lat] pairs. */
const toCoordPairs = (coords: number[][]): [number, number][] => coords.map((c) => [c[0], c[1]]);

/**
 * Enriches a waypoint with address details via reverse geocoding when it lacks a
 * usable label - i.e. it was provided as raw coordinates only, or the routing API
 * returned a "Input ... coordinates" placeholder name and no address.
 */
const enrichWaypointIfCoordsOnly = async (wp: WaypointResponse): Promise<WaypointResponse> => {
  const hasUsableName = !isPlaceholderName(wp.name);
  if (hasUsableName || wp.address) return wp;
  const [longitude, latitude] = wp.coordinates;
  const result = await getReverseGeocodeContent({ coordinates: { longitude, latitude }, limit: 1, locale: 'en' });
  if (isErrorResponse(result) || result.length === 0) return wp;
  return { ...result[0], coordinates: wp.coordinates };
};

/**
 * Returns the midpoint of a coordinate array. Callers guarantee a non-empty array:
 * both call sites sit behind explicit empty-geometry guards (see {@link toRouteOverlay}).
 */
const midpoint = (coords: [number, number][]): [number, number] => coords[Math.floor(coords.length / 2)];

/** Formats a distance in meters to a human-readable string. */
const formatDistance = (m: number): string => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);

/** Formats a duration in seconds to a human-readable string. */
const formatDuration = (s: number): string => {
  if (s < 60) return `${Math.round(s)} s`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}min` : `${m} min`;
};

/** Formats an energy in watt-hours to a human-readable string. */
const formatEnergy = (wh: number): string => (wh >= 1000 ? `${(wh / 1000).toFixed(1)} kWh` : `${Math.round(wh)} Wh`);

/**
 * Formats the range of an isochrone in the unit of its route type: an amount of
 * travel time ("fastest"/"scenic"), distance ("shortest") or battery energy ("economic").
 */
const formatIsochroneRange = (range: number, type: IsochroneParameters['type']): string => {
  if (type === 'shortest') return formatDistance(range);
  if (type === 'economic') return formatEnergy(range);
  return formatDuration(range);
};

/**
 * Builds a secondary details line for a search result, shown under the name in the map's
 * results list and marker popup: category/description, full address (or the coordinates as
 * a fallback), distance from the reference point, and the first phone / website. Empty
 * pieces are skipped, so a sparse result simply yields a shorter line.
 */
const formatSearchResultDetails = (wp: WaypointResponse): string => {
  const parts: string[] = [];
  if (wp.description) parts.push(wp.description);

  let locationText = '';
  if (wp.address) {
    const street = [wp.address['street number'], wp.address['street name']].filter(Boolean).join(' ');
    locationText = [street, wp.address.city, wp.address.country].filter(Boolean).join(', ');
  }
  if (!locationText && Array.isArray(wp.coordinates) && wp.coordinates.length >= 2) {
    locationText = `${wp.coordinates[1].toFixed(5)}, ${wp.coordinates[0].toFixed(5)}`;
  }
  if (locationText) parts.push(locationText);

  if (typeof wp.distance === 'number') parts.push(`${formatDistance(wp.distance)} away`);

  const phone = wp.contact?.Phone?.[0];
  const website = wp.contact?.URL?.[0];
  if (phone) parts.push(phone);
  if (website) parts.push(website);

  return parts.join(' · ');
};

/** Approximates a circle (center [lon,lat] + radius in meters) as a closed polygon ring. */
const circleRing = (center: [number, number], radiusMeters: number, points = 64): [number, number][] => {
  const [lon, lat] = center;
  const earthRadius = 6378137;
  const ring: [number, number][] = [];
  for (let i = 0; i <= points; i++) {
    const angle = (2 * Math.PI * i) / points;
    const dLat = (radiusMeters / earthRadius) * (180 / Math.PI);
    const dLon = (radiusMeters / (earthRadius * Math.cos((lat * Math.PI) / 180))) * (180 / Math.PI);
    ring.push([lon + dLon * Math.cos(angle), lat + dLat * Math.sin(angle)]);
  }
  return ring;
};

/**
 * Converts a geofence feature into a polygon ring of [lon, lat] pairs. Circles are
 * approximated as polygons and rectangles are expanded from their bounds; polygons
 * use their GeoJSON outer ring. Returns null when no usable geometry is present.
 */
const geofenceToRing = (f: GeofenceFeature): [number, number][] | null => {
  if (f.type_geofence === 'circle' && f.circle_center && typeof f.circle_radius === 'number') {
    return circleRing(f.circle_center, f.circle_radius);
  }
  if (f.type_geofence === 'rectangle' && f.rectangle_min_xy && f.rectangle_max_xy) {
    const [minX, minY] = f.rectangle_min_xy;
    const [maxX, maxY] = f.rectangle_max_xy;
    return [
      [minX, minY],
      [maxX, minY],
      [maxX, maxY],
      [minX, maxY],
      [minX, minY],
    ];
  }
  const ring = f.geometry?.coordinates?.[0];
  if (Array.isArray(ring) && ring.length >= 3) return ring.map((c) => [c[0], c[1]]);
  return null;
};

/** Builds a short info summary for a geofence feature. */
const geofenceInfo = (f: GeofenceFeature): string =>
  [
    `Name:   ${f.name || f.id}`,
    `Type:   ${f.type_geofence}`,
    typeof f.circle_radius === 'number' ? `Radius: ${formatDistance(f.circle_radius)}` : null,
  ]
    .filter(Boolean)
    .join('\n');

/**
 * Builds a route overlay from a RoutingResult.
 * @param buildMarkers - Receives resolved coords + waypoints and returns the marker array.
 */
const toRouteOverlay = (
  result: RoutingResult,
  buildMarkers: (coords: [number, number][], waypoints: WaypointResponse[]) => InteractiveMapOverlayData['markers'],
  displayLabel: string
): InteractiveMapOverlayData | ErrorResponse => {
  // `[]` is truthy, so check length too: an empty geometry must not produce a
  // [0, 0] center (midpoint of nothing) or an undefined start marker.
  if (!result.route.points?.coordinates || result.route.points.coordinates.length === 0) {
    return createErrorResponse('Routing coordinates are not available.', 500);
  }
  const coords = toCoordPairs(result.route.points.coordinates);
  return {
    center: midpoint(coords),
    zoom: 10,
    routeCoordinates: coords,
    markers: buildMarkers(coords, result.waypoints),
    displayLabel,
  };
};

/**
 * Resolves overlay data for the interactive map.
 *
 * `overlayParameters` is an array of `{ display_type, parameters }` entries: a
 * single entry renders one overlay (the single-overlay shape with `routeCoordinates` /
 * `isochroneCoordinates`; a route with alternatives or an isochrone with several
 * ranges also fills `routes` / `isochrones`), while multiple entries are each resolved
 * on their own and merged into the multi-overlay arrays (`routes` / `isochrones` /
 * `geofences` / `markers`), drawing them all on the same map. Entries may mix display
 * types (e.g. a route plus an isochrone), and every drawn shape, the alternatives of a
 * route included, is given a distinct color from a predefined palette.
 *
 * A non-array `overlayParameters` value is tolerated and treated as a single entry.
 */
export async function resolveOverlayData(
  input: InteractiveMapParameters
): Promise<InteractiveMapOverlayData | ErrorResponse> {
  const { zoom } = input;
  const raw = input.overlayParameters as unknown;
  const items: OverlayParameters[] = (Array.isArray(raw) ? raw : [raw]) as OverlayParameters[];

  if (items.length === 0) return createErrorResponse('No overlay parameters provided.', 400);
  if (items.length === 1) return resolveSingleOverlay(items[0].display_type, items[0].parameters, zoom);
  return resolveMultiOverlay(items, zoom);
}

/**
 * Resolves a single overlay by calling the appropriate service based on display_type.
 * All coordinate resolution and API calls happen here, before HTML generation.
 */
async function resolveSingleOverlay(
  display_type: OverlayParameters['display_type'],
  parameters: unknown,
  zoom: number
): Promise<InteractiveMapOverlayData | ErrorResponse> {
  // Cross-validate the pair before any cast: a mismatch returns a clear 400 instead
  // of an opaque TypeError from a blind `as` cast further down.
  const expectedSchema = OVERLAY_PARAMETER_SCHEMAS[display_type];
  if (expectedSchema) {
    const parsed = expectedSchema.safeParse(parameters);
    if (!parsed.success) {
      // A failed safeParse always carries at least one issue, and every issue has a
      // message - no fallbacks needed.
      const firstIssue = parsed.error.issues[0];
      const path = firstIssue.path.join('.') || '(root)';
      return createErrorResponse(
        `parameters do not match display_type "${display_type}": ${path}: ${firstIssue.message}`,
        400
      );
    }
    // The tool-level union keeps the first branch that accepts the input, which is not always
    // this display type's: use the parameters as this schema reads them.
    parameters = parsed.data;
  }

  switch (display_type) {
    case InteractiveMapDisplayType.enum.location: {
      const params = parameters as LocationDisplayParameters;
      const center: WaypointResponse | ErrorResponse = await getLocation(params.referenceLocation);
      if (isErrorResponse(center)) return center;
      const enrichedCenter = await enrichWaypointIfCoordsOnly(center);
      const markers: InteractiveMapOverlayData['markers'] = params.label
        ? [{ coordinates: enrichedCenter.coordinates, label: params.label, color: '#e53935' }]
        : [];
      return { center: enrichedCenter.coordinates, zoom, markers, displayLabel: formatWaypointLabel(enrichedCenter) };
    }

    case InteractiveMapDisplayType.enum.routing: {
      const routingResponse: RoutingResult | ErrorResponse = await getRoutingApiResponse(
        parameters as RoutingParameters
      );
      if (isErrorResponse(routingResponse)) return routingResponse;
      const enrichedWaypoints = await Promise.all(routingResponse.waypoints.map(enrichWaypointIfCoordsOnly));
      const lastIdx = enrichedWaypoints.length - 1;
      const routingParams = parameters as RoutingParameters;
      const originCoords = enrichedWaypoints[0]?.coordinates as [number, number] | undefined;
      const destinationCoords = enrichedWaypoints[lastIdx]?.coordinates as [number, number] | undefined;
      const patchedRoute = { ...routingResponse.route };
      if (patchedRoute.points?.coordinates && originCoords && destinationCoords) {
        const inner = patchedRoute.points.coordinates.slice(1, -1);
        patchedRoute.points = {
          ...patchedRoute.points,
          coordinates: [originCoords, ...inner, destinationCoords],
        };
      }
      const originName = enrichedWaypoints[0] ? shortWaypointName(enrichedWaypoints[0]) : 'origin';
      const destinationName = enrichedWaypoints[lastIdx]
        ? shortWaypointName(enrichedWaypoints[lastIdx])
        : 'destination';
      const stopNames = enrichedWaypoints.slice(1, lastIdx).map(shortWaypointName);
      const routeLabel =
        `Route ${originName} to ${destinationName}` + (stopNames.length > 0 ? ` via ${stopNames.join(', ')}` : '');
      const overlay = toRouteOverlay(
        { ...routingResponse, route: patchedRoute, waypoints: enrichedWaypoints },
        (_, wps) =>
          wps.map((wp, i) => ({
            coordinates: wp.coordinates,
            label: formatWaypointLabel(wp),
            color: i === 0 ? '#4CAF50' : i === lastIdx ? '#e53935' : '#1E88E5',
          })),
        routeLabel
      );
      if (isErrorResponse(overlay)) return overlay;
      const routeInfo = [
        `Transport:  ${routingParams.transport}`,
        `Type:       ${sanitizeRoutingType(routingParams.type, routingParams.transport, routingParams.vehicle?.profile)}`,
        `Distance:   ${formatDistance(routingResponse.route.distance)}`,
        `Duration:   ${formatDuration(routingResponse.route.time)}`,
        // The Routing API computes alternatives only for a route without stops.
        ...(routingParams.number_of_routes > 1 && !routingResponse.alternatives?.length
          ? [
              `Alternatives: none${
                routingParams.intermediate_waypoints.length > 0 ? ' (not computed for a route with stops)' : ' found'
              }`,
            ]
          : []),
      ].join('\n');
      // The alternatives asked for with `number_of_routes`, drawn under the main route in their own colors. An
      // alternative without geometry is left out of the map; `details` still lists it.
      const alternatives: RouteOverlay[] = (routingResponse.alternatives ?? [])
        .map((alternative, i) => ({
          coordinates: toCoordPairs(alternative.points?.coordinates ?? []),
          // The main route keeps the first palette color; each alternative takes the next one.
          color: OVERLAY_PALETTE[(i + 1) % OVERLAY_PALETTE.length],
          label: `Alternative ${i + 1}`,
          info: [
            `Distance:   ${formatDistance(alternative.distance)}`,
            `Duration:   ${formatDuration(alternative.time)}`,
          ].join('\n'),
          alternative: true,
        }))
        .filter((alternative) => alternative.coordinates.length > 0);
      return {
        ...overlay,
        ...(alternatives.length > 0 && {
          routes: [
            { coordinates: overlay.routeCoordinates as number[][], label: routeLabel, info: routeInfo },
            ...alternatives,
          ],
        }),
        routeInfo,
        details: buildRouteInstructionsSummary(
          routingResponse.route,
          enrichedWaypoints,
          routingResponse.alternatives,
          undefined,
          routingParams.route_format
        ),
      };
    }

    case InteractiveMapDisplayType.enum.isochrone: {
      const isoParams = parameters as IsochroneParameters;
      // The isochrone computation and the departure lookup are independent - run them concurrently.
      const [isoResult, departure]: [IsochroneResults | ErrorResponse, WaypointResponse | ErrorResponse] =
        await Promise.all([getIsochroneContent(isoParams), getLocation(isoParams.departure)]);
      if (isErrorResponse(isoResult)) return isoResult;
      // Largest range first, so each smaller area is drawn on top of the larger ones.
      const drawable = isoResult.isochrones
        .filter((iso: IsochroneResponse) => (iso.points?.coordinates?.length ?? 0) > 0)
        .sort((a, b) => b.distance - a.distance);
      if (drawable.length === 0) {
        return createErrorResponse('Isochrone geometry is not available.', 502);
      }
      const isoCoords = toCoordPairs(drawable[0].points.coordinates);
      const enrichedDeparture = !isErrorResponse(departure) ? await enrichWaypointIfCoordsOnly(departure) : departure;
      const markers: InteractiveMapOverlayData['markers'] = isErrorResponse(enrichedDeparture)
        ? []
        : [
            {
              coordinates: enrichedDeparture.coordinates,
              label: formatWaypointLabel(enrichedDeparture),
              color: '#7B1FA2',
            },
          ];
      // isoCoords is guaranteed non-empty by the geometry guard above.
      const center = !isErrorResponse(enrichedDeparture) ? enrichedDeparture.coordinates : isoCoords[0];
      const isoDepartureName = !isErrorResponse(enrichedDeparture) ? shortWaypointName(enrichedDeparture) : '';
      const isoType = isochroneRoutingType(isoParams);
      // Ranges in the order they were requested (the API keeps that order).
      const ranges = isoResult.isochrones.map((iso) => formatIsochroneRange(iso.distance, isoType));
      const routeInfo = [
        `Transport:  ${isoParams.transport}`,
        `Type:       ${isoType}`,
        `${ranges.length > 1 ? 'Ranges:     ' : 'Range:      '}${ranges.join(', ')}`,
        ...(isoResult.note ? [`Note:       ${isoResult.note}`] : []),
      ].join('\n');
      const displayLabel = isoDepartureName ? `Isochrone ${isoDepartureName}` : 'Isochrone';
      // One area keeps the single-overlay field; several are drawn as separate, colored areas.
      const shapes: Pick<InteractiveMapOverlayData, 'isochroneCoordinates' | 'isochrones'> =
        drawable.length === 1
          ? { isochroneCoordinates: isoCoords }
          : {
              isochrones: drawable.map((iso, i) => ({
                coordinates: toCoordPairs(iso.points.coordinates),
                color: OVERLAY_PALETTE[i % OVERLAY_PALETTE.length],
                label: `${displayLabel}: ${formatIsochroneRange(iso.distance, isoType)}`,
              })),
            };
      return {
        center,
        zoom: 10,
        ...shapes,
        markers,
        displayLabel,
        routeInfo,
        details: isoResult,
      };
    }

    case InteractiveMapDisplayType.enum.round_trip: {
      const routingResponse: RoutingResult | ErrorResponse = await getRoundTripApiResponse(
        parameters as RoundTripParameters
      );
      if (isErrorResponse(routingResponse)) return routingResponse;
      const enrichedRoundTripWaypoints = await Promise.all(routingResponse.waypoints.map(enrichWaypointIfCoordsOnly));
      const roundTripParams = parameters as RoundTripParameters;
      // A round trip always has a departure waypoint (index 0).
      const roundTripDeparture = shortWaypointName(enrichedRoundTripWaypoints[0]);
      const overlay = toRouteOverlay(
        { ...routingResponse, waypoints: enrichedRoundTripWaypoints },
        (coords, wps) => [{ coordinates: coords[0], label: formatWaypointLabel(wps[0]), color: '#4CAF50' }],
        `Round Trip ${roundTripDeparture}`
      );
      if (isErrorResponse(overlay)) return overlay;
      return {
        ...overlay,
        routeInfo: [
          `Transport:  ${roundTripParams.transport}`,
          `Type:       ${sanitizeRoutingType(roundTripParams.type, roundTripParams.transport, roundTripParams.vehicle?.profile ?? roundTripParams.profile)}`,
          `Distance:   ${formatDistance(routingResponse.route.distance)}`,
          `Duration:   ${formatDuration(routingResponse.route.time)}`,
        ].join('\n'),
        details: buildRouteInstructionsSummary(routingResponse.route, enrichedRoundTripWaypoints),
      };
    }

    case InteractiveMapDisplayType.enum.search_results: {
      const results: WaypointResponse[] | ErrorResponse = await getSearchContent(parameters as SearchParameters);
      if (isErrorResponse(results)) return results;
      const markers = results.map((wp) => ({
        coordinates: wp.coordinates,
        label: wp.name || formatWaypointLabel(wp),
        secondary: formatSearchResultDetails(wp),
        color: '#1E88E5',
      }));
      return { center: results[0]?.coordinates ?? [0, 0], zoom, markers, displayLabel: `${results.length} result(s)` };
    }

    case InteractiveMapDisplayType.enum.geofence: {
      const geoResult = await getGeofenceAreas(parameters as GetGeofencesParameters);
      if (isErrorResponse(geoResult)) return geoResult;
      // Only GeofenceFeature entries carry geometry; proximity results do not.
      const features = (geoResult as Array<GeofenceFeature | GeofenceProximityAreas>).filter(
        (r): r is GeofenceFeature => 'type_geofence' in r
      );
      const geofences: NonNullable<InteractiveMapOverlayData['geofences']> = [];
      const allCoords: [number, number][] = [];
      for (const f of features) {
        const ring = geofenceToRing(f);
        if (!ring) continue;
        // Give every geofence shape its own color from the palette.
        const color = OVERLAY_PALETTE[geofences.length % OVERLAY_PALETTE.length];
        geofences.push({ coordinates: ring, color, label: f.name || `Geofence ${f.id}`, info: geofenceInfo(f) });
        ring.forEach((c) => allCoords.push([c[0], c[1]]));
      }
      if (geofences.length === 0) {
        return createErrorResponse(
          'No renderable geofence geometry was returned (proximity queries return no geometry).',
          502
        );
      }
      return {
        center: safeCenter(allCoords),
        zoom,
        geofences,
        markers: [],
        displayLabel: `${geofences.length} geofence${geofences.length > 1 ? 's' : ''}`,
      };
    }

    case InteractiveMapDisplayType.enum.path: {
      const params = parameters as PathDisplayParameters;
      // Raw, user-supplied polyline: draw the coordinates as-is (no routing/API call).
      // Reuses the route-line pipeline via `routeCoordinates`, so it auto-fits to the
      // path bounds and, on multi-overlay maps, is merged into `routes` with a palette color.
      const coords = params.coordinates.map((c) => [c[0], c[1]] as [number, number]);
      const pathLabel = params.label || 'Path';
      // Mark the endpoints so the direction of travel is clear: origin green, destination
      // red - matching the routing overlay's start/end marker colors.
      const origin = coords[0];
      const destination = coords[coords.length - 1];
      const markers: InteractiveMapOverlayData['markers'] = [
        { coordinates: origin, label: `${pathLabel} · Origin`, color: '#4CAF50' },
        { coordinates: destination, label: `${pathLabel} · Destination`, color: '#e53935' },
      ];
      return {
        center: safeCenter(coords),
        zoom: 10,
        routeCoordinates: coords,
        markers,
        displayLabel: pathLabel,
      };
    }

    default:
      return createErrorResponse(`Unknown display_type: ${display_type}`, 400);
  }
}

/**
 * Computes a safe map center from all overlay coordinates.
 *
 * Uses the bounding-box midpoint (more representative for multi-overlay maps than
 * a single plucked coordinate) and clamps to valid lon/lat ranges so the value can
 * never make MapLibre's `new Map()` throw "Invalid LngLat" - which would otherwise
 * leave the widget stuck on its loading overlay.
 */
const safeCenter = (coords: [number, number][]): [number, number] => {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of coords) {
    if (typeof lon === 'number' && Number.isFinite(lon)) {
      minLon = Math.min(minLon, lon);
      maxLon = Math.max(maxLon, lon);
    }
    if (typeof lat === 'number' && Number.isFinite(lat)) {
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
    }
  }
  if (!Number.isFinite(minLon) || !Number.isFinite(minLat)) return [0, 0];
  const lon = (minLon + maxLon) / 2;
  const lat = (minLat + maxLat) / 2;
  return [Math.max(-180, Math.min(180, lon)), Math.max(-90, Math.min(90, lat))];
};

/**
 * Predefined, visually-distinct colors cycled through so that each route (or
 * isochrone) on a multi-overlay map gets its own color.
 */
const OVERLAY_PALETTE = [
  '#3d9bff',
  '#34d399',
  '#f59e0b',
  '#e53935',
  '#a855f7',
  '#ec4899',
  '#14b8a6',
  '#f97316',
  '#8b5cf6',
  '#22c55e',
];

/**
 * Resolves several overlays (each with its own `display_type`) and merges them into
 * the multi-overlay arrays (routes / isochrones / markers) so they render together on
 * one map. Each route/isochrone is assigned a distinct color from {@link OVERLAY_PALETTE}.
 *
 * Entries that fail to resolve are skipped so one bad input does not blank the whole
 * map; if every entry fails, an error is returned.
 */
async function resolveMultiOverlay(
  items: OverlayParameters[],
  zoom: number
): Promise<InteractiveMapOverlayData | ErrorResponse> {
  const resolved = await Promise.all(
    items.map((item) => resolveSingleOverlay(item.display_type, item.parameters, zoom))
  );

  const routes: NonNullable<InteractiveMapOverlayData['routes']> = [];
  const isochrones: NonNullable<InteractiveMapOverlayData['isochrones']> = [];
  const geofences: NonNullable<InteractiveMapOverlayData['geofences']> = [];
  const markers: NonNullable<InteractiveMapOverlayData['markers']> = [];
  const infos: string[] = [];
  const allCoords: [number, number][] = [];
  const details: (RoutingResponse | IsochroneResults)[] = [];
  const skipped: string[] = [];
  let resolvedCount = 0;

  // Every drawn shape (route line, isochrone polygon, geofence polygon) gets its own
  // color from the palette so no two shapes on the map share a color.
  let colorIndex = 0;
  const nextColor = (): string => OVERLAY_PALETTE[colorIndex++ % OVERLAY_PALETTE.length];

  resolved.forEach((sub, i) => {
    if (isErrorResponse(sub)) {
      // Reported in the result, so the user hears which overlay is missing and why.
      skipped.push(`Overlay ${i + 1} (${items[i].display_type}): ${sub.error}`);
      return;
    }
    resolvedCount += 1;
    // A single overlay carries at most one details object (the array form is this merge's own).
    if (sub.details) details.push(sub.details as RoutingResponse | IsochroneResults);
    // `||` (not `??`) so an empty-string label also falls back to a numbered one.
    const label = sub.displayLabel || `Overlay ${i + 1}`;
    // Markers inherit the color of their entry's first shape (so a route's pins match
    // its line); entries with no shape (location/search) keep their own marker colors.
    let entryColor: string | undefined;

    if (sub.routeCoordinates && sub.routeCoordinates.length > 0) {
      const color = nextColor();
      entryColor = entryColor ?? color;
      routes.push({ coordinates: sub.routeCoordinates, color, label, info: sub.routeInfo });
      sub.routeCoordinates.forEach((c) => allCoords.push([c[0], c[1]]));
      // Each alternative gets its own color; its label names the route it belongs to.
      sub.routes
        ?.filter((route) => route.alternative)
        .forEach((route) => {
          routes.push({ ...route, color: nextColor(), label: `${label} - ${route.label}` });
          route.coordinates.forEach((c) => allCoords.push([c[0], c[1]]));
        });
    }
    if (sub.isochroneCoordinates && sub.isochroneCoordinates.length > 0) {
      const color = nextColor();
      entryColor = entryColor ?? color;
      isochrones.push({ coordinates: sub.isochroneCoordinates, color, label, info: sub.routeInfo });
      sub.isochroneCoordinates.forEach((c) => allCoords.push([c[0], c[1]]));
    }
    // An isochrone entry with several ranges: one area per range, each in its own color.
    // The entry's summary is attached to its first (largest) area only, so it is listed once.
    sub.isochrones?.forEach((iso, k) => {
      const color = nextColor();
      entryColor = entryColor ?? color;
      isochrones.push({ ...iso, color, ...(k === 0 && { info: sub.routeInfo }) });
      iso.coordinates.forEach((c) => allCoords.push([c[0], c[1]]));
    });
    if (sub.geofences && sub.geofences.length > 0) {
      sub.geofences.forEach((g) => {
        const color = nextColor();
        entryColor = entryColor ?? color;
        geofences.push({ ...g, color });
        g.coordinates.forEach((c) => allCoords.push([c[0], c[1]]));
        // Geofence overlays always carry a label + info (set in resolveSingleOverlay).
        infos.push(`▸ ${g.label}\n${g.info}`);
      });
    }
    if (sub.markers && sub.markers.length > 0) {
      sub.markers.forEach((m) => {
        // Skip malformed markers so one bad coordinate can't crash the whole merge.
        if (!Array.isArray(m.coordinates) || m.coordinates.length < 2) return;
        markers.push(entryColor ? { ...m, color: entryColor } : m);
        allCoords.push([m.coordinates[0], m.coordinates[1]]);
      });
    }
    if (sub.routeInfo) infos.push(`▸ ${label}\n${sub.routeInfo}`);
  });

  if (resolvedCount === 0) {
    return createErrorResponse(`None of the map overlays could be resolved. ${skipped.join('; ')}`, 502);
  }

  const summary: string[] = [];
  const mainRoutes = routes.filter((route) => !route.alternative).length;
  const alternativeRoutes = routes.length - mainRoutes;
  if (mainRoutes > 0) {
    summary.push(
      `${mainRoutes} route${mainRoutes > 1 ? 's' : ''}` +
        (alternativeRoutes > 0 ? ` (+${alternativeRoutes} alternative${alternativeRoutes > 1 ? 's' : ''})` : '')
    );
  }
  if (isochrones.length > 0) summary.push(`${isochrones.length} isochrone${isochrones.length > 1 ? 's' : ''}`);
  if (geofences.length > 0) summary.push(`${geofences.length} geofence${geofences.length > 1 ? 's' : ''}`);
  if (markers.length > 0) summary.push(`${markers.length} marker${markers.length > 1 ? 's' : ''}`);

  return {
    center: safeCenter(allCoords),
    zoom: 10,
    routes,
    isochrones,
    geofences,
    markers,
    displayLabel: summary.length > 0 ? summary.join(', ') : 'Map overlays',
    routeInfo: infos.length > 0 ? infos.join('\n\n') : undefined,
    ...(details.length > 0 && { details }),
    ...(skipped.length > 0 && { skipped }),
  };
}
