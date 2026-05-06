import { getLocation, getSearchContent } from './search.js';
import { getRoutingApiResponse } from './routing.js';
import { getIsochroneContent } from './isochrone.js';
import { getRoundTripApiResponse } from './round-trip.js';
import { getReverseGeocodeContent } from './reverse-geocode.js';
import type { RoutingParameters, RoutingResult } from '../schemas/routing-parameters.js';
import type { IsochroneParameters, IsochroneResponse } from '../schemas/isochrone-parameters.js';
import type { RoundTripParameters } from '../schemas/round-trip-parameters.js';
import type { SearchParameters } from '../schemas/search-parameters.js';
import { createErrorResponse } from '../utils/requests.js';
import type { InteractiveMapParameters, LocationDisplayParameters } from '../schemas/interactive-map-parameters.js';
import type { InteractiveMapOverlayData } from '../apps/interactive-map-html.js';
import type { ErrorResponse } from '../types/index.js';
import { isErrorResponse } from '../types/index.js';
import type { WaypointResponse } from '../schemas/waypoints-parameters.js';
import { InteractiveMapDisplayType } from '../types/enums.js';

/**
 * Builds a human-readable popup label from all available WaypointResponse fields.
 */
const formatWaypointLabel = (wp: WaypointResponse): string => {
  const parts: string[] = [wp.name];
  if (wp.native_name && wp.native_name !== wp.name) parts.push(`(${wp.native_name})`);
  if (wp.description) parts.push(wp.description);
  if (wp.address) {
    const addrParts = [wp.address.street_name, wp.address.city, wp.address.country].filter(Boolean);
    if (addrParts.length > 0) parts.push(addrParts.join(', '));
  }
  return parts.join(' · ');
};

/** Maps route point coordinates to [lon, lat] pairs. */
const toCoordPairs = (coords: number[][]): [number, number][] => coords.map((c) => [c[0], c[1]]);

/**
 * Enriches a waypoint with address details via reverse geocoding when it was
 * provided as raw coordinates only (i.e. no resolved name/address).
 */
const enrichWaypointIfCoordsOnly = async (wp: WaypointResponse): Promise<WaypointResponse> => {
  if (wp.name || wp.address) return wp;
  const [longitude, latitude] = wp.coordinates;
  const result = await getReverseGeocodeContent({ coordinates: { longitude, latitude }, limit: 1, locale: 'en' });
  if (isErrorResponse(result) || result.length === 0) return wp;
  return { ...result[0], coordinates: wp.coordinates };
};

/** Returns the midpoint of a coordinate array, or [0, 0] if empty. */
const midpoint = (coords: [number, number][]): [number, number] =>
  coords.length > 0 ? coords[Math.floor(coords.length / 2)] : [0, 0];

/** Formats a distance in meters to a human-readable string. */
const formatDistance = (m: number): string => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);

/** Formats a duration in seconds to a human-readable string. */
const formatDuration = (s: number): string => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}min` : `${m} min`;
};

/**
 * Builds a route overlay from a RoutingResult.
 * @param buildMarkers - Receives resolved coords + waypoints and returns the marker array.
 */
const toRouteOverlay = (
  result: RoutingResult,
  buildMarkers: (coords: [number, number][], waypoints: WaypointResponse[]) => InteractiveMapOverlayData['markers'],
  displayLabel: string
): InteractiveMapOverlayData | ErrorResponse => {
  if (!result.route.points?.coordinates) return createErrorResponse('Routing coordinates are not available.', 500);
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
 * Resolves overlay data by calling the appropriate service based on display_type.
 * All coordinate resolution and API calls happen here, before HTML generation.
 */
export async function resolveOverlayData(
  input: InteractiveMapParameters
): Promise<InteractiveMapOverlayData | ErrorResponse> {
  const { display_type, zoom, parameters } = input;

  switch (display_type) {
    case InteractiveMapDisplayType.Enum.location: {
      const params = parameters as LocationDisplayParameters;
      const center: WaypointResponse | ErrorResponse = await getLocation(params.referenceLocation);
      if (isErrorResponse(center)) return center;
      const enrichedCenter = await enrichWaypointIfCoordsOnly(center);
      const markers: InteractiveMapOverlayData['markers'] = params.label
        ? [{ coordinates: enrichedCenter.coordinates, label: params.label, color: '#e53935' }]
        : [];
      return { center: enrichedCenter.coordinates, zoom, markers, displayLabel: formatWaypointLabel(enrichedCenter) };
    }

    case InteractiveMapDisplayType.Enum.routing: {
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
      const overlay = toRouteOverlay(
        { ...routingResponse, route: patchedRoute, waypoints: enrichedWaypoints },
        (_, wps) =>
          wps.map((wp, i) => ({
            coordinates: wp.coordinates,
            label: formatWaypointLabel(wp),
            color: i === 0 ? '#4CAF50' : i === lastIdx ? '#e53935' : '#1E88E5',
          })),
        'Route'
      );
      if (isErrorResponse(overlay)) return overlay;
      return {
        ...overlay,
        routeInfo: [
          `Transport:  ${routingParams.transport}`,
          `Type:       ${routingParams.type}`,
          `Distance:   ${formatDistance(routingResponse.route.distance)}`,
          `Duration:   ${formatDuration(routingResponse.route.time)}`,
        ].join('\n'),
      };
    }

    case InteractiveMapDisplayType.Enum.isochrone: {
      const isoParams = parameters as IsochroneParameters;
      const isoResult: IsochroneResponse | ErrorResponse = await getIsochroneContent(isoParams);
      if (isErrorResponse(isoResult)) return isoResult;
      const isoCoords = toCoordPairs(isoResult.points.coordinates);
      const departure: WaypointResponse | ErrorResponse = await getLocation(isoParams.departure);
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
      const center = !isErrorResponse(enrichedDeparture) ? enrichedDeparture.coordinates : (isoCoords[0] ?? [0, 0]);
      const routeInfo = [
        `Transport:  ${isoParams.transport}`,
        `Type:       ${isoParams.type}`,
        `Ranges:     ${isoParams.ranges.join(', ')} ${isoParams.type === 'shortest' ? 'm' : 's'}`,
        `Distance:   ${formatDistance(isoResult.distance)}`,
        `Duration:   ${formatDuration(isoResult.time)}`,
      ].join('\n');
      return { center, zoom: 10, isochroneCoordinates: isoCoords, markers, displayLabel: 'Isochrone', routeInfo };
    }

    case InteractiveMapDisplayType.Enum.round_trip: {
      const routingResponse: RoutingResult | ErrorResponse = await getRoundTripApiResponse(
        parameters as RoundTripParameters
      );
      if (isErrorResponse(routingResponse)) return routingResponse;
      const enrichedRoundTripWaypoints = await Promise.all(routingResponse.waypoints.map(enrichWaypointIfCoordsOnly));
      const roundTripParams = parameters as RoundTripParameters;
      const overlay = toRouteOverlay(
        { ...routingResponse, waypoints: enrichedRoundTripWaypoints },
        (coords, wps) => [{ coordinates: coords[0], label: formatWaypointLabel(wps[0]), color: '#4CAF50' }],
        'Round Trip'
      );
      if (isErrorResponse(overlay)) return overlay;
      return {
        ...overlay,
        routeInfo: [
          `Transport:  ${roundTripParams.transport}`,
          `Type:       ${roundTripParams.type}`,
          `Range:      ${roundTripParams.type === 'shortest' ? formatDistance(roundTripParams.range) : formatDuration(roundTripParams.range)}`,
          `Distance:   ${formatDistance(routingResponse.route.distance)}`,
          `Duration:   ${formatDuration(routingResponse.route.time)}`,
        ].join('\n'),
      };
    }

    case InteractiveMapDisplayType.Enum.search_results: {
      const results: WaypointResponse[] | ErrorResponse = await getSearchContent(parameters as SearchParameters);
      if (isErrorResponse(results)) return results;
      const markers = results.map((wp) => ({
        coordinates: wp.coordinates,
        label: formatWaypointLabel(wp),
        color: '#1E88E5',
      }));
      return { center: results[0]?.coordinates ?? [0, 0], zoom, markers, displayLabel: `${results.length} result(s)` };
    }

    default:
      return createErrorResponse(`Unknown display_type: ${display_type}`, 400);
  }
}
