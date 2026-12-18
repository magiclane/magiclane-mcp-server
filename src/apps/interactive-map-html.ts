/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { config } from '../config/env.js';
import type { InteractiveMapOutput } from '../schemas/interactive-map-parameters.js';
import type { RoutingResponse } from '../schemas/routing-parameters.js';
import type { IsochroneResults } from '../schemas/isochrone-parameters.js';

/** A single route line overlay (one of potentially many on a multi-overlay map) */
export interface RouteOverlay {
  /** Route line coordinates as [lon, lat] pairs */
  coordinates: number[][];
  /** Line color (hex). Defaults to the route blue when omitted. */
  color?: string;
  /** Legend label identifying this route */
  label?: string;
  /** Optional summary info shown in the info panel */
  info?: string;
  /**
   * An alternative to the route before it: drawn in its own color under the
   * main routes, so the recommended route stays the one that stands out.
   */
  alternative?: boolean;
}

/** A single isochrone polygon overlay (one of potentially many on a multi-overlay map) */
export interface IsochroneOverlay {
  /** Polygon ring coordinates as [lon, lat] pairs */
  coordinates: number[][];
  /** Fill/border color (hex). Defaults to the isochrone purple when omitted. */
  color?: string;
  /** Legend label identifying this isochrone */
  label?: string;
  /** Optional summary info shown in the info panel */
  info?: string;
}

/** A single geofence polygon overlay (one of potentially many on a multi-overlay map) */
export interface GeofenceOverlay {
  /** Polygon ring coordinates as [lon, lat] pairs (circles/rectangles are polygonized) */
  coordinates: number[][];
  /** Fill/border color (hex). Defaults to the geofence amber when omitted. */
  color?: string;
  /** Legend label identifying this geofence */
  label?: string;
  /** Optional summary info shown in the info panel */
  info?: string;
}

/**
 * Pre-resolved overlay data passed to the HTML template: the tool's structured output
 * (center, zoom, markers, labels) plus the geometry to draw.
 * All API calls and coordinate resolution happen before this function is called.
 *
 * A single overlay populates the legacy `routeCoordinates` / `isochroneCoordinates`
 * / `routeInfo` fields. Several shapes populate the `routes` / `isochrones` /
 * `geofences` arrays so they are drawn together: more than one `overlayParameters`
 * entry, a route with its alternatives, or an isochrone with several ranges.
 * The renderer normalizes the legacy fields into the arrays at runtime, so both
 * shapes flow through the same drawing code.
 */
export interface InteractiveMapOverlayData extends InteractiveMapOutput {
  /** Optional route line coordinates (legacy single-route field) */
  routeCoordinates?: number[][];
  /** Optional isochrone polygon coordinates (legacy single-isochrone field) */
  isochroneCoordinates?: number[][];
  /** Optional multiple route overlays (multi-overlay maps, and a route with its alternatives) */
  routes?: RouteOverlay[];
  /** Optional multiple isochrone overlays (multi-overlay maps) */
  isochrones?: IsochroneOverlay[];
  /** Optional geofence polygon overlays */
  geofences?: GeofenceOverlay[];
  /**
   * Optional structured route/round-trip/isochrone details behind the map.
   * Returned as a JSON text block alongside the interactive map so the model
   * does not need to separately call the route/round-trip/isochrone tools to
   * obtain the numeric data. Not used by the HTML template itself.
   */
  details?: RoutingResponse | IsochroneResults | (RoutingResponse | IsochroneResults)[];
}

/**
 * Inline HTML template for the interactive map MCP App.
 *
 * Renders a MapLibre GL JS map inside a sandboxed iframe using MagicLane
 * vector tiles (MVT format, authenticated via query parameter).
 * Supports multiple simultaneous overlays: route lines, isochrone polygons,
 * geofence polygons, and POI/stop markers - each shape drawn in its own color,
 * with a color-coded "Extra info" panel summarizing them.
 *
 * Communication with the MCP host uses the MCP Apps postMessage protocol
 * (JSON-RPC 2.0 over window.postMessage) without external SDK dependencies.
 *
 * The template is STATIC: it carries no per-call overlay data. A host renders it once
 * (read via the tool's resourceUri), and the resolved overlay data for each call arrives
 * at runtime through the MCP Apps `ui/notifications/tool-result` notification (the tool
 * returns it as structuredContent); the widget then draws it client-side via
 * applyOverlayData(). Keeping the resource static makes resources/read deterministic
 * (never empty, never stale) and correct under the stateless HTTP transport, where the
 * read happens in a different request than the tool call.
 *
 * Hosts differ in how they hand the result to the widget, so the data has a second path: the
 * overlay of the latest call may be passed here and is then embedded as the widget's initial
 * state. A host that reads the resource when it shows the call (and delivers no tool result, or
 * delivers it before the widget listens) still draws the map; a tool result that does arrive
 * replaces the embedded state.
 *
 * @param initialOverlay Overlay data of the latest call to embed, or null/omitted for none
 * @returns Complete HTML string for the interactive map app
 */
export function getInteractiveMapTemplate(initialOverlay?: Record<string, unknown> | null): string {
  // '<' and '>' are escaped so that externally-sourced text (place names, labels) can never
  // close the inline <script>; U+2028/9 are line terminators in JS but not in JSON.
  const initialOverlayJson = JSON.stringify(initialOverlay ?? null)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" data-ml="1" />
  <title data-ml="1">MagicLane Interactive Map</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" data-ml="1">
  <link href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" rel="stylesheet" integrity="sha384-MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V" crossorigin="anonymous" data-ml="1" />
  <style data-ml="1">
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');

    *, *::before, *::after { box-sizing: border-box; }

    :root {
      --panel-bg: rgba(10, 14, 22, 0.78);
      --panel-bg-solid: rgb(14, 18, 28);
      --panel-border: rgba(255, 255, 255, 0.09);
      --panel-border-accent: rgba(61, 155, 255, 0.35);
      --panel-text: #dde5ef;
      --panel-muted: #6e84a0;
      --accent: #3d9bff;
      --accent2: #a855f7;
      --accent-glow: rgba(61, 155, 255, 0.22);
      --success: #34d399;
      --warning: #f59e0b;
      --shadow-sm: 0 2px 10px rgba(0,0,0,0.40);
      --shadow-md: 0 6px 28px rgba(0,0,0,0.55);
      --shadow-glow: 0 0 0 3px var(--accent-glow);
      --radius-pill: 999px;
      --radius-card: 14px;
      --radius-btn: 12px;
      --transition: 160ms cubic-bezier(0.4,0,0.2,1);
      --gradient: var(--accent2);
    }

    html, body {
      height: 100%;
      margin: 0;
      padding: 0;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      overflow: hidden;
    }

    #map { width: 100%; height: 100%; }

    /* Subtle vignette around viewport for depth */
    #vignette {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 5;
      box-shadow: inset 0 0 140px rgba(0, 0, 0, 0.18);
    }

    /* ── Loading overlay ────────────────────────────────────────────── */
    #map-loader {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(155deg, #0d1421 0%, #111827 100%);
      z-index: 100;
      transition: opacity 0.5s ease, visibility 0.5s ease;
    }
    #map-loader.hidden { opacity: 0; visibility: hidden; }
    .loader-content {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 18px;
    }
    .loader-logo {
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .loader-logo svg {
      width: 160px;
      height: auto;
    }
    .loader-spinner {
      width: 36px;
      height: 36px;
      border: 3px solid rgba(168,85,247,0.15);
      border-top-color: var(--accent2);
      border-right-color: rgba(168,85,247,0.5);
      border-radius: 50%;
      animation: spin 0.85s linear infinite;
    }

    /* ── Top toolbar (zoom + compass + style toggle + fit) ─────────── */
    #toolbar-top-left {
      position: absolute;
      top: 14px;
      left: 14px;
      display: flex;
      align-items: center;
      gap: 8px;
      z-index: 10;
      animation: fadeIn 0.4s ease 0.6s both;
    }

    .pill {
      background: var(--panel-bg);
      color: var(--panel-text);
      border-radius: var(--radius-pill);
      border: 1px solid var(--panel-border);
      box-shadow: var(--shadow-sm);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      padding: 6px 13px 6px 10px;
      font-size: 12px;
      font-weight: 500;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.02em;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    #zoom-info { pointer-events: none; }
    #zoom-info::before {
      content: '';
      width: 7px;
      height: 7px;
      background: var(--accent2);
      border-radius: 50%;
      flex-shrink: 0;
    }

    /* Top-right control cluster */
    #toolbar-top-right {
      position: absolute;
      top: 14px;
      right: 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      z-index: 10;
      animation: fadeIn 0.4s ease 0.6s both;
    }

    .ctl-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      background: var(--panel-bg);
      color: var(--panel-text);
      border: 1px solid var(--panel-border);
      border-radius: var(--radius-btn);
      cursor: pointer;
      box-shadow: var(--shadow-sm);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      line-height: 1;
      transition:
        background var(--transition),
        border-color var(--transition),
        transform var(--transition),
        box-shadow var(--transition),
        color var(--transition);
    }
    .ctl-btn:hover {
      background: rgba(61, 155, 255, 0.18);
      border-color: var(--panel-border-accent);
      transform: translateY(-1px);
      box-shadow: var(--shadow-glow), var(--shadow-sm);
    }
    .ctl-btn:active { transform: scale(0.94); }
    .ctl-btn svg { width: 18px; height: 18px; stroke: currentColor; fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .ctl-btn.is-active { color: var(--accent); border-color: var(--panel-border-accent); }

    /* Info button - shown when routeInfo provided */
    #info-btn { display: none; }

    /* Results button - shown when markers exist */
    #results-btn { display: none; position: relative; }
    .result-count {
      position: absolute;
      top: -4px;
      right: -4px;
      background: var(--accent2);
      color: #fff;
      font-size: 9px;
      font-weight: 700;
      min-width: 16px;
      height: 16px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0 4px;
      line-height: 1;
    }

    /* ── Info panel ────────────────────────────────────────────────── */
    #info-panel {
      display: none;
      position: absolute;
      top: 62px;
      right: 62px;
      background: var(--panel-bg);
      color: var(--panel-text);
      padding: 0;
      font-size: 13px;
      line-height: 1.65;
      border-radius: var(--radius-card);
      border: 1px solid var(--panel-border);
      box-shadow: var(--shadow-md);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      z-index: 10;
      white-space: pre-wrap;
      max-width: 320px;
      min-width: 220px;
      max-height: 60vh;
      overflow: hidden;
      animation: slideDown 160ms cubic-bezier(0.4,0,0.2,1) forwards;
    }
    #info-panel::before {
      content: '';
      display: block;
      height: 3px;
      background: var(--accent2);
    }
    #info-panel-header {
      padding: 11px 16px 9px;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--panel-muted);
      border-bottom: 1px solid var(--panel-border);
    }
    #info-panel-body {
      padding: 13px 16px 15px;
      overflow-y: auto;
      max-height: calc(60vh - 42px);
    }
    .info-section { padding: 8px 0; border-bottom: 1px solid var(--panel-border); }
    .info-section:first-child { padding-top: 0; }
    .info-section:last-child { border-bottom: none; padding-bottom: 0; }
    .info-section-title {
      font-weight: 600;
      margin-bottom: 4px;
      display: flex;
      align-items: baseline;
      gap: 6px;
    }
    .info-bullet { font-size: 13px; line-height: 1; }
    .info-section-body { white-space: pre-wrap; color: var(--panel-text); font-variant-numeric: tabular-nums; }

    /* ── Results panel ─────────────────────────────────────────────── */
    #results-panel {
      display: none;
      position: absolute;
      top: 62px;
      right: 62px;
      background: var(--panel-bg);
      color: var(--panel-text);
      padding: 0;
      font-size: 13px;
      line-height: 1.5;
      border-radius: var(--radius-card);
      border: 1px solid var(--panel-border);
      box-shadow: var(--shadow-md);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      z-index: 10;
      max-width: 320px;
      min-width: 240px;
      max-height: 60vh;
      overflow: hidden;
      animation: slideDown 160ms cubic-bezier(0.4,0,0.2,1) forwards;
    }
    #results-panel::before {
      content: '';
      display: block;
      height: 3px;
      background: var(--accent2);
    }
    #results-panel-header {
      padding: 11px 16px 9px;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--panel-muted);
      border-bottom: 1px solid var(--panel-border);
    }
    #results-panel-list {
      overflow-y: auto;
      max-height: calc(60vh - 42px);
    }
    .result-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 16px;
      cursor: pointer;
      border-bottom: 1px solid var(--panel-border);
      transition: background var(--transition);
    }
    .result-item:last-child { border-bottom: none; }
    .result-item:hover { background: rgba(61, 155, 255, 0.1); }
    .result-item.is-selected {
      background: rgba(168, 85, 247, 0.15);
      border-left: 3px solid var(--accent2);
      padding-left: 13px;
    }
    .result-item-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      flex-shrink: 0;
      box-shadow: 0 0 0 2px rgba(255,255,255,0.1);
    }
    .result-item-text {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .result-item-label {
      font-size: 12.5px;
      font-weight: 500;
      line-height: 1.35;
    }
    .result-item-sub {
      font-size: 11px;
      color: var(--panel-muted);
      line-height: 1.35;
    }
    .result-item-index {
      font-size: 10px;
      font-weight: 600;
      color: var(--panel-muted);
      flex-shrink: 0;
    }

    /* Highlighted marker pulse ring */
    .marker-highlight-ring {
      position: absolute;
      width: 40px;
      height: 40px;
      border-radius: 50%;
      border: 3px solid var(--accent2);
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      animation: markerPulse 1.2s ease-out infinite;
      pointer-events: none;
    }
    @keyframes markerPulse {
      0%   { transform: translate(-50%, -50%) scale(0.8); opacity: 1; }
      100% { transform: translate(-50%, -50%) scale(2.2); opacity: 0; }
    }

    /* ── Legend (shows when overlays present) ───────────────────────── */
    #legend {
      display: none;
      position: absolute;
      bottom: 44px;
      left: 14px;
      background: var(--panel-bg);
      color: var(--panel-text);
      border: 1px solid var(--panel-border);
      border-radius: var(--radius-card);
      padding: 10px 13px;
      box-shadow: var(--shadow-sm);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      font-size: 11px;
      z-index: 10;
      animation: fadeIn 0.4s ease 0.8s both;
      max-width: 220px;
    }
    .legend-row { display: flex; align-items: center; gap: 8px; padding: 3px 0; }
    .legend-swatch { width: 14px; height: 14px; border-radius: 3px; flex-shrink: 0; box-shadow: 0 0 0 1px rgba(255,255,255,0.1); }
    .legend-swatch.line { height: 3px; border-radius: 2px; }
    .legend-text { color: var(--panel-text); font-weight: 500; }

    /* ── Branding badge ────────────────────────────────────────────── */
    #ml-badge {
      position: absolute;
      bottom: 11px;
      left: 50%;
      transform: translateX(-50%);
      background: var(--panel-bg);
      padding: 6px 14px;
      border-radius: var(--radius-pill);
      border: 1px solid var(--panel-border);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      pointer-events: none;
      z-index: 10;
      display: flex;
      align-items: center;
      animation: fadeIn 0.5s ease 1s both;
    }
    #ml-badge svg { height: 14px; width: auto; display: block; }

    /* ── Tooltip used for ctl-btn hover ────────────────────────────── */
    .ctl-btn[data-tip] { position: relative; }
    .ctl-btn[data-tip]::after {
      content: attr(data-tip);
      position: absolute;
      right: calc(100% + 8px);
      top: 50%;
      transform: translateY(-50%);
      background: var(--panel-bg-solid);
      color: var(--panel-text);
      font-size: 11px;
      font-weight: 500;
      padding: 4px 9px;
      border-radius: 6px;
      white-space: nowrap;
      opacity: 0;
      pointer-events: none;
      transition: opacity 140ms ease;
      border: 1px solid var(--panel-border);
    }
    .ctl-btn[data-tip]:hover::after { opacity: 1; }
    /* Buttons on the left edge show their tooltip to the right, inside the map. */
    #toolbar-top-left .ctl-btn[data-tip]::after { right: auto; left: calc(100% + 8px); }

    /* ── Short frames (a host that keeps the widget under 300 px, e.g. 150 px in Claude) ──
       The legend would cover the zoom badge and the download button, and the right-hand
       column would run into the zoom controls: hide the legend and scale bar, and lay the
       right-hand buttons out in a row beside the zoom controls. CSS only. */
    @media (max-height: 300px) {
      #toolbar-top-right { flex-direction: row; right: 62px; }
      #legend { display: none !important; }
      .maplibregl-ctrl-scale { display: none !important; }
    }

    /* ── MapLibre popup overrides ──────────────────────────────────── */
    .maplibregl-popup-content {
      background: var(--panel-bg-solid) !important;
      color: var(--panel-text) !important;
      font-family: 'Inter', sans-serif !important;
      font-size: 13px !important;
      font-weight: 500 !important;
      border-radius: 10px !important;
      border: 1px solid var(--panel-border-accent) !important;
      box-shadow: var(--shadow-md) !important;
      padding: 8px 13px !important;
      max-width: 220px !important;
    }
    .maplibregl-popup-tip {
      border-top-color: var(--panel-bg-solid) !important;
    }
    .maplibregl-popup-close-button {
      color: var(--panel-muted) !important;
      font-size: 16px !important;
      padding: 4px 8px !important;
    }
    .maplibregl-popup-close-button:hover { color: var(--panel-text) !important; }

    /* ── MapLibre control overrides ────────────────────────────────── */
    .maplibregl-ctrl-group {
      border-radius: 12px !important;
      border: 1px solid var(--panel-border) !important;
      box-shadow: var(--shadow-sm) !important;
      overflow: hidden;
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      background: var(--panel-bg) !important;
    }
    .maplibregl-ctrl-group button {
      background: transparent !important;
      color: var(--panel-text) !important;
      border-bottom: 1px solid var(--panel-border) !important;
      width: 32px !important;
      height: 32px !important;
      transition: background var(--transition);
    }
    .maplibregl-ctrl-group button:last-child { border-bottom: none !important; }
    .maplibregl-ctrl-group button:hover { background: rgba(61,155,255,0.14) !important; }
    .maplibregl-ctrl-group button span { filter: invert(1) brightness(1.3) !important; }
    .maplibregl-ctrl-attrib {
      background: var(--panel-bg) !important;
      border-radius: 8px !important;
      font-size: 9.5px !important;
      color: var(--panel-muted) !important;
      border: 1px solid var(--panel-border) !important;
      backdrop-filter: blur(8px);
    }
    .maplibregl-ctrl-attrib a { color: var(--accent) !important; text-decoration: none; }
    .maplibregl-ctrl-attrib a:hover { text-decoration: underline; }
    .maplibregl-ctrl-scale {
      background: var(--panel-bg) !important;
      color: var(--panel-text) !important;
      border-color: var(--panel-border) !important;
      border-top: 0 !important;
      border-radius: 8px !important;
      padding: 2px 8px !important;
      font-size: 10.5px !important;
      font-weight: 500 !important;
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
    }

    /* MapLibre marker label tweak */
    .ml-marker-label {
      color: #fff;
      background: rgba(0,0,0,0.65);
      padding: 2px 6px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 500;
      transform: translateY(-32px);
      pointer-events: none;
      white-space: nowrap;
    }

    /* ── Animations ─────────────────────────────────────────────────── */
    @keyframes slideDown {
      from { opacity: 0; transform: translateY(-8px) scale(0.98); }
      to   { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes fadeIn {
      from { opacity: 0; }
      to   { opacity: 1; }
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50%       { opacity: 0.5; transform: scale(0.7); }
    }
    @keyframes dashFlow {
      to { stroke-dashoffset: -20; }
    }
  </style>
</head>
<body>

<div id="map-loader">
  <div class="loader-content">
    <div class="loader-spinner"></div>
    <div class="loader-logo"><svg viewBox="0 0 184 29" xmlns="http://www.w3.org/2000/svg" style="fill-rule:evenodd;clip-rule:evenodd;stroke-linejoin:round;stroke-miterlimit:2;"><g><g><path d="M103.514,5.924C103.514,4.525 104.712,3.349 106.16,3.349C107.597,3.349 108.806,4.525 108.806,5.924C108.806,7.323 107.597,8.499 106.16,8.499C104.723,8.499 103.514,7.323 103.514,5.924Z" style="fill:#fff;fill-rule:nonzero;"/><path d="M62.185,9.003C63.807,9.003 65.172,9.578 66.122,10.583L66.129,10.583C67.079,11.589 67.604,13.025 67.604,14.739L67.604,23.166L63.132,23.166L63.132,15.089C63.113,13.787 62.541,13.041 61.297,13.033C60.006,13.052 59.324,13.859 59.297,15.394L59.297,23.177L54.825,23.177L54.825,15.394C54.807,13.859 54.115,13.041 52.825,13.033C51.58,13.043 51.008,13.787 50.99,15.089L50.99,23.166L46.518,23.166L46.518,14.739C46.518,13.025 47.043,11.589 47.993,10.583C48.933,9.568 50.298,9.003 51.929,9.003C53.821,8.995 56.219,9.65 57.057,10.655C57.897,9.65 60.304,9.003 62.185,9.003Z" style="fill:#fff;fill-rule:nonzero;"/><path d="M79.963,22.136C79.03,23.024 77.711,23.553 75.997,23.553L75.997,23.552C72.272,23.552 69.22,20.375 69.22,16.282C69.229,12.189 72.272,9.012 75.997,9.012C77.713,9.012 79.032,9.541 79.963,10.429L79.963,9.389L84.435,9.389L84.435,23.177L79.963,23.177L79.963,22.136ZM73.692,16.284C73.701,18.232 74.992,19.408 76.827,19.417C78.662,19.407 79.953,18.23 79.961,16.284C79.953,14.335 78.662,13.159 76.827,13.15C74.992,13.16 73.701,14.337 73.692,16.284Z" style="fill:#fff;"/><path d="M99.078,27.387C100.479,26.32 101.411,24.649 101.411,22.342L101.411,9.38L97.049,9.38L97.049,10.511C96.118,9.56 94.826,9.003 93.167,9.003C89.146,9.003 86.204,12.207 86.196,16.005C86.196,19.802 89.138,22.997 93.167,23.007C94.837,23.007 96.128,22.451 97.049,21.499L97.049,22.344C97.03,24.183 95.961,25.055 94.079,25.073C92.3,25.065 91.58,24.364 91.064,23.458L90.99,23.324L87.172,25.469L87.246,25.603C88.556,27.873 91.026,28.942 93.95,28.942C95.822,28.942 97.686,28.458 99.087,27.389L99.078,27.387ZM93.859,18.984C91.959,18.984 90.668,17.791 90.668,16.014C90.668,14.236 91.967,13.052 93.859,13.043C95.76,13.043 97.05,14.236 97.05,16.014C97.05,17.791 95.751,18.976 93.859,18.984Z" style="fill:#fff;"/><rect x="103.92" y="9.38" width="4.472" height="13.788" style="fill:#fff;fill-rule:nonzero;"/><path d="M184.007,15.987L184.007,17.647L184.01,17.647L183.991,17.656L173.93,17.656C174.28,18.859 175.441,19.514 176.825,19.514C177.655,19.514 178.402,19.191 178.946,18.68C178.974,18.688 183.879,18.688 183.879,18.688L183.843,18.859C183.501,20.295 182.643,21.479 181.427,22.287C180.21,23.103 178.65,23.552 176.889,23.552C174.565,23.552 172.61,22.798 171.245,21.506C169.88,20.214 169.097,18.373 169.097,16.273C169.097,14.174 169.863,12.36 171.19,11.068C172.517,9.776 174.426,9.022 176.695,9.022C178.771,9.022 180.595,9.712 181.905,10.934C183.224,12.155 184.007,13.904 184.007,15.987ZM176.621,13.179C175.338,13.179 174.259,14.022 173.946,15.171L179.296,15.171C178.972,14.023 177.903,13.179 176.621,13.179Z" style="fill:#fff;"/><path d="M123.939,19.991C122.712,22.144 120.306,23.545 117.539,23.545L117.539,23.547C113.243,23.538 110.043,20.37 110.043,16.277C110.052,12.175 113.243,9.007 117.539,9.007C120.288,9.007 122.722,10.406 123.939,12.534L124.013,12.668L120.104,14.876L120.03,14.732C119.586,13.842 118.655,13.305 117.484,13.305C115.77,13.305 114.515,14.489 114.515,16.275C114.515,18.061 115.76,19.246 117.484,19.246C118.657,19.246 119.615,18.708 120.03,17.828L120.104,17.676L124.013,19.857L123.939,19.991Z" style="fill:#fff;fill-rule:nonzero;"/><rect x="129.914" y="3.888" width="4.472" height="19.28" style="fill:#fff;fill-rule:nonzero;"/><path d="M146.919,22.136C145.986,23.024 144.668,23.553 142.953,23.553L142.953,23.552C139.228,23.552 136.176,20.375 136.176,16.282C136.185,12.189 139.228,9.012 142.953,9.012C144.669,9.012 145.988,9.541 146.919,10.429L146.919,9.389L151.391,9.389L151.391,23.177L146.919,23.177L146.919,22.136ZM140.648,16.284C140.657,18.232 141.948,19.408 143.783,19.417C145.618,19.407 146.909,18.23 146.917,16.284C146.909,14.335 145.618,13.159 143.783,13.15C141.948,13.16 140.657,14.337 140.648,16.284Z" style="fill:#fff;"/><path d="M158.371,15.655C158.39,13.797 159.33,13.052 160.788,13.035C162.051,13.053 163.029,13.735 163.038,15.332L163.038,23.168L167.51,23.168L167.51,14.74C167.51,12.891 166.9,11.446 165.924,10.476C164.948,9.506 163.609,9.003 162.172,9.003C160.512,9.003 159.194,9.533 158.373,10.386L158.373,9.38L153.901,9.38L153.901,23.168L158.373,23.168L158.373,15.655L158.371,15.655Z" style="fill:#fff;fill-rule:nonzero;"/></g><g><path d="M19.741,0.303C18.316,0.303 17.16,1.429 17.16,2.816L17.16,26.357C17.16,27.744 18.316,28.87 19.741,28.87C21.167,28.87 22.323,27.744 22.323,26.357L22.323,2.816C22.323,1.429 21.167,0.303 19.741,0.303Z" style="fill:#fff;fill-rule:nonzero;"/><path d="M10.653,4.853C9.228,4.853 8.071,5.979 8.071,7.367L8.071,16.304C8.071,17.542 7.575,18.705 6.677,19.581L1.537,24.579C0.528,25.559 0.526,27.151 1.535,28.133C1.599,28.195 1.664,28.252 1.731,28.305C2.205,28.682 2.783,28.87 3.361,28.87C4.022,28.87 4.682,28.625 5.186,28.134L11.018,22.465C12.448,21.074 13.236,19.224 13.236,17.257L13.236,7.368C13.236,5.981 12.08,4.855 10.655,4.855L10.653,4.853Z" style="fill:#fff;fill-rule:nonzero;"/><path d="M32.978,19.578L38.12,24.577L38.122,24.574C39.13,25.554 39.13,27.146 38.123,28.128C37.619,28.619 36.958,28.865 36.297,28.865C35.636,28.865 34.977,28.619 34.472,28.13L28.641,22.461C27.21,21.071 26.422,19.221 26.422,17.254L26.422,7.365C26.422,5.978 27.579,4.852 29.004,4.852C30.429,4.852 31.586,5.978 31.586,7.365L31.586,16.302C31.586,17.54 32.08,18.703 32.978,19.578Z" style="fill:#fff;fill-rule:nonzero;"/></g></g></svg></div>
  </div>
</div>

<div id="map"></div>
<div id="vignette"></div>

<!-- Top-left: zoom indicator -->
<div id="toolbar-top-left">
  <div id="zoom-info" class="pill">Zoom: --</div>
  <button id="export-btn" class="ctl-btn" data-tip="Download as HTML (contains your API key)" onclick="exportHtml()" aria-label="Download the map as an HTML file. The file contains your Magic Lane API key.">
    <svg viewBox="0 0 24 24"><path d="M12 3v12"></path><polyline points="7 10 12 15 17 10"></polyline><path d="M5 21h14"></path></svg>
  </button>
</div>

<!-- Top-right: action buttons -->
<div id="toolbar-top-right">
  <button id="info-btn" class="ctl-btn" data-tip="Extra info" onclick="toggleInfo()" aria-label="Extra information">
    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
  </button>
  <button id="results-btn" class="ctl-btn" data-tip="Search results" onclick="toggleResults()" aria-label="Search results">
    <svg viewBox="0 0 24 24"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
    <span class="result-count" id="results-count"></span>
  </button>
  <button id="fit-btn" class="ctl-btn" data-tip="Fit to overlays" onclick="fitToOverlays()" aria-label="Fit to overlays" style="display:none">
    <svg viewBox="0 0 24 24"><polyline points="4 8 4 4 8 4"></polyline><polyline points="20 8 20 4 16 4"></polyline><polyline points="4 16 4 20 8 20"></polyline><polyline points="20 16 20 20 16 20"></polyline></svg>
  </button>
  <button id="style-btn" class="ctl-btn" data-tip="Toggle theme" onclick="toggleTheme()" aria-label="Toggle map theme">
    <svg id="style-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"></path></svg>
  </button>
</div>

<div id="info-panel">
  <div id="info-panel-header">Extra info</div>
  <div id="info-panel-body"></div>
</div>

<div id="results-panel">
  <div id="results-panel-header">Search Results</div>
  <div id="results-panel-list"></div>
</div>

<div id="legend"></div>

<div id="ml-badge"><svg viewBox="0 0 184 29" xmlns="http://www.w3.org/2000/svg" style="fill-rule:evenodd;clip-rule:evenodd;stroke-linejoin:round;stroke-miterlimit:2;"><g><path d="M103.514,5.924C103.514,4.525 104.712,3.349 106.16,3.349C107.597,3.349 108.806,4.525 108.806,5.924C108.806,7.323 107.597,8.499 106.16,8.499C104.723,8.499 103.514,7.323 103.514,5.924Z" style="fill:rgb(154,120,252);"/><path d="M62.185,9.003C63.807,9.003 65.172,9.578 66.122,10.583L66.129,10.583C67.079,11.589 67.604,13.025 67.604,14.739L67.604,23.166L63.132,23.166L63.132,15.089C63.113,13.787 62.541,13.041 61.297,13.033C60.006,13.052 59.324,13.859 59.297,15.394L59.297,23.177L54.825,23.177L54.825,15.394C54.807,13.859 54.115,13.041 52.825,13.033C51.58,13.043 51.008,13.787 50.99,15.089L50.99,23.166L46.518,23.166L46.518,14.739C46.518,13.025 47.043,11.589 47.993,10.583C48.933,9.568 50.298,9.003 51.929,9.003C53.821,8.995 56.219,9.65 57.057,10.655C57.897,9.65 60.304,9.003 62.185,9.003Z" style="fill:rgb(154,120,252);"/><path d="M79.963,22.136C79.03,23.024 77.711,23.553 75.997,23.553L75.997,23.552C72.272,23.552 69.22,20.375 69.22,16.282C69.229,12.189 72.272,9.012 75.997,9.012C77.713,9.012 79.032,9.541 79.963,10.429L79.963,9.389L84.435,9.389L84.435,23.177L79.963,23.177L79.963,22.136ZM73.692,16.284C73.701,18.232 74.992,19.408 76.827,19.417C78.662,19.407 79.953,18.23 79.961,16.284C79.953,14.335 78.662,13.159 76.827,13.15C74.992,13.16 73.701,14.337 73.692,16.284Z" style="fill:rgb(154,120,252);"/><path d="M99.078,27.387C100.479,26.32 101.411,24.649 101.411,22.342L101.411,9.38L97.049,9.38L97.049,10.511C96.118,9.56 94.826,9.003 93.167,9.003C89.146,9.003 86.204,12.207 86.196,16.005C86.196,19.802 89.138,22.997 93.167,23.007C94.837,23.007 96.128,22.451 97.049,21.499L97.049,22.344C97.03,24.183 95.961,25.055 94.079,25.073C92.3,25.065 91.58,24.364 91.064,23.458L90.99,23.324L87.172,25.469L87.246,25.603C88.556,27.873 91.026,28.942 93.95,28.942C95.822,28.942 97.686,28.458 99.087,27.389L99.078,27.387ZM93.859,18.984C91.959,18.984 90.668,17.791 90.668,16.014C90.668,14.236 91.967,13.052 93.859,13.043C95.76,13.043 97.05,14.236 97.05,16.014C97.05,17.791 95.751,18.976 93.859,18.984Z" style="fill:rgb(154,120,252);"/><rect x="103.92" y="9.38" width="4.472" height="13.788" style="fill:rgb(154,120,252);"/><path d="M123.939,19.991C122.712,22.144 120.306,23.545 117.539,23.545L117.539,23.547C113.243,23.538 110.043,20.37 110.043,16.277C110.052,12.175 113.243,9.007 117.539,9.007C120.288,9.007 122.722,10.406 123.939,12.534L124.013,12.668L120.104,14.876L120.03,14.732C119.586,13.842 118.655,13.305 117.484,13.305C115.77,13.305 114.515,14.489 114.515,16.275C114.515,18.061 115.76,19.246 117.484,19.246C118.657,19.246 119.615,18.708 120.03,17.828L120.104,17.676L124.013,19.857L123.939,19.991Z" style="fill:rgb(154,120,252);"/><rect x="129.914" y="3.888" width="4.472" height="19.28" style="fill:rgb(154,120,252);"/><path d="M146.919,22.136C145.986,23.024 144.668,23.553 142.953,23.553L142.953,23.552C139.228,23.552 136.176,20.375 136.176,16.282C136.185,12.189 139.228,9.012 142.953,9.012C144.669,9.012 145.988,9.541 146.919,10.429L146.919,9.389L151.391,9.389L151.391,23.177L146.919,23.177L146.919,22.136ZM140.648,16.284C140.657,18.232 141.948,19.408 143.783,19.417C145.618,19.407 146.909,18.23 146.917,16.284C146.909,14.335 145.618,13.159 143.783,13.15C141.948,13.16 140.657,14.337 140.648,16.284Z" style="fill:rgb(154,120,252);"/><path d="M158.371,15.655C158.39,13.797 159.33,13.052 160.788,13.035C162.051,13.053 163.029,13.735 163.038,15.332L163.038,23.168L167.51,23.168L167.51,14.74C167.51,12.891 166.9,11.446 165.924,10.476C164.948,9.506 163.609,9.003 162.172,9.003C160.512,9.003 159.194,9.533 158.373,10.386L158.373,9.38L153.901,9.38L153.901,23.168L158.373,23.168L158.373,15.655L158.371,15.655Z" style="fill:rgb(154,120,252);"/><path d="M184.007,15.987L184.007,17.647L184.01,17.647L183.991,17.656L173.93,17.656C174.28,18.859 175.441,19.514 176.825,19.514C177.655,19.514 178.402,19.191 178.946,18.68C178.974,18.688 183.879,18.688 183.879,18.688L183.843,18.859C183.501,20.295 182.643,21.479 181.427,22.287C180.21,23.103 178.65,23.552 176.889,23.552C174.565,23.552 172.61,22.798 171.245,21.506C169.88,20.214 169.097,18.373 169.097,16.273C169.097,14.174 169.863,12.36 171.19,11.068C172.517,9.776 174.426,9.022 176.695,9.022C178.771,9.022 180.595,9.712 181.905,10.934C183.224,12.155 184.007,13.904 184.007,15.987ZM176.621,13.179C175.338,13.179 174.259,14.022 173.946,15.171L179.296,15.171C178.972,14.023 177.903,13.179 176.621,13.179Z" style="fill:rgb(154,120,252);"/><path d="M19.741,0.303C18.316,0.303 17.16,1.429 17.16,2.816L17.16,26.357C17.16,27.744 18.316,28.87 19.741,28.87C21.167,28.87 22.323,27.744 22.323,26.357L22.323,2.816C22.323,1.429 21.167,0.303 19.741,0.303Z" style="fill:rgb(154,120,252);"/><path d="M10.653,4.853C9.228,4.853 8.071,5.979 8.071,7.367L8.071,16.304C8.071,17.542 7.575,18.705 6.677,19.581L1.537,24.579C0.528,25.559 0.526,27.151 1.535,28.133C1.599,28.195 1.664,28.252 1.731,28.305C2.205,28.682 2.783,28.87 3.361,28.87C4.022,28.87 4.682,28.625 5.186,28.134L11.018,22.465C12.448,21.074 13.236,19.224 13.236,17.257L13.236,7.368C13.236,5.981 12.08,4.855 10.655,4.855L10.653,4.853Z" style="fill:rgb(154,120,252);"/><path d="M32.978,19.578L38.12,24.577L38.122,24.574C39.13,25.554 39.13,27.146 38.123,28.128C37.619,28.619 36.958,28.865 36.297,28.865C35.636,28.865 34.977,28.619 34.472,28.13L28.641,22.461C27.21,21.071 26.422,19.221 26.422,17.254L26.422,7.365C26.422,5.978 27.579,4.852 29.004,4.852C30.429,4.852 31.586,5.978 31.586,7.365L31.586,16.302C31.586,17.54 32.08,18.703 32.978,19.578Z" style="fill:rgb(154,120,252);"/></g></svg></div>

<script data-ml="1">
// Some hosts post the tool input/result as soon as the frame loads, before the map library
// below has downloaded and the main script listens. Keep those messages for it.
// Only the host (the parent window) is listened to: any other frame of the page can post
// to this one, and its messages must never reach the map (see isFromHost below).
window.__mlEarlyMessages = [];
window.__mlEarlyListener = function (event) { if (event.source === window.parent) window.__mlEarlyMessages.push(event.data); };
window.addEventListener('message', window.__mlEarlyListener);
</script>
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js" integrity="sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj" crossorigin="anonymous" data-ml="1"></script>
<script data-ml="1">

// The page as served, rebuilt from this app's own elements (marked data-ml) before the map
// changes the DOM: the base of "Download as HTML". Hosts add their own scripts and a
// Content-Security-Policy <meta> to the live document; those must not go into the copy,
// where the policy would block the map's worker and so every tile and line.
var pristineHtml = (function () {
  var NL = String.fromCharCode(10);
  var own = function (root) {
    return Array.prototype.map.call(root.querySelectorAll('[data-ml]'), function (el) { return el.outerHTML; }).join(NL);
  };
  var body = document.body.cloneNode(true);
  Array.prototype.forEach.call(body.querySelectorAll('script:not([data-ml]), meta, link:not([data-ml]), style:not([data-ml])'), function (el) { el.remove(); });
  return '<!DOCTYPE html>' + NL + '<html lang="en">' + NL + '<head>' + NL + own(document.head) + NL + '</head>' + NL +
    '<body>' + body.innerHTML + '</body>' + NL + '</html>' + NL;
})();

// A host whose Content-Security-Policy forbids blob: workers stops the map engine: no tiles
// and no lines are drawn. Say so on the map instead of showing an unexplained blank one.
document.addEventListener('securitypolicyviolation', function (e) {
  if (String(e.blockedURI || '').indexOf('blob') !== 0) return;
  if (document.getElementById('csp-notice')) return;
  var n = document.createElement('div');
  n.id = 'csp-notice';
  n.style.cssText = 'position:absolute;left:50%;bottom:64px;transform:translateX(-50%);z-index:20;max-width:80%;' +
    'padding:8px 12px;border-radius:10px;background:rgba(20,24,34,0.9);color:#fff;font:12px/1.4 sans-serif;text-align:center;';
  n.textContent = 'This app blocks the map engine (blob: workers are not allowed by its content policy), so the map ' +
    'cannot be drawn here. Use "Download as HTML" and open the file in a browser.';
  document.body.appendChild(n);
});
// The overlay currently drawn (null until data arrives) and what the host has sent so far.
var currentOverlay = null;
var receivedMethods = [];
var downloadRequestId = -1;
var downloadFallbackTimer = null;
// What the host said about itself in its answer to ui/initialize: true when it downloads
// files for the map (ui/download-file), false when it does not, null before it answered.
var hostCanDownload = null;
// The download in progress: its HTML, when it was sent, and whether it is the second attempt.
var downloadHtml = '';
var downloadSentAt = 0;
var downloadAsText = false;

// ── MCP Apps postMessage protocol ─────────────────────────────────────────────
let msgId = 0;
let mapReady = false;
let pendingInput = null;
const activeMarkers = [];
var selectedMarkerIndex = -1;
var highlightRing = null;

function toggleResults() {
  var panel = document.getElementById('results-panel');
  var btn = document.getElementById('results-btn');
  if (!panel) return;
  var isVisible = panel.style.display === 'block';
  panel.style.display = isVisible ? 'none' : 'block';
  if (btn) btn.classList.toggle('is-active', !isVisible);
  // Close info panel if open
  if (!isVisible) {
    var infoPanel = document.getElementById('info-panel');
    var infoBtn = document.getElementById('info-btn');
    if (infoPanel) infoPanel.style.display = 'none';
    if (infoBtn) infoBtn.classList.remove('is-active');
  }
  if (!isVisible) buildResultsList();
}

function buildResultsList() {
  var list = document.getElementById('results-panel-list');
  if (!list || !markersData || markersData.length === 0) return;
  list.innerHTML = '';
  markersData.forEach(function(mk, idx) {
    var item = document.createElement('div');
    item.className = 'result-item' + (idx === selectedMarkerIndex ? ' is-selected' : '');
    var label = mk.label || 'Location ' + (idx + 1);
    // Built node by node, never as an HTML string: the label, details and color are data.
    var span = function(className, text) {
      var el = document.createElement('span');
      el.className = className;
      if (text != null) { el.textContent = text; el.title = text; }
      return el;
    };
    var index = span('result-item-index', String(idx + 1));
    index.removeAttribute('title');
    var dot = span('result-item-dot', null);
    dot.style.background = safeHexColor(mk.color, '#e53935');
    var text = span('result-item-text', null);
    text.appendChild(span('result-item-label', String(label)));
    if (mk.secondary) text.appendChild(span('result-item-sub', String(mk.secondary)));
    item.appendChild(index);
    item.appendChild(dot);
    item.appendChild(text);
    item.addEventListener('click', function() { selectResult(idx); });
    list.appendChild(item);
  });
}

function selectResult(idx) {
  if (!markersData || idx < 0 || idx >= markersData.length) return;
  selectedMarkerIndex = idx;
  // Update list selection
  var items = document.querySelectorAll('.result-item');
  items.forEach(function(el, i) {
    el.classList.toggle('is-selected', i === idx);
  });
  var mk = markersData[idx];
  // Fly to marker
  map.flyTo({ center: mk.coordinates, zoom: Math.max(map.getZoom(), 14), duration: 800, essential: true });
  // Open popup on the marker
  if (activeMarkers[idx]) {
    // Close all popups first
    activeMarkers.forEach(function(m) { var p = m.getPopup(); if (p && p.isOpen()) m.togglePopup(); });
    var popup = activeMarkers[idx].getPopup();
    if (popup && !popup.isOpen()) activeMarkers[idx].togglePopup();
  }
  // Add highlight ring
  removeHighlightRing();
  if (activeMarkers[idx]) {
    var el = activeMarkers[idx].getElement();
    if (el) {
      el.style.overflow = 'visible';
      highlightRing = document.createElement('div');
      highlightRing.className = 'marker-highlight-ring';
      el.appendChild(highlightRing);
    }
  }
}

function removeHighlightRing() {
  if (highlightRing && highlightRing.parentNode) {
    highlightRing.parentNode.style.overflow = '';
    highlightRing.parentNode.removeChild(highlightRing);
  }
  highlightRing = null;
}

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// A color taken from overlay data is used only when it is a plain hex color; anything else
// gives the fallback. Colors end up in style attributes and SVG markup, so a value such as
// 'red" onload="...' must never get through.
function safeHexColor(value, fallback) {
  return typeof value === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(value) ? value : fallback;
}

// The overlay entries with their color checked: an entry whose color is not a hex color
// loses it and is drawn in the default color of its kind.
function withSafeColors(list) {
  return list.map(function(item) {
    if (!item || typeof item !== 'object' || item.color == null) return item;
    var copy = Object.assign({}, item);
    var color = safeHexColor(item.color, null);
    if (color) copy.color = color; else delete copy.color;
    return copy;
  });
}

// Builds a marker popup entry: the point's name plus, when present, a secondary details
// line (category, address, distance, contact). Inline styles keep it readable on the
// popup's dark background regardless of theme.
function markerPopupEntry(mk) {
  if (!mk) return '';
  var title = '<span style="display:block;font-weight:600;">' + escapeHtml(mk.label || '') + '</span>';
  var sub = mk.secondary
    ? '<span style="display:block;margin-top:2px;font-size:12px;opacity:0.75;">' + escapeHtml(mk.secondary) + '</span>'
    : '';
  return title + sub;
}

// The color a route is drawn in: its own, or the default of a main / alternative route.
function routeColor(r) {
  return r.color || (r.alternative ? ALTERNATIVE_ROUTE_COLOR : DEFAULT_ROUTE_COLOR);
}

// Builds the "Extra info" sections from the overlay arrays. Each section carries
// the associated shape's color (used to tint the ▸ bullet) and a generic header
// (routes/isochrones use their label; geofences use "Geofence" so the name isn't
// duplicated with the "Name:" field inside the body).
function collectInfoSections() {
  var sections = [];
  routesData.forEach(function(r) { if (r.info) sections.push({ color: routeColor(r), header: r.label || 'Route', body: r.info }); });
  isochronesData.forEach(function(i) { if (i.info) sections.push({ color: i.color || DEFAULT_ISOCHRONE_COLOR, header: i.label || 'Reachable area', body: i.info }); });
  geofencesData.forEach(function(g) { if (g.info) sections.push({ color: g.color || DEFAULT_GEOFENCE_COLOR, header: 'Geofence', body: g.info }); });
  return sections;
}

function renderInfoPanel(body) {
  var sections = collectInfoSections();
  if (sections.length === 0) {
    body.textContent = routeInfoData || '';
    return;
  }
  body.innerHTML = sections.map(function(s) {
    return '<div class="info-section">' +
      '<div class="info-section-title"><span class="info-bullet" style="color:' + safeHexColor(s.color, '#888888') + '">▸</span>' +
      '<span>' + escapeHtml(s.header) + '</span></div>' +
      '<div class="info-section-body">' + escapeHtml(s.body) + '</div>' +
    '</div>';
  }).join('');
}

function toggleInfo() {
  var panel = document.getElementById('info-panel');
  var body = document.getElementById('info-panel-body');
  var btn = document.getElementById('info-btn');
  if (!panel || !body) return;
  var isVisible = panel.style.display === 'block';
  panel.style.display = isVisible ? 'none' : 'block';
  if (btn) btn.classList.toggle('is-active', !isVisible);
  if (!isVisible) renderInfoPanel(body);
  // Close results panel if opening info
  if (!isVisible) {
    var rPanel = document.getElementById('results-panel');
    var rBtn = document.getElementById('results-btn');
    if (rPanel) rPanel.style.display = 'none';
    if (rBtn) rBtn.classList.remove('is-active');
  }
}

function send(method, params) {
  window.parent.postMessage({ jsonrpc: '2.0', method, params }, '*');
}
function mcpRequest(method, params) {
  const id = ++msgId;
  window.parent.postMessage({ jsonrpc: '2.0', id, method, params }, '*');
  return id;
}

const initId = mcpRequest('ui/initialize', {
  protocolVersion: '2026-01-26',
  appInfo: { name: 'MagicLane Interactive Map', version: '1.0.0' },
  appCapabilities: {},
});

// The host is the parent window (this window itself when the page is opened as a file). A
// message from any other window - another app's frame in the same page, a window that opened
// this one - is dropped: it could otherwise replace the map's data.
function isFromHost(event) {
  return !!event && event.source === window.parent;
}
window.addEventListener('message', function(event) { if (isFromHost(event)) handleHostMessage(event.data); });

function handleHostMessage(msg) {
  if (!msg || msg.jsonrpc !== '2.0') return;
  if (msg.method) receivedMethods.push(msg.method);
  if (msg.id === downloadRequestId && downloadRequestId !== -1) {
    downloadRequestId = -1;
    if (downloadFallbackTimer) { clearTimeout(downloadFallbackTimer); downloadFallbackTimer = null; }
    onHostDownloadAnswer(msg);
    return;
  }
  if (msg.id === initId && msg.result) {
    hostCanDownload = !!(msg.result.hostCapabilities && msg.result.hostCapabilities.downloadFile);
    send('ui/notifications/initialized', {});
    send('ui/notifications/size-changed', { width: window.innerWidth, height: window.innerHeight });
  }
  if (msg.method === 'ui/notifications/tool-input') {
    applyToolInput(msg.params);
  }
  if (msg.method === 'ui/notifications/tool-result') {
    applyToolResult(msg.params);
  }
}

// Handles a tool result from the host: the resolved overlay data for this call is carried
// in params.structuredContent (see the tool's return value). This is the sole data path
// now that the HTML template is static.
function applyToolResult(params) {
  if (!params) return;
  // The full overlay (geometry included) is in _meta['magiclane/overlay']; structuredContent
  // holds the geometry-free summary. Merged, so a host that passes only one still draws.
  var full = params._meta && params._meta['magiclane/overlay'];
  var summary = params.structuredContent;
  // A host may forward the result without _meta. The summary then has no geometry: when it
  // describes the map already drawn from the embedded overlay, keep that map (with its
  // lines and areas) rather than redraw it as markers only.
  if (!full && summary && isSameMap(summary, initialOverlay)) return;
  if (full || summary) applyOverlayData(Object.assign({}, summary || {}, full || {}));
}

// True when a geometry-free summary describes the same map as an overlay: same center, label and info.
function isSameMap(summary, overlay) {
  return !!overlay &&
    JSON.stringify(summary.center) === JSON.stringify(overlay.center) &&
    (summary.displayLabel || '') === (overlay.displayLabel || '') &&
    (summary.routeInfo || '') === (overlay.routeInfo || '');
}

function applyToolInput(params) {
  if (!mapReady) { pendingInput = params; return; }
  doApply(params);
}

function doApply(params) {
  if (!params || !params.arguments) return;
  const args = params.arguments;
  // New input shape: { zoom, overlayParameters: [{ display_type, parameters }, ...] }.
  // For a live fly-to we handle the first entry that carries a referenceLocation.
  var overlays = Array.isArray(args.overlayParameters) ? args.overlayParameters : [];
  var entry = null;
  for (var i = 0; i < overlays.length; i++) {
    if (overlays[i] && overlays[i].parameters && overlays[i].parameters.referenceLocation) { entry = overlays[i]; break; }
  }
  if (!entry) return;
  const coords = entry.parameters.referenceLocation.coordinates;
  if (coords && coords.latitude != null && coords.longitude != null) {
    const zoom = args.zoom != null ? args.zoom : 12;
    map.flyTo({ center: [coords.longitude, coords.latitude], zoom: zoom, duration: 1200, essential: true });
    activeMarkers.forEach(function(m) { m.remove(); });
    activeMarkers.length = 0;
    if (entry.parameters.label) {
      var m = new maplibregl.Marker({ color: '#e53935' })
        .setLngLat([coords.longitude, coords.latitude])
        .setPopup(new maplibregl.Popup().setText(entry.parameters.label))
        .addTo(map);
      activeMarkers.push(m);
    }
  }
}

// ── Overlay data ───────────────────────────────────────────────────────────────
// Empty by default. The resolved overlay data for each tool call arrives at runtime via
// the MCP Apps 'ui/notifications/tool-result' notification (structuredContent) and is
// applied by applyOverlayData() below; the template itself ships no per-call data.
var routeData = null;
var isochroneData = null;
var markersData = [];
var routeInfoData = null;
var overlayDisplayLabel = null;

// Multi-overlay arrays. Each entry: { coordinates, color, label, info }.
var routesData = [];
var isochronesData = [];
var geofencesData = [];

// Baseline center/zoom from the resolved data, applied when there is no fit-to-bounds.
var overlayCenter = null;
var overlayZoom = 12;

// Default overlay colors (kept identical to the original single-overlay look).
var DEFAULT_ROUTE_COLOR = '#3d9bff';
var ALTERNATIVE_ROUTE_COLOR = '#34d399';
var DEFAULT_ISOCHRONE_COLOR = '#a855f7';
var DEFAULT_GEOFENCE_COLOR = '#f59e0b';

// Populates the overlay state from the resolved data delivered in a tool result, then
// (re)draws the map. Safe to call repeatedly: a later call replaces the overlays of an
// earlier one (renderOverlays clears first), so re-running the tool on the same widget
// always shows the latest map.
function applyOverlayData(d) {
  if (!d || typeof d !== 'object') return;
  currentOverlay = d;
  var notice = document.getElementById('no-data-notice');
  if (notice) notice.remove();
  routeData = Array.isArray(d.routeCoordinates)
    ? { type: 'Feature', geometry: { type: 'LineString', coordinates: d.routeCoordinates } }
    : null;
  isochroneData = Array.isArray(d.isochroneCoordinates)
    ? { type: 'Feature', geometry: { type: 'Polygon', coordinates: [d.isochroneCoordinates] } }
    : null;
  markersData = Array.isArray(d.markers) ? withSafeColors(d.markers) : [];
  routeInfoData = d.routeInfo != null ? d.routeInfo : null;
  overlayDisplayLabel = d.displayLabel != null ? d.displayLabel : null;
  routesData = Array.isArray(d.routes) ? withSafeColors(d.routes) : [];
  isochronesData = Array.isArray(d.isochrones) ? withSafeColors(d.isochrones) : [];
  geofencesData = Array.isArray(d.geofences) ? withSafeColors(d.geofences) : [];
  overlayCenter = Array.isArray(d.center) && d.center.length === 2 ? d.center : null;
  overlayZoom = typeof d.zoom === 'number' ? d.zoom : 12;

  // Normalize the legacy single-overlay fields into the array form so the renderer
  // has a single code path for both single and multi-overlay maps.
  if (routeData && routesData.length === 0) {
    routesData = [{ coordinates: routeData.geometry.coordinates, color: DEFAULT_ROUTE_COLOR, label: overlayDisplayLabel || 'Route', info: routeInfoData }];
  }
  if (isochroneData && isochronesData.length === 0) {
    isochronesData = [{ coordinates: isochroneData.geometry.coordinates[0], color: DEFAULT_ISOCHRONE_COLOR, label: overlayDisplayLabel || 'Reachable area', info: routeInfoData }];
  }

  // Surface the "Extra info" button whenever any overlay has info to show.
  var infoBtn = document.getElementById('info-btn');
  if (infoBtn) infoBtn.style.display = (collectInfoSections().length > 0 || routeInfoData) ? 'flex' : 'none';

  if (mapReady) renderOverlays();
}

// Removes every overlay (markers, route/isochrone/geofence layers+sources) and the legend,
// so renderOverlays() can redraw from a clean slate on re-delivery of data.
function clearRenderedOverlays() {
  activeMarkers.forEach(function(m) { if (m && m.remove) m.remove(); });
  activeMarkers.length = 0;
  if (routePopup) { routePopup.remove(); routePopup = null; }
  ['route', 'isochrone', 'geofence'].forEach(function(prefix) {
    for (var i = 0; i < 128; i++) {
      [prefix + '-' + i + '-glow', prefix + '-' + i + '-outline', prefix + '-' + i + '-line', prefix + '-' + i + '-fill', prefix + '-' + i + '-border'].forEach(function(layerId) {
        if (map.getLayer(layerId)) map.removeLayer(layerId);
      });
      var srcId = prefix + '-' + i;
      if (map.getSource(srcId)) map.removeSource(srcId);
    }
  });
  var legendEl = document.getElementById('legend');
  if (legendEl) { legendEl.style.display = 'none'; legendEl.innerHTML = ''; }
}

// Initial state embedded by the server (the latest call's overlay), for hosts that deliver no
// tool result to the widget. A tool result that arrives later replaces it.
var initialOverlay = /*ML_OVERLAY_START*/${initialOverlayJson}/*ML_OVERLAY_END*/;
if (initialOverlay) applyOverlayData(initialOverlay);

// Messages that arrived before this script ran (see the early listener in <head>).
window.removeEventListener('message', window.__mlEarlyListener);
(window.__mlEarlyMessages || []).forEach(handleHostMessage);
window.__mlEarlyMessages = [];

// If nothing has arrived after a few seconds, say so on the map (with what the host did send)
// instead of leaving an unexplained empty world map.
setTimeout(function () {
  if (currentOverlay) return;
  var n = document.createElement('div');
  n.id = 'no-data-notice';
  n.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:20;max-width:80%;' +
    'padding:10px 14px;border-radius:10px;background:rgba(20,24,34,0.88);color:#fff;font:13px/1.4 sans-serif;text-align:center;';
  n.textContent = 'No map data received from the host. Messages received: ' +
    (receivedMethods.length ? receivedMethods.join(', ') : 'none') + '.';
  document.body.appendChild(n);
}, 5000);

// ── Download as HTML ───────────────────────────────────────────────────────────
// A standalone copy of this page with the current overlay embedded as its initial state,
// so it opens in any browser with the same Magic Lane map and data.
function buildExportHtml() {
  var start = '/*ML_OVERLAY' + '_START*/';
  var end = '/*ML_OVERLAY' + '_END*/';
  var a = pristineHtml.indexOf(start);
  var b = pristineHtml.indexOf(end);
  if (a === -1 || b === -1) return pristineHtml;
  // The path of the server's saved copy says nothing in a file that is moved elsewhere.
  var exported = currentOverlay ? Object.assign({}, currentOverlay) : null;
  if (exported) delete exported.savedCopy;
  var json = JSON.stringify(exported).split('<').join('\\\\u003c').split('>').join('\\\\u003e');
  return pristineHtml.slice(0, a + start.length) + json + pristineHtml.slice(b);
}

function downloadInBrowser(html) {
  try {
    var url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    var link = document.createElement('a');
    link.href = url;
    link.download = 'magiclane-map.html';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  } catch (e) { try { console.error('[MagicLane] Download failed:', e); } catch (err) {} }
}

// Copies text to the clipboard: the async API first, the selection-based one where a
// sandboxed frame is not allowed the first. Calls done(true) when the text was copied.
function copyText(text, done) {
  function viaSelection() {
    var ok = false;
    try {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      document.body.appendChild(area);
      area.select();
      ok = document.execCommand('copy');
      area.remove();
    } catch (e) { ok = false; }
    done(ok);
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, viaSelection);
      return;
    }
  } catch (e) {}
  viaSelection();
}

// The message under the download button: what happened to the download and, when the app
// could not save the file, the other ways to get the map. Built from text nodes only.
// lines: texts shown one under the other; actions: [{ label, text }] buttons that copy text.
function showDownloadNotice(lines, actions) {
  var old = document.getElementById('download-notice');
  if (old) old.remove();
  var box = document.createElement('div');
  box.id = 'download-notice';
  box.setAttribute('role', 'status');
  box.style.cssText = 'position:absolute;right:62px;bottom:16px;z-index:30;max-width:min(420px,calc(100% - 90px));' +
    'padding:12px 14px;border-radius:10px;background:rgba(20,24,34,0.94);color:#fff;font:13px/1.45 sans-serif;' +
    'box-shadow:0 4px 18px rgba(0,0,0,0.35);overflow-wrap:anywhere;';
  lines.forEach(function (line, index) {
    var row = document.createElement('div');
    row.textContent = line;
    if (index > 0) row.style.marginTop = '6px';
    box.appendChild(row);
  });
  var buttons = document.createElement('div');
  buttons.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;';
  function addButton(label, onClick) {
    var button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.style.cssText = 'padding:5px 10px;border-radius:7px;border:1px solid rgba(255,255,255,0.35);' +
      'background:rgba(255,255,255,0.12);color:#fff;font:inherit;cursor:pointer;';
    button.addEventListener('click', function () { onClick(button); });
    buttons.appendChild(button);
  }
  (actions || []).forEach(function (action) {
    addButton(action.label, function (button) {
      copyText(action.text, function (ok) { button.textContent = ok ? 'Copied' : 'Could not copy'; });
    });
  });
  addButton('Close', function () { box.remove(); });
  box.appendChild(buttons);
  document.body.appendChild(box);
}

// Sends the map to the host as a file to save. fileName ends in .html, or in .html.txt for
// the second attempt (see onHostDownloadAnswer).
function requestHostDownload(fileName, mimeType) {
  downloadSentAt = Date.now();
  downloadRequestId = mcpRequest('ui/download-file', {
    contents: [{ type: 'resource', resource: { uri: 'file:///' + fileName, mimeType: mimeType, text: downloadHtml } }],
  });
}

// The file was not saved. When the host has no download of its own (hostDeclined false), an
// ordinary browser download is tried: it works where the map is not sandboxed, and fails
// silently where it is, so the other ways to get the map are always named.
function downloadUnavailable(reason, hostDeclined) {
  if (!hostDeclined) downloadInBrowser(downloadHtml);
  var saved = currentOverlay && typeof currentOverlay.savedCopy === 'string' ? currentOverlay.savedCopy : '';
  var lines = [hostDeclined
    ? 'The download did not finish: it was cancelled, or the app refused the file.'
    : 'This app did not save the file' + (reason ? ' (' + reason + ')' : '') +
      '. If no download started, it does not allow a map shown inside a conversation to download files.'];
  var actions = [];
  if (saved) {
    lines.push('A copy of this map is already saved on the computer that runs the Magic Lane server:');
    lines.push(saved);
    actions.push({ label: 'Copy file path', text: saved });
  }
  lines.push('You can also copy the page and save it as a file named magiclane-map.html. It contains your Magic Lane API key.');
  actions.push({ label: 'Copy map HTML', text: downloadHtml });
  showDownloadNotice(lines, actions);
}

// The host answered ui/download-file. It shows its own dialog and answers when the user has
// chosen, so a refusal that comes back at once, with no dialog, is about the file itself:
// some apps refuse file types that can run scripts. The map is then offered once more as a
// text file, which the user renames.
function onHostDownloadAnswer(msg) {
  var failed = !!msg.error || !!(msg.result && msg.result.isError);
  if (!failed) {
    showDownloadNotice([downloadAsText
      ? 'Saved as magiclane-map.html.txt. Remove ".txt" from its name to open it in a browser. The file contains your Magic Lane API key.'
      : 'Download started. The file contains your Magic Lane API key.']);
    return;
  }
  var refusedAtOnce = !msg.error && Date.now() - downloadSentAt < 1000;
  if (refusedAtOnce && !downloadAsText) {
    downloadAsText = true;
    requestHostDownload('magiclane-map.html.txt', 'text/plain');
    return;
  }
  if (msg.error) downloadUnavailable(msg.error.message ? String(msg.error.message) : '', false);
  else downloadUnavailable('', true);
}

function exportHtml() {
  // One request at a time: the host's dialog may still be open.
  if (downloadRequestId !== -1) return;
  downloadHtml = buildExportHtml();
  // Opened as a file in a browser: there is no host, and the browser downloads.
  if (window.parent === window) { downloadInBrowser(downloadHtml); return; }
  downloadAsText = false;
  // Inside an app the frame is sandboxed and cannot download by itself: the host saves the
  // file, after asking the user.
  requestHostDownload('magiclane-map.html', 'text/html');
  if (hostCanDownload === true) {
    showDownloadNotice(['Confirm the download in the dialog of the app.']);
    return;
  }
  // The host did not say that it downloads files. It may still answer; if it does not,
  // stop waiting.
  downloadFallbackTimer = setTimeout(function () {
    downloadFallbackTimer = null;
    if (downloadRequestId === -1) return;
    downloadRequestId = -1;
    downloadUnavailable('', false);
  }, 2000);
}

// ── Map tile source ────────────────────────────────────────────────────────────
const tilesURL = 'https://api.magiclane.net/api/v1/tiles/{z}/{x}/{y}.mvt?authToken=${config.MAGICLANE_API_KEY}';

// ── Theme palettes (Light / Dark) ──────────────────────────────────────────────
// Color tokens cover every class from the MagicLane vector tile schema:
// landuse + landuse_overlay + water + waterway + road + admin + place + poi + aeroway.
const PALETTES = {
  light: {
    background: '#eef1ee',
    land: '#f1f2f0',
    // Nature greens (wood / forest / open green / grassland / heathland)
    forest: '#a8cc90',
    wood: '#b8d4a0',
    green: '#c4dcac',
    grassland: '#cce0b0',
    heathland: '#cad8b8',
    // Parks and recreation
    park: '#badc9c',
    park_intense: '#a0cc80',
    sport: '#b8dca4',
    playground: '#d0e8b4',
    cemetery: '#c2ccc0',
    // Built / urban
    urban: '#e4e4e0',
    residential: '#eaeae6',
    // Industrial / commercial / military
    industry: '#d6d4ce',
    commercial: '#dccccc',
    military: '#cbc8c0',
    // Institutional
    hospital: '#ecd0cc',
    school: '#e2dccc',
    // Transport / parking
    airport: '#d4d2cc',
    apron: '#c6c6c2',
    parking: '#d0cec8',
    transport: '#bcbab4',
    gas: '#d4ccc0',
    // Beach / desert / sand / snow
    sand: '#ead8b4',
    snow: '#f2f5f8',
    glacier: '#d4e4ec',
    rock: '#c4c0b8',
    mud: '#bcb4a8',
    // Farms
    farm: '#e2dccc',
    vineyard: '#cfc8b4',
    orchard: '#cad8b4',
    // Water (medium blue–teal)
    water: '#88bcd0',
    water_sea: '#7ab4c8',
    waterway: '#88bcd0',
    waterway_minor: '#98c8d8',
    wetland: '#a4c8a8',
    // Roads (warm, well-separated)
    rd_motor_case: '#c07030',
    rd_motor_fill: '#f4ac50',
    rd_trunk_case: '#b87040',
    rd_trunk_fill: '#f0a068',
    rd_primary_case: '#b8a868',
    rd_primary_fill: '#f4e4a8',
    rd_secondary_case: '#b8b4a0',
    rd_secondary_fill: '#f4f1d8',
    rd_minor_case: '#c8c5bc',
    rd_minor_fill: '#ffffff',
    rd_pedestrian_case: '#c0b8ac',
    rd_pedestrian_fill: '#ece8d8',
    rd_path: '#9c8c7c',
    rd_track: '#a89c84',
    rd_construction: '#cc9068',
    rail: '#7c8494',
    rail_subway: '#9c6878',
    bridge: '#908478',
    dam: '#807870',
    // Borders
    border_country: '#a05888',
    border_region: '#9890b8',
    border_disputed: '#b85878',
    // Labels
    label_dark: '#222c38',
    label_mid: '#3c4e60',
    label_muted: '#647080',
    label_halo: 'rgba(255,255,255,0.96)',
    label_water: '#386480',
    label_park: '#386838',
    // Buildings
    building_fill: '#dedcd6',
    building_outline: '#c8c4bc',
    building_3d: '#e2dfd6',
    poi_dot: '#5888c8',
    poi_dot_important: '#d85838'
  },
  dark: {
    background: '#0d1520',
    land: '#161e2c',
    forest: '#1e382a',
    wood: '#223c2c',
    green: '#22382c',
    grassland: '#223828',
    heathland: '#263020',
    park: '#1e4030',
    park_intense: '#205038',
    sport: '#223828',
    playground: '#20382c',
    cemetery: '#1c2a1e',
    urban: '#1c2430',
    residential: '#202a34',
    industry: '#222830',
    commercial: '#242630',
    military: '#20242c',
    hospital: '#302028',
    school: '#2a2418',
    airport: '#1e2430',
    apron: '#1a2028',
    parking: '#182030',
    transport: '#181c26',
    gas: '#2c2018',
    sand: '#262016',
    snow: '#303840',
    glacier: '#1e2c3c',
    rock: '#20242c',
    mud: '#241e18',
    farm: '#221e14',
    vineyard: '#201e10',
    orchard: '#1c2418',
    // Water (deep teal–blue)
    water: '#102e48',
    water_sea: '#0e2440',
    waterway: '#143858',
    waterway_minor: '#103050',
    wetland: '#183428',
    rd_motor_case: '#4a2808',
    rd_motor_fill: '#c07828',
    rd_trunk_case: '#482810',
    rd_trunk_fill: '#b06830',
    rd_primary_case: '#283848',
    rd_primary_fill: '#607490',
    rd_secondary_case: '#202c3c',
    rd_secondary_fill: '#485468',
    rd_minor_case: '#182030',
    rd_minor_fill: '#2e3a4c',
    rd_pedestrian_case: '#261e14',
    rd_pedestrian_fill: '#483c22',
    rd_path: '#3c3044',
    rd_track: '#302c38',
    rd_construction: '#543218',
    rail: '#404858',
    rail_subway: '#623850',
    bridge: '#443c28',
    dam: '#343030',
    border_country: '#9c4888',
    border_region: '#584870',
    border_disputed: '#a83c58',
    label_dark: '#e8f0fc',
    label_mid: '#c8d4e4',
    label_muted: '#8890a4',
    label_halo: 'rgba(0,0,0,0.88)',
    label_water: '#7ab8e0',
    label_park: '#88c470',
    building_fill: '#1c2430',
    building_outline: '#101820',
    building_3d: '#20283c',
    poi_dot: '#5888d4',
    poi_dot_important: '#e44828'
  }
};

let currentTheme = 'light';

// ── Build a complete style spec for a given palette ────────────────────────────
function buildStyle(p) {
  // Map every landuse class from the JSON spec
  // Classes from AreasPolygonLayers (mblayer 6 = landuse, mblayer 5 = landuse_overlay)
  const landuseClassToColor = [
    'match', ['get', 'class'],
    // Nature
    'wood', p.wood,
    'forest', p.forest,
    'green', p.green,
    'grassland', p.grassland,
    'heathland', p.heathland,
    'wetland', p.wetland,
    // Parks and recreation
    'state_park', p.park_intense,
    'green_park', p.park,
    'allotments', p.park,
    'theme_park', p.park,
    'zoo', p.park,
    'campground', p.park,
    'commons', p.park,
    'public_square', p.urban,
    'sport_pitch', p.sport,
    'sport_centre', p.sport,
    'playground', p.playground,
    'slide', p.playground,
    'cemetery', p.cemetery,
    // Built / urban
    'buildings', p.urban,
    'residential', p.residential,
    // Industrial / commercial / military
    'industry', p.industry,
    'brownfield', p.industry,
    'power_station', p.industry,
    'quarry', p.industry,
    'military', p.military,
    'dam', p.dam,
    'marketplace', p.commercial,
    // Institutional
    'hospital', p.hospital,
    'school_university', p.school,
    // Transport
    'airport', p.airport,
    'apron', p.apron,
    'terminal', p.apron,
    'parking', p.parking,
    'garage', p.parking,
    'transport_station', p.transport,
    'gas_station', p.gas,
    'rest_area', p.parking,
    'trailer_park', p.farm,
    'subway', p.rail_subway,
    'platform_line', p.transport,
    // Sand / snow / glacier / rock / mud
    'sand', p.sand,
    'snow', p.snow,
    'glacier', p.glacier,
    'rock', p.rock,
    'mud', p.mud,
    // Farms
    'farm', p.farm,
    'farmyard', p.farm,
    'vineyard', p.vineyard,
    // Harbour / water-adjacent
    'harbour', p.water_sea,
    'harbour_line', p.water_sea,
    'fountain', p.water,
    // Yard / generic
    'yard', p.urban,
    'bridge', p.bridge,
    'wall', p.dam,
    // Road areas (wide road polygons)
    'motorway_area', p.rd_motor_fill,
    'trunk_area', p.rd_trunk_fill,
    'primary_area', p.rd_primary_fill,
    'secondary_area', p.rd_secondary_fill,
    'tertiary_area', p.rd_secondary_fill,
    'unclassified_area', p.rd_minor_fill,
    'service_area', p.rd_minor_fill,
    'living_street', p.rd_minor_fill,
    'pedestrian_area', p.rd_pedestrian_fill,
    'track_area', p.rd_track,
    'bus_area', p.rd_minor_fill,
    'raceway_area', p.rd_minor_fill,
    'road_area', p.rd_minor_fill,
    'footway', p.rd_pedestrian_fill,
    'cycleway', p.rd_pedestrian_fill,
    'bridleway', p.rd_pedestrian_fill,
    'path_area', p.rd_path,
    'unpaved_area', p.rd_track,
    // Default fallback
    'transparent'
  ];

  return {
    version: 8,
    // Pinned to a commit: an unpinned branch could change under every map.
    glyphs: 'https://cdn.jsdelivr.net/gh/kylebarron/openmaptiles-fonts@31a304b8e2fdf210404c18605a5998ef1ae08175/fonts/{fontstack}/{range}.pbf',
    sources: {
      'vector-tiles': {
        type: 'vector',
        tiles: [tilesURL],
        minzoom: 0,
        maxzoom: 16,
        tileSize: 512
      }
    },
    light: { anchor: 'viewport', color: 'white', intensity: 0.4 },
    layers: [
      /* ── Background canvas (sea colour - land polygons paint over it) */
      { id: 'background', type: 'background', paint: { 'background-color': p.water_sea } },

      /* ── Land base (continents) ─────────────────────────── */
      {
        id: 'land',
        type: 'fill',
        source: 'vector-tiles',
        'source-layer': 'landuse_overlay',
        filter: ['all', ['==', '$type', 'Polygon'], ['==', 'class', 'land']],
        paint: { 'fill-color': p.land, 'fill-antialias': true }
      },
      {
        id: 'island',
        type: 'fill',
        source: 'vector-tiles',
        'source-layer': 'landuse_overlay',
        filter: ['all', ['==', '$type', 'Polygon'], ['==', 'class', 'island']],
        paint: { 'fill-color': p.land }
      },

      /* ── ALL landuse polygons (single match-expression layer) ───
         Covers every class from the MagicLane vector tile schema:
         woods, forests, parks, sport pitches, hospitals, schools,
         farms, industry, military, beaches, snow, harbours, etc. */
      {
        id: 'landuse_all',
        type: 'fill',
        source: 'vector-tiles',
        'source-layer': 'landuse',
        filter: ['==', '$type', 'Polygon'],
        paint: {
          'fill-color': landuseClassToColor,
          'fill-antialias': true,
          'fill-opacity': [
            'interpolate', ['linear'], ['zoom'],
            6, 0.7,
            10, 0.88,
            14, 0.95
          ]
        }
      },

      /* ── landuse_overlay (parks, gas, marketplace, snow, etc.) ── */
      {
        id: 'landuse_overlay_all',
        type: 'fill',
        source: 'vector-tiles',
        'source-layer': 'landuse_overlay',
        filter: ['all',
          ['==', '$type', 'Polygon'],
          ['!in', 'class', 'land', 'island']
        ],
        paint: {
          'fill-color': landuseClassToColor,
          'fill-opacity': [
            'interpolate', ['linear'], ['zoom'],
            6, 0.7,
            10, 0.88,
            14, 0.95
          ]
        }
      },

      /* ── Subtle outline for parks / forests / sport pitches ───── */
      {
        id: 'landuse_park_outline',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'landuse',
        filter: ['all',
          ['==', '$type', 'Polygon'],
          ['in', 'class', 'state_park', 'green_park', 'theme_park', 'zoo', 'sport_pitch', 'sport_centre', 'playground', 'commons', 'allotments', 'cemetery']
        ],
        minzoom: 11,
        paint: {
          'line-color': p.park_intense,
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.4, 16, 1.2],
          'line-opacity': 0.55
        }
      },

      /* ── Water bodies (lakes, seas, fountains) ─────────── */
      {
        id: 'water_sea',
        type: 'fill',
        source: 'vector-tiles',
        'source-layer': 'water',
        filter: ['all', ['==', '$type', 'Polygon'], ['!=', 'class', 'lake']],
        paint: { 'fill-color': p.water_sea, 'fill-antialias': true }
      },
      {
        id: 'water_lake',
        type: 'fill',
        source: 'vector-tiles',
        'source-layer': 'water',
        filter: ['all', ['==', '$type', 'Polygon'], ['==', 'class', 'lake']],
        paint: { 'fill-color': p.water, 'fill-antialias': true }
      },
      {
        id: 'water_outline',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'water',
        filter: ['==', '$type', 'Polygon'],
        minzoom: 6,
        paint: {
          'line-color': p.waterway,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.2, 16, 0.9],
          'line-opacity': 0.5
        }
      },

      /* ── Waterways: rivers (wide) and streams (narrow) ─── */
      {
        id: 'waterway_river',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'waterway',
        filter: ['all', ['==', '$type', 'LineString'], ['==', 'class', 'river']],
        minzoom: 6,
        paint: {
          'line-color': p.waterway,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 12, 2.4, 16, 5],
        }
      },
      {
        id: 'waterway_stream',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'waterway',
        filter: ['all', ['==', '$type', 'LineString'], ['!=', 'class', 'river']],
        minzoom: 11,
        paint: {
          'line-color': p.waterway_minor,
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.4, 14, 1.2, 16, 2.5],
        }
      },

      /* ── Aeroway runways and taxiways ───────────────────── */
      {
        id: 'aeroway',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'aeroway',
        minzoom: 11,
        paint: {
          'line-color': p.apron,
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2, 16, 14]
        }
      },

      /* ── Rail ─────────────────────────────────────────── */
      {
        id: 'rail_casing',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['==', 'class', 'rail'],
        minzoom: 11,
        paint: {
          'line-color': p.rail,
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.2, 16, 3]
        }
      },
      {
        id: 'rail',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['==', 'class', 'rail'],
        minzoom: 12,
        paint: {
          'line-color': p.label_halo,
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.4, 16, 1.2],
          'line-dasharray': [3, 3]
        }
      },
      {
        id: 'ferry',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['==', 'class', 'ferry'],
        minzoom: 8,
        paint: {
          'line-color': p.waterway,
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.6, 14, 1.5],
          'line-dasharray': [4, 3],
          'line-opacity': 0.7
        }
      },

      /* ── ROAD CASINGS (outer outlines, drawn first) ─────────────────
         Order: minor to major so motorways outline over residentials.
         Classes from RoadsLinesLayers JSON spec. */
      {
        id: 'road_pedestrian_casing',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all',
          ['==', '$type', 'LineString'],
          ['in', 'class', 'pedestrian', 'street']
        ],
        minzoom: 13,
        paint: {
          'line-color': p.rd_pedestrian_case,
          'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.4, 16, 4.5],
        }
      },
      {
        id: 'road_minor_casing',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all',
          ['==', '$type', 'LineString'],
          ['in', 'class', 'service', 'unclassified', 'residential', 'tertiary_link']
        ],
        minzoom: 12,
        paint: {
          'line-color': p.rd_minor_case,
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0, 14, 2.2, 16, 6.5],
        }
      },
      {
        id: 'road_secondary_tertiary_casing',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all',
          ['==', '$type', 'LineString'],
          ['in', 'class', 'secondary', 'tertiary', 'secondary_link']
        ],
        minzoom: 9,
        paint: {
          'line-color': p.rd_secondary_case,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.6, 12, 2.2, 16, 9],
        }
      },
      {
        id: 'road_primary_casing',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all',
          ['==', '$type', 'LineString'],
          ['in', 'class', 'primary', 'primary_link']
        ],
        minzoom: 6,
        paint: {
          'line-color': p.rd_primary_case,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 12, 3, 16, 11],
        }
      },
      {
        id: 'road_trunk_casing',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all',
          ['==', '$type', 'LineString'],
          ['in', 'class', 'trunk', 'trunk_link']
        ],
        minzoom: 5,
        paint: {
          'line-color': p.rd_trunk_case,
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1, 12, 3.4, 16, 13],
        }
      },
      {
        id: 'road_motorway_casing',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all',
          ['==', '$type', 'LineString'],
          ['in', 'class', 'motorway', 'motorway_link']
        ],
        minzoom: 4,
        paint: {
          'line-color': p.rd_motor_case,
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1, 12, 4, 16, 15],
        }
      },

      /* ── ROAD FILLS (inner, on top of casings) ───────── */
      {
        id: 'road_path',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all',
          ['==', '$type', 'LineString'],
          ['in', 'class', 'path', 'footway', 'cycleway']
        ],
        minzoom: 14,
        paint: {
          'line-color': p.rd_path,
          'line-width': ['interpolate', ['linear'], ['zoom'], 14, 0.6, 16, 1.4],
          'line-dasharray': [2, 2]
        }
      },
      {
        id: 'road_steps',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all', ['==', '$type', 'LineString'], ['==', 'class', 'steps']],
        minzoom: 15,
        paint: {
          'line-color': p.rd_path,
          'line-width': ['interpolate', ['linear'], ['zoom'], 15, 1, 16, 2],
          'line-dasharray': [1, 1]
        }
      },
      {
        id: 'road_track',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all',
          ['==', '$type', 'LineString'],
          ['in', 'class', 'track', 'unpaved', 'bridleway']
        ],
        minzoom: 13,
        paint: {
          'line-color': p.rd_track,
          'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.5, 16, 1.6],
          'line-dasharray': [3, 1.5]
        }
      },
      {
        id: 'road_construction',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all', ['==', '$type', 'LineString'], ['==', 'class', 'construction']],
        minzoom: 12,
        paint: {
          'line-color': p.rd_construction,
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.6, 16, 4],
          'line-dasharray': [2, 1.5]
        }
      },
      {
        id: 'road_pedestrian',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all',
          ['==', '$type', 'LineString'],
          ['in', 'class', 'pedestrian', 'street']
        ],
        minzoom: 13,
        paint: {
          'line-color': p.rd_pedestrian_fill,
          'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.4, 16, 3.5],
        }
      },
      {
        id: 'road_bus_raceway',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all',
          ['==', '$type', 'LineString'],
          ['in', 'class', 'bus', 'raceway']
        ],
        minzoom: 13,
        paint: {
          'line-color': p.rd_minor_fill,
          'line-width': ['interpolate', ['linear'], ['zoom'], 13, 0.6, 16, 3]
        }
      },
      {
        id: 'road_minor',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all',
          ['==', '$type', 'LineString'],
          ['in', 'class', 'service', 'unclassified', 'residential', 'tertiary_link']
        ],
        minzoom: 12,
        paint: {
          'line-color': p.rd_minor_fill,
          'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0, 14, 1.4, 16, 5],
        }
      },
      {
        id: 'road_secondary_tertiary',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all',
          ['==', '$type', 'LineString'],
          ['in', 'class', 'secondary', 'tertiary', 'secondary_link']
        ],
        minzoom: 9,
        paint: {
          'line-color': p.rd_secondary_fill,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.4, 12, 1.4, 16, 7],
        }
      },
      {
        id: 'road_primary',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all',
          ['==', '$type', 'LineString'],
          ['in', 'class', 'primary', 'primary_link']
        ],
        minzoom: 6,
        paint: {
          'line-color': p.rd_primary_fill,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.4, 12, 2, 16, 9],
        }
      },
      {
        id: 'road_trunk',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all',
          ['==', '$type', 'LineString'],
          ['in', 'class', 'trunk', 'trunk_link']
        ],
        minzoom: 5,
        paint: {
          'line-color': p.rd_trunk_fill,
          'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.6, 12, 2.4, 16, 11],
        }
      },
      {
        id: 'road_motorway',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'road',
        filter: ['all',
          ['==', '$type', 'LineString'],
          ['in', 'class', 'motorway', 'motorway_link']
        ],
        minzoom: 4,
        paint: {
          'line-color': p.rd_motor_fill,
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.6, 12, 3, 16, 13],
        }
      },

      /* ── Building outlines (low zoom) ─────────────────── */
      {
        id: 'building',
        type: 'fill',
        source: 'vector-tiles',
        'source-layer': 'building',
        filter: ['==', '$type', 'Polygon'],
        minzoom: 13,
        maxzoom: 15,
        paint: {
          'fill-color': p.building_fill,
          'fill-outline-color': p.building_outline,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.4, 15, 0.9]
        }
      },

      /* ── 3D buildings (zoom 15+) ──────────────────────── */
      {
        id: 'building_3d',
        type: 'fill-extrusion',
        source: 'vector-tiles',
        'source-layer': 'building',
        filter: ['==', '$type', 'Polygon'],
        minzoom: 15,
        paint: {
          'fill-extrusion-color': p.building_3d,
          'fill-extrusion-height': [
            'case',
            ['has', 'render_height'], ['to-number', ['get', 'render_height']],
            ['has', 'height'], ['to-number', ['get', 'height']],
            8
          ],
          'fill-extrusion-base': [
            'case',
            ['has', 'render_min_height'], ['to-number', ['get', 'render_min_height']],
            0
          ],
          'fill-extrusion-opacity': 0.92,
          'fill-extrusion-vertical-gradient': true
        }
      },

      /* ── Borders ─────────────────────────────────────────
         Catch-all: render every feature in the 'admin' and 'boundary'
         source-layers. Country vs. region styling is decided by
         admin_level (any of 0, 1, 2, 3, 4 across schemas). */
      {
        id: 'admin-boundaries-all',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'admin',
        minzoom: 0,
        paint: {
          'line-color': [
            'match', ['get', 'admin_level'],
            0, p.border_country,
            2, p.border_country,
            1, p.border_region,
            3, p.border_region,
            4, p.border_region,
            p.border_country
          ],
          'line-width': [
            'interpolate', ['linear'], ['zoom'],
            0, [
              'match', ['get', 'admin_level'],
              0, 0.8, 2, 0.8,
              0.3
            ],
            6, [
              'match', ['get', 'admin_level'],
              0, 1.6, 2, 1.6,
              0.6
            ],
            12, [
              'match', ['get', 'admin_level'],
              0, 2.4, 2, 2.4,
              1.2
            ]
          ],
          'line-dasharray': [3, 2],
          'line-opacity': 0.9
        }
      },
      {
        id: 'boundary-all',
        type: 'line',
        source: 'vector-tiles',
        'source-layer': 'boundary',
        minzoom: 0,
        paint: {
          'line-color': [
            'match', ['get', 'admin_level'],
            2, p.border_country,
            4, p.border_region,
            6, p.border_region,
            p.border_country
          ],
          'line-width': [
            'interpolate', ['linear'], ['zoom'],
            0, [
              'match', ['get', 'admin_level'],
              2, 0.8,
              0.3
            ],
            6, [
              'match', ['get', 'admin_level'],
              2, 1.6,
              0.6
            ],
            12, [
              'match', ['get', 'admin_level'],
              2, 2.4,
              1.2
            ]
          ],
          'line-dasharray': [3, 2],
          'line-opacity': 0.9
        }
      },

      /* ── Labels: streets, places, POIs ───────────────────
         Uses correct MagicLane schema:
         - place_label: class=settlement|country|state, type=city|town|village|hamlet
         - poi_label: class=poi_label, type=i_poi (important) | r_poi (regular)
         - motorway_junction: exit names/numbers */

      /* Street name labels (line-following) */
      {
        id: 'street-labels',
        type: 'symbol',
        source: 'vector-tiles',
        'source-layer': 'road',
        minzoom: 14,
        filter: ['all',
          ['has', 'name'],
          ['!=', 'class', 'rail'],
          ['!=', 'class', 'ferry']
        ],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'symbol-placement': 'line',
          'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10, 16, 12],
          'text-letter-spacing': 0.02,
          'text-padding': 4
        },
        paint: {
          'text-color': p.label_mid,
          'text-halo-color': p.label_halo,
          'text-halo-width': 1.4
        }
      },

      /* Waterway labels (line-following) */
      {
        id: 'waterway-labels',
        type: 'symbol',
        source: 'vector-tiles',
        'source-layer': 'waterway',
        minzoom: 12,
        filter: ['has', 'name'],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Open Sans Italic'],
          'symbol-placement': 'line',
          'text-size': ['interpolate', ['linear'], ['zoom'], 12, 10, 16, 12],
          'text-letter-spacing': 0.05
        },
        paint: {
          'text-color': p.label_water,
          'text-halo-color': p.label_halo,
          'text-halo-width': 1.2
        }
      },

      /* Park / forest / nature labels - italic green */
      {
        id: 'park-labels',
        type: 'symbol',
        source: 'vector-tiles',
        'source-layer': 'landuse',
        minzoom: 11,
        filter: ['all',
          ['has', 'name'],
          ['in', 'class', 'state_park', 'green_park', 'theme_park', 'zoo', 'forest', 'wood', 'sport_centre', 'sport_pitch', 'cemetery']
        ],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Open Sans Italic'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 16, 12],
          'text-letter-spacing': 0.03,
          'text-max-width': 7
        },
        paint: {
          'text-color': p.label_park,
          'text-halo-color': p.label_halo,
          'text-halo-width': 1.3
        }
      },

      /* POI dots - coloured circles for points of interest */
      {
        id: 'poi_dot_important',
        type: 'circle',
        source: 'vector-tiles',
        'source-layer': 'poi_label',
        minzoom: 13,
        maxzoom: 16,
        filter: ['all',
          ['==', 'class', 'poi_label'],
          ['==', 'type', 'i_poi']
        ],
        paint: {
          'circle-color': p.poi_dot_important,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 2.5, 16, 4.5],
          'circle-stroke-color': p.label_halo,
          'circle-stroke-width': 1.5
        }
      },
      {
        id: 'poi_dot_regular',
        type: 'circle',
        source: 'vector-tiles',
        'source-layer': 'poi_label',
        minzoom: 16,
        filter: ['all',
          ['==', 'class', 'poi_label'],
          ['==', 'type', 'r_poi']
        ],
        paint: {
          'circle-color': p.poi_dot,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 2, 16, 3.5],
          'circle-stroke-color': p.label_halo,
          'circle-stroke-width': 1.2
        }
      },

      /* Important POI labels (i_poi) - bigger, bolder */
      {
        id: 'poi_label_important',
        type: 'symbol',
        source: 'vector-tiles',
        'source-layer': 'poi_label',
        minzoom: 13,
        maxzoom: 16,
        filter: ['all',
          ['==', 'class', 'poi_label'],
          ['==', 'type', 'i_poi'],
          ['has', 'name']
        ],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 13, 11, 16, 13],
          'text-anchor': 'top',
          'text-offset': [0, 0.7],
          'text-padding': 4,
          'text-max-width': 8
        },
        paint: {
          'text-color': p.label_mid,
          'text-halo-color': p.label_halo,
          'text-halo-width': 1.3
        }
      },

      /* Regular POI labels (r_poi) - smaller, muted */
      {
        id: 'poi_label_regular',
        type: 'symbol',
        source: 'vector-tiles',
        'source-layer': 'poi_label',
        minzoom: 16,
        filter: ['all',
          ['==', 'class', 'poi_label'],
          ['==', 'type', 'r_poi'],
          ['has', 'name']
        ],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 14, 9, 16, 11],
          'text-anchor': 'top',
          'text-offset': [0, 0.6],
          'text-optional': true,
          'text-padding': 4,
          'text-max-width': 8
        },
        paint: {
          'text-color': p.label_muted,
          'text-halo-color': p.label_halo,
          'text-halo-width': 1.1
        }
      },

      /* Fallback POI label (covers any record without explicit class/type) */
      {
        id: 'poi_label_fallback',
        type: 'symbol',
        source: 'vector-tiles',
        'source-layer': 'poi_label',
        minzoom: 16,
        filter: ['all',
          ['has', 'name'],
          ['!has', 'type']
        ],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 14, 9, 16, 11],
          'text-anchor': 'top',
          'text-offset': [0, 0.6],
          'text-optional': true,
          'text-padding': 4,
          'text-max-width': 8
        },
        paint: {
          'text-color': p.label_muted,
          'text-halo-color': p.label_halo,
          'text-halo-width': 1.1
        }
      },

      /* House numbers (very high zoom only) */
      {
        id: 'housenum_label',
        type: 'symbol',
        source: 'vector-tiles',
        'source-layer': 'housenum',
        minzoom: 16,
        layout: {
          'text-field': ['coalesce', ['get', 'house_num'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': 9
        },
        paint: {
          'text-color': p.label_muted,
          'text-halo-color': p.label_halo,
          'text-halo-width': 1
        }
      },

      /* Motorway exit numbers / names (motorway_junction) */
      {
        id: 'motorway_exit_number',
        type: 'symbol',
        source: 'vector-tiles',
        'source-layer': 'motorway_junction',
        minzoom: 11,
        filter: ['has', 'ref'],
        layout: {
          'text-field': ['get', 'ref'],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 11, 9, 16, 11]
        },
        paint: {
          'text-color': '#ffffff',
          'text-halo-color': p.rd_motor_case,
          'text-halo-width': 2
        }
      },
      {
        id: 'motorway_exit_name',
        type: 'symbol',
        source: 'vector-tiles',
        'source-layer': 'motorway_junction',
        minzoom: 12,
        filter: ['all', ['has', 'name'], ['!has', 'ref']],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 12, 9, 16, 11],
          'text-offset': [0, 0.8]
        },
        paint: {
          'text-color': p.label_mid,
          'text-halo-color': p.label_halo,
          'text-halo-width': 1.2
        }
      },

      /* Hamlet / village labels */
      {
        id: 'place_label_hamlet',
        type: 'symbol',
        source: 'vector-tiles',
        'source-layer': 'place_label',
        filter: ['all',
          ['==', 'class', 'settlement'],
          ['in', 'type', 'hamlet', 'village']
        ],
        minzoom: 11,
        maxzoom: 16,
        layout: {
          'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 14, 12],
          'text-anchor': 'center'
        },
        paint: {
          'text-color': p.label_mid,
          'text-halo-color': p.label_halo,
          'text-halo-width': 1.1
        }
      },

      /* Town labels */
      {
        id: 'place_label_town',
        type: 'symbol',
        source: 'vector-tiles',
        'source-layer': 'place_label',
        filter: ['all',
          ['==', 'class', 'settlement'],
          ['==', 'type', 'town']
        ],
        minzoom: 8,
        maxzoom: 16,
        layout: {
          'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 8, 11, 14, 15],
          'text-anchor': 'center',
          'text-letter-spacing': 0.02
        },
        paint: { 'text-color': p.label_dark, 'text-halo-color': p.label_halo, 'text-halo-width': 1.3 }
      },

      /* City labels (italic, larger) */
      {
        id: 'place_label_city',
        type: 'symbol',
        source: 'vector-tiles',
        'source-layer': 'place_label',
        filter: ['all',
          ['==', 'class', 'settlement'],
          ['==', 'type', 'city']
        ],
        minzoom: 4,
        maxzoom: 16,
        layout: {
          'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
          'text-font': ['Open Sans Italic'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 4, 12, 8, 18, 12, 24, 16, 30],
          'text-anchor': 'center',
          'text-letter-spacing': 0.04
        },
        paint: { 'text-color': p.label_dark, 'text-halo-color': p.label_halo, 'text-halo-width': 1.5 }
      },

      /* State / region labels */
      {
        id: 'place_label_state',
        type: 'symbol',
        source: 'vector-tiles',
        'source-layer': 'place_label',
        filter: ['==', 'class', 'state'],
        minzoom: 4,
        maxzoom: 8,
        layout: {
          'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 4, 10, 7, 14],
          'text-anchor': 'center',
          'text-letter-spacing': 0.1,
          'text-transform': 'uppercase'
        },
        paint: {
          'text-color': p.label_muted,
          'text-halo-color': p.label_halo,
          'text-halo-width': 1.2
        }
      },

      /* Country labels (low zoom, uppercase) */
      {
        id: 'place_label_country',
        type: 'symbol',
        source: 'vector-tiles',
        'source-layer': 'place_label',
        filter: ['==', 'class', 'country'],
        minzoom: 0,
        maxzoom: 6,
        layout: {
          'text-field': ['coalesce', ['get', 'name_en'], ['get', 'name']],
          'text-font': ['Open Sans Italic'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 0, 9, 2, 12, 4, 14, 6, 16],
          'text-anchor': 'center',
          'text-letter-spacing': 0.12,
          'text-transform': 'uppercase'
        },
        paint: {
          'text-color': p.label_dark,
          'text-halo-color': p.label_halo,
          'text-halo-width': 1.5
        }
      }
    ]
  };
}

// Safety net: never let the loading overlay spin forever. If the map fails to
// fire its 'load' event (e.g. bad data, tile/network failure), hide the loader
// after a timeout so the user is not stuck on a blank loading screen.
function hideLoader() {
  var l = document.getElementById('map-loader');
  if (l && !l.classList.contains('hidden')) l.classList.add('hidden');
}
var loaderSafetyTimer = setTimeout(function () {
  hideLoader();
  try { console.warn('[MagicLane] Map did not finish loading within 15s — check data/console for errors.'); } catch (e) {}
}, 15000);

var map;
try {
  map = new maplibregl.Map({
    container: 'map',
    style: buildStyle(PALETTES[currentTheme]),
    center: [0, 0],
    zoom: 2,
    maxZoom: 16,
    pitch: 0,
    bearing: 0,
    antialias: true
  });
} catch (err) {
  hideLoader();
  try { console.error('[MagicLane] Failed to initialize the map:', err); } catch (e) {}
  throw err;
}

// Surface MapLibre runtime errors (tile fetch, style, source) to the console.
map.on('error', function (e) {
  try { console.error('[MagicLane] Map error:', (e && e.error && e.error.message) || e); } catch (err) {}
});

// Native MapLibre controls - navigation (zoom + compass), scale
map.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showCompass: true, showZoom: true }), 'bottom-right');
map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-right');

/* ZOOM INFO */
const zoomInfo = document.getElementById('zoom-info');
function updateZoom() {
  zoomInfo.innerText = \`Zoom: \${map.getZoom().toFixed(2)}\`;
}

/* ── Theme toggle ─────────────────────────────────────────────────── */
function toggleTheme() {
  currentTheme = currentTheme === 'light' ? 'dark' : 'light';
  const icon = document.getElementById('style-icon');
  if (icon) {
    if (currentTheme === 'dark') {
      icon.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>';
    } else {
      icon.innerHTML = '<circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"></path>';
    }
  }
  map.setStyle(buildStyle(PALETTES[currentTheme]));
  // Re-add overlays after style swap
  map.once('styledata', function() {
    addOverlays();
  });
}

/* ── Add overlays on map load ─────────────────────────────────────────────── */
function fitBoundsFromCoords(coords) {
  if (!coords || coords.length === 0) return;
  var bounds = new maplibregl.LngLatBounds(coords[0], coords[0]);
  coords.forEach(function(c) { bounds.extend(c); });
  map.fitBounds(bounds, { padding: 60, maxZoom: 16, duration: 600 });
}

/** Collect every overlay coordinate (all routes + all isochrones + markers). */
function collectAllCoords() {
  var all = [];
  routesData.forEach(function(r) { (r.coordinates || []).forEach(function(c) { all.push(c); }); });
  isochronesData.forEach(function(i) { (i.coordinates || []).forEach(function(c) { all.push(c); }); });
  geofencesData.forEach(function(g) { (g.coordinates || []).forEach(function(c) { all.push(c); }); });
  if (markersData) markersData.forEach(function(m) { if (m.coordinates) all.push(m.coordinates); });
  return all;
}

function fitToOverlays() {
  var all = collectAllCoords();
  if (all.length > 0) fitBoundsFromCoords(all);
}

function addOverlays() {
  // Draw every route as its own source so each can carry a distinct color. When several
  // routes overlap the same road, a fixed per-route pixel offset fans the shared segments
  // into parallel, individually visible lines instead of hiding all but the top one. The
  // offsets are centred on the true path so the bundle stays anchored to the road.
  // Alternative routes are drawn first, so they lie under the main routes: solid lines like
  // the main route, each in its own color, on the true path. Where an alternative shares the
  // road with its main route it is simply covered by it, and it shows where the two part.
  routesData.forEach(function(route, idx) {
    var srcId = 'route-' + idx;
    if (!route.alternative || map.getSource(srcId)) return;
    var color = route.color || ALTERNATIVE_ROUTE_COLOR;
    map.addSource(srcId, { type: 'geojson', data: { type: 'Feature', geometry: { type: 'LineString', coordinates: route.coordinates } } });
    map.addLayer({ id: srcId + '-glow', type: 'line', source: srcId, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': 14, 'line-opacity': 0.18, 'line-blur': 6 } });
    map.addLayer({ id: srcId + '-outline', type: 'line', source: srcId, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0f1f33', 'line-width': 7, 'line-opacity': 0.6 } });
    map.addLayer({ id: srcId + '-line', type: 'line', source: srcId, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': 4 } });
  });
  var routeCount = routesData.filter(function(r) { return !r.alternative; }).length;
  var ROUTE_OFFSET_STEP = 5;
  var mainIdx = -1;
  routesData.forEach(function(route, idx) {
    var srcId = 'route-' + idx;
    if (route.alternative) return;
    mainIdx += 1;
    if (map.getSource(srcId)) return;
    var color = route.color || DEFAULT_ROUTE_COLOR;
    var lineOffset = routeCount > 1 ? (mainIdx - (routeCount - 1) / 2) * ROUTE_OFFSET_STEP : 0;
    map.addSource(srcId, { type: 'geojson', data: { type: 'Feature', geometry: { type: 'LineString', coordinates: route.coordinates } } });
    map.addLayer({ id: srcId + '-glow', type: 'line', source: srcId, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': 14, 'line-opacity': 0.18, 'line-blur': 6, 'line-offset': lineOffset } });
    map.addLayer({ id: srcId + '-outline', type: 'line', source: srcId, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0f1f33', 'line-width': 7, 'line-opacity': 0.6, 'line-offset': lineOffset } });
    map.addLayer({ id: srcId + '-line', type: 'line', source: srcId, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': 4, 'line-offset': lineOffset } });
  });
  // Draw every isochrone polygon as its own source.
  isochronesData.forEach(function(iso, idx) {
    var srcId = 'isochrone-' + idx;
    if (map.getSource(srcId)) return;
    var color = iso.color || DEFAULT_ISOCHRONE_COLOR;
    map.addSource(srcId, { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [iso.coordinates] } } });
    map.addLayer({ id: srcId + '-fill', type: 'fill', source: srcId, paint: { 'fill-color': color, 'fill-opacity': 0.18 } });
    map.addLayer({ id: srcId + '-border', type: 'line', source: srcId, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': 2.5, 'line-opacity': 0.9 } });
  });
  // Draw every geofence polygon as its own source (dashed border to distinguish from isochrones).
  geofencesData.forEach(function(gf, idx) {
    var srcId = 'geofence-' + idx;
    if (map.getSource(srcId)) return;
    var color = gf.color || DEFAULT_GEOFENCE_COLOR;
    map.addSource(srcId, { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [gf.coordinates] } } });
    map.addLayer({ id: srcId + '-fill', type: 'fill', source: srcId, paint: { 'fill-color': color, 'fill-opacity': 0.16 } });
    map.addLayer({ id: srcId + '-border', type: 'line', source: srcId, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': 2.5, 'line-opacity': 0.95, 'line-dasharray': [2, 1.5] } });
  });
}

// Builds the lead-pin element for a spot shared by several points: a colored map pin with
// one thin halo ring behind it per hidden point. The points are never moved off the exact
// coordinate - each hidden point's color simply peeks out as a concentric ring around the
// pin, so it is clear that more than one point is stacked there.
function makeStackedPinElement(frontColor, ringColors) {
  // The colors go into a style value and into SVG markup below: hex colors only.
  frontColor = safeHexColor(frontColor, '#e53935');
  ringColors = ringColors.map(function(c) { return safeHexColor(c, '#e53935'); });
  var wrap = document.createElement('div');
  wrap.style.position = 'relative';
  wrap.style.width = '27px';
  wrap.style.height = '41px';
  wrap.style.overflow = 'visible';
  // Head centre of the pin within its 27x41 box (the tip sits at the bottom-centre anchor).
  var headCx = 13.5, headCy = 13.5;
  // Largest ring first so the smaller (inner) rings paint on top of the larger (outer) ones.
  for (var i = ringColors.length - 1; i >= 0; i--) {
    var d = 30 + (i + 1) * 8;
    var ring = document.createElement('div');
    ring.style.position = 'absolute';
    ring.style.width = d + 'px';
    ring.style.height = d + 'px';
    ring.style.left = (headCx - d / 2) + 'px';
    ring.style.top = (headCy - d / 2) + 'px';
    ring.style.borderRadius = '50%';
    ring.style.border = '3px solid ' + ringColors[i];
    ring.style.boxSizing = 'border-box';
    ring.style.background = 'rgba(255,255,255,0.15)';
    wrap.appendChild(ring);
  }
  var pin = document.createElement('div');
  pin.style.position = 'absolute';
  pin.style.left = '0';
  pin.style.top = '0';
  pin.innerHTML = '<svg width="27" height="41" viewBox="0 0 27 41" xmlns="http://www.w3.org/2000/svg">' +
    '<path d="M13.5 0C6.04 0 0 6.04 0 13.5 0 23.63 13.5 41 13.5 41S27 23.63 27 13.5C27 6.04 20.96 0 13.5 0z" fill="' + frontColor + '" stroke="#ffffff" stroke-width="1.5"/>' +
    '<circle cx="13.5" cy="13.5" r="5.2" fill="#ffffff" fill-opacity="0.92"/>' +
    '</svg>';
  wrap.appendChild(pin);
  return wrap;
}

// Runs once, when the style is ready for overlays. Not tied to 'load' alone: that waits for
// the base tiles, and a host that blocks or delays them would otherwise leave the overlays
// (which need no tiles) not drawn.
function onMapReady() {
  if (mapReady) return;
  mapReady = true;
  if (loaderSafetyTimer) { clearTimeout(loaderSafetyTimer); loaderSafetyTimer = null; }
  updateZoom();
  hideLoader();
  // Overlay data may have arrived before the map finished loading; draw it now.
  renderOverlays();
  if (pendingInput) { doApply(pendingInput); pendingInput = null; }
}
map.on('style.load', onMapReady);
map.on('load', onMapReady);

// A click on a route line (main or alternative) shows its label and summary. One handler for
// the whole map, looking up the line under the pointer, so redrawing the overlays never
// stacks handlers. Clicks on a marker are left to the marker's own popup.
var routePopup = null;
function routeAt(point) {
  var layers = [];
  routesData.forEach(function(r, i) { if (map.getLayer('route-' + i + '-line')) layers.push('route-' + i + '-line'); });
  if (layers.length === 0) return null;
  var hits = map.queryRenderedFeatures([[point.x - 5, point.y - 5], [point.x + 5, point.y + 5]], { layers: layers });
  if (!hits || hits.length === 0) return null;
  return routesData[parseInt(hits[0].layer.id.split('-')[1], 10)] || null;
}
map.on('click', function(e) {
  if (e.originalEvent && e.originalEvent.target !== map.getCanvas()) return;
  var route = routeAt(e.point);
  if (!route || !(route.label || route.info)) return;
  var box = document.createElement('div');
  var title = document.createElement('div');
  title.style.fontWeight = '600';
  title.textContent = route.label || 'Route';
  box.appendChild(title);
  if (route.info) {
    var body = document.createElement('div');
    body.style.whiteSpace = 'pre-wrap';
    body.style.marginTop = '2px';
    body.style.fontSize = '12px';
    body.textContent = route.info;
    box.appendChild(body);
  }
  if (routePopup) routePopup.remove();
  routePopup = new maplibregl.Popup({ offset: 8 }).setLngLat(e.lngLat).setDOMContent(box).addTo(map);
});
map.on('mousemove', function(e) {
  map.getCanvas().style.cursor = routeAt(e.point) ? 'pointer' : '';
});

// Draws the current overlay state onto the map. Idempotent: clears any overlays from a
// previous call first, so re-delivering tool-result data re-renders cleanly.
function renderOverlays() {
  if (!mapReady) return;
  clearRenderedOverlays();
  // Baseline view from the resolved center/zoom (used for location-only maps; overlay
  // maps fit to their own bounds below, overriding this).
  if (overlayCenter) {
    try { map.jumpTo({ center: overlayCenter, zoom: overlayZoom != null ? overlayZoom : 12 }); } catch (e) {}
  }
  try { addOverlays(); } catch (e) { try { console.error('[MagicLane] Failed to draw overlays:', e); } catch (err) {} }
  var hasLineOrPoly = routesData.length > 0 || isochronesData.length > 0 || geofencesData.length > 0;
  if (markersData && markersData.length > 0) {
    // Group markers by exact coordinate. A group with more than one member renders a single
    // lead pin plus a halo ring per additional point (so nothing is hidden behind the top
    // pin). activeMarkers stays index-aligned with markersData - every member index points
    // at its group's marker - so the results list / fly-to still resolve correctly.
    var markerGroups = {};
    var markerGroupOrder = [];
    markersData.forEach(function(mk, idx) {
      if (!mk || !mk.coordinates) return;
      var key = Number(mk.coordinates[0]).toFixed(5) + ',' + Number(mk.coordinates[1]).toFixed(5);
      if (!markerGroups[key]) { markerGroups[key] = []; markerGroupOrder.push(key); }
      markerGroups[key].push(idx);
    });
    activeMarkers.length = markersData.length;
    markerGroupOrder.forEach(function(key) {
      var idxs = markerGroups[key];
      var lead = markersData[idxs[0]];
      var leadColor = lead.color || '#e53935';
      var marker;
      if (idxs.length === 1) {
        // Popup shows the point's name plus its details line (address, distance, contact).
        marker = new maplibregl.Marker({ color: leadColor }).setLngLat(lead.coordinates).setPopup(new maplibregl.Popup({ offset: 25 }).setHTML(markerPopupEntry(lead))).addTo(map);
      } else {
        var ringColors = idxs.slice(1).map(function(i) { return markersData[i].color || '#e53935'; });
        // Several points at one spot are often the same place (e.g. a shared route origin),
        // so list each distinct point once (keyed by name) with its own details line.
        var seenLabels = {};
        var popupHtml = idxs
          .map(function(i) { return markersData[i]; })
          .filter(function(m) { var t = m.label || ''; if (!t || seenLabels[t]) return false; seenLabels[t] = true; return true; })
          .map(function(m) { return markerPopupEntry(m); })
          .join('<div style="height:1px;background:rgba(255,255,255,0.15);margin:6px 0;"></div>');
        marker = new maplibregl.Marker({ element: makeStackedPinElement(leadColor, ringColors), anchor: 'bottom' }).setLngLat(lead.coordinates).setPopup(new maplibregl.Popup({ offset: 25 }).setHTML(popupHtml)).addTo(map);
      }
      idxs.forEach(function(i) { activeMarkers[i] = marker; });
    });
  }
  // Fit to all overlays together so multi-overlay maps show everything.
  if (hasLineOrPoly) {
    fitToOverlays();
  } else if (markersData && markersData.length > 1) {
    fitBoundsFromCoords(markersData.map(function(m){ return m.coordinates; }));
  }
  var hasOverlay = hasLineOrPoly || (markersData && markersData.length > 1);
  var fitBtn = document.getElementById('fit-btn');
  if (fitBtn) fitBtn.style.display = hasOverlay ? 'flex' : 'none';
  var rBtn = document.getElementById('results-btn');
  var rCount = document.getElementById('results-count');
  if (markersData && markersData.length > 0) {
    if (rBtn) rBtn.style.display = 'flex';
    if (rCount) rCount.textContent = markersData.length;
  } else {
    if (rBtn) rBtn.style.display = 'none';
  }
  buildLegend();
}
map.on('zoom', updateZoom);

function buildLegend() {
  var rows = [];
  var hasRoute = routesData.length > 0;
  // One legend row per overlay, using each overlay's own color + label.
  routesData.forEach(function(r) { rows.push({ kind: 'line', color: routeColor(r), text: r.label || 'Route' }); });
  isochronesData.forEach(function(i) { rows.push({ kind: 'fill', color: i.color || DEFAULT_ISOCHRONE_COLOR, text: i.label || 'Reachable area' }); });
  geofencesData.forEach(function(g) { rows.push({ kind: 'fill', color: g.color || DEFAULT_GEOFENCE_COLOR, text: g.label || 'Geofence' }); });
  // For multi-overlay maps the overlay labels already identify everything, so skip the
  // per-marker semantic rows to avoid a cluttered legend. For single-overlay maps,
  // keep the original Origin/Destination/Departure/Result breakdown.
  // A route's alternatives are not overlays of their own: a route with alternatives still
  // gets the Origin/Destination rows.
  var mainRoutes = routesData.filter(function(r) { return !r.alternative; }).length;
  var multi = (mainRoutes + isochronesData.length + geofencesData.length) > 1;
  if (markersData && markersData.length > 0 && !multi) {
    var seenColors = [];
    markersData.forEach(function(m) { var c = m.color || '#e53935'; if (seenColors.indexOf(c) === -1) seenColors.push(c); });
    seenColors.forEach(function(c) {
      var label;
      if (c === '#4CAF50') {
        label = (hasRoute && seenColors.indexOf('#e53935') >= 0) ? 'Origin' : 'Start / End';
      } else if (c === '#e53935') {
        // Red marks a route's destination; on a location-only map it's the centered point.
        label = hasRoute ? 'Destination' : 'Center';
      } else if (c === '#1E88E5') {
        label = hasRoute ? 'Waypoint' : 'Result';
      } else if (c === '#7B1FA2') {
        label = 'Departure';
      } else {
        label = 'Location';
      }
      rows.push({ kind: 'fill', color: c, text: label });
    });
  }
  if (rows.length === 0) return;
  var legend = document.getElementById('legend');
  if (!legend) return;
  legend.innerHTML = rows.map(function(r) {
    var sc = r.kind === 'line' ? 'legend-swatch line' : 'legend-swatch';
    // Colors come from the server-side palette, but validate anyway so a data-driven
    // color can never break out of the style attribute; labels carry external place
    // names and must be escaped like every other DOM write.
    var safeColor = safeHexColor(r.color, '#888888');
    var st = r.kind === 'line' ? 'background:' + safeColor + ';' : 'background:' + safeColor + ';opacity:0.85;';
    return '<div class="legend-row"><div class="' + sc + '" style="' + st + '"></div><span class="legend-text">' + escapeHtml(r.text) + '</span></div>';
  }).join('');
  legend.style.display = 'block';
}

</script>
</body>
</html>`;
}
