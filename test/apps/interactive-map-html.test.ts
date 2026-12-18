/**
 * SPDX-FileCopyrightText: 2025-2026 Magic Lane International B.V. <info@magiclane.com>
 * SPDX-License-Identifier: Apache-2.0
 */

import { createContext, runInContext } from 'node:vm';
import { describe, it, expect, vi } from 'vitest';
import { getInteractiveMapTemplate } from '../../src/apps/interactive-map-html.js';

vi.mock('../../src/config/env.js', () => ({
  config: {
    MAGICLANE_API_KEY: 'test-api-key-123',
    HTTP_TIMEOUT_SECONDS: 30,
  },
}));

// The template is STATIC (no per-call data). Overlay data is delivered at runtime via
// the MCP Apps tool-result notification, so these tests assert on the shell + the
// client-side data-application wiring, not on baked-in overlay data.
const html = getInteractiveMapTemplate();

describe('getInteractiveMapTemplate', () => {
  it('should return a valid HTML string', () => {
    expect(typeof html).toBe('string');
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('</html>');
  });

  it('should embed the API key in the tile URL', () => {
    expect(html).toContain('authToken=test-api-key-123');
  });

  it('should include the MagicLane vector tile endpoint', () => {
    expect(html).toContain('api.magiclane.net/api/v1/tiles');
  });

  it('should include MapLibre GL JS script tag and CSS link', () => {
    expect(html).toContain('https://unpkg.com/maplibre-gl');
    // Pinned by hash (subresource integrity): a changed file on the CDN is refused, not run.
    expect(html).toMatch(/maplibre-gl\.js" integrity="sha384-[A-Za-z0-9+/=]+" crossorigin="anonymous"/);
    expect(html).toMatch(
      /maplibre-gl\.css" rel="stylesheet" integrity="sha384-[A-Za-z0-9+/=]+" crossorigin="anonymous"/
    );
    expect(html).toContain('openmaptiles-fonts@31a304b8e2fdf210404c18605a5998ef1ae08175/');
    expect(html).toContain('maplibre-gl.css');
  });

  it('should include the glyph font CDN URL', () => {
    expect(html).toContain('cdn.jsdelivr.net');
  });

  // ── MCP Apps protocol wiring ────────────────────────────────────────────────

  it('should include the MCP Apps postMessage protocol methods, incl. tool-result', () => {
    expect(html).toContain('ui/initialize');
    expect(html).toContain('ui/notifications/initialized');
    expect(html).toContain('ui/notifications/size-changed');
    expect(html).toContain('ui/notifications/tool-input');
    // The new data path: overlay data arrives via tool-result -> structuredContent.
    expect(html).toContain('ui/notifications/tool-result');
  });

  it('should apply overlay data from the tool result structuredContent', () => {
    expect(html).toContain('function applyToolResult');
    expect(html).toContain('params.structuredContent');
    expect(html).toContain('function applyOverlayData');
  });

  it('should (re)draw overlays idempotently so re-delivered data renders cleanly', () => {
    expect(html).toContain('function renderOverlays');
    expect(html).toContain('function clearRenderedOverlays');
  });

  // ── Static defaults: the template ships NO overlay data ──────────────────────

  it('should default all overlay data to empty (no baked-in data)', () => {
    expect(html).toContain('var routeData = null;');
    expect(html).toContain('var isochroneData = null;');
    expect(html).toContain('var markersData = [];');
    expect(html).toContain('var routeInfoData = null;');
    expect(html).toContain('var routesData = [];');
    expect(html).toContain('var isochronesData = [];');
    expect(html).toContain('var geofencesData = [];');
  });

  it('should embed no overlay by default and escape an embedded one', () => {
    expect(html).toContain('var initialOverlay = /*ML_OVERLAY_START*/null/*ML_OVERLAY_END*/;');
    const withData = getInteractiveMapTemplate({
      center: [2.35, 48.85],
      zoom: 12,
      markers: [{ coordinates: [2.35, 48.85], label: '</script><b>x' }],
    });
    expect(withData).toContain('/*ML_OVERLAY_START*/{"center":[2.35,48.85]');
    expect(withData).not.toContain('</script><b>x');
    expect(withData).toContain('\\u003c/script\\u003e');
  });

  it('should offer a Download as HTML button that embeds the current overlay', () => {
    expect(html).toContain('id="export-btn"');
    // The file carries the API key in its tile URL, so the button says so before anyone shares it.
    expect(html).toContain('data-tip="Download as HTML (contains your API key)"');
    expect(html).toContain('function exportHtml()');
    expect(html).toContain('function buildExportHtml()');
    expect(html).toContain("mcpRequest('ui/download-file'");
    expect(html).toContain("link.download = 'magiclane-map.html'");
  });

  describe('the Download button, run with a stand-in page', () => {
    /** The download functions of the page's script, as the browser would run them. */
    const script = ((): string => {
      const start = html.indexOf('function buildExportHtml()');
      const end = html.indexOf('// ── Map tile source');
      expect(start).toBeGreaterThan(-1);
      expect(end).toBeGreaterThan(start);
      return html.slice(start, end);
    })();

    type Answer = { result?: { isError?: boolean }; error?: { code: number; message?: string } };
    interface Page {
      /** File names asked of the host, in order. */
      requests: string[];
      /** How often the page tried an ordinary browser download. */
      browserDownloads: number;
      /** The lines of the notice now shown; empty when there is none. */
      notice: string[];
      /** Labels of the notice's buttons. */
      buttons: string[];
      /** The HTML sent to the host or to the browser. */
      exported: string;
      click: () => void;
      /** The host answers the pending request, `afterMs` after it was sent. */
      answer: (answer: Answer, afterMs?: number) => void;
      /** The wait for a host that does not answer runs out. */
      timeOut: () => void;
    }

    const page = (options: { hostDownloads: boolean | null; standalone?: boolean; savedCopy?: string }): Page => {
      const state = { requests: [] as string[], browserDownloads: 0, notice: [] as string[], buttons: [] as string[] };
      const timers: ((() => void) | null)[] = [];
      const element = (tag: string): any => ({
        tag,
        style: {},
        children: [] as any[],
        setAttribute: () => undefined,
        appendChild(child: any) {
          this.children.push(child);
        },
        remove: () => undefined,
        addEventListener: () => undefined,
        select: () => undefined,
        click: () => {
          state.browserDownloads++;
        },
      });
      const texts = (node: any, tag: string): string[] =>
        node.children.flatMap((child: any) => [
          ...(child.tag === tag && child.textContent ? [child.textContent] : []),
          ...texts(child, tag),
        ]);
      const parent = {};
      const window: any = { parent };
      if (options.standalone) window.parent = window;
      const context: any = {
        window,
        document: {
          getElementById: () => null,
          createElement: element,
          execCommand: () => true,
          body: {
            appendChild(node: any) {
              if (node.id !== 'download-notice') return;
              state.notice = texts(node, 'div');
              state.buttons = texts(node, 'button');
            },
          },
        },
        URL: { createObjectURL: () => 'blob:map', revokeObjectURL: () => undefined },
        Blob: class {},
        navigator: {},
        console,
        Date,
        Object,
        JSON,
        String,
        setTimeout: (callback: () => void) => timers.push(callback),
        clearTimeout: (id: number) => {
          timers[id - 1] = null;
        },
        pristineHtml: '<html>/*ML_OVERLAY_START*/null/*ML_OVERLAY_END*/</html>',
        currentOverlay: { zoom: 12, ...(options.savedCopy && { savedCopy: options.savedCopy }) },
        downloadRequestId: -1,
        downloadFallbackTimer: null,
        hostCanDownload: options.hostDownloads,
        downloadHtml: '',
        downloadSentAt: 0,
        downloadAsText: false,
        requestCount: 0,
      };
      context.mcpRequest = (method: string, params: any): number => {
        expect(method).toBe('ui/download-file');
        const { uri, text, mimeType } = params.contents[0].resource;
        expect(params.contents[0].type).toBe('resource');
        expect(mimeType).toBe(uri.endsWith('.txt') ? 'text/plain' : 'text/html');
        expect(text).toBe(context.downloadHtml);
        state.requests.push(uri.replace('file:///', ''));
        return ++context.requestCount;
      };
      createContext(context);
      runInContext(script, context);
      return {
        get requests() {
          return state.requests;
        },
        get browserDownloads() {
          return state.browserDownloads;
        },
        get notice() {
          return state.notice;
        },
        get buttons() {
          return state.buttons;
        },
        get exported() {
          return context.downloadHtml as string;
        },
        click: () => context.exportHtml(),
        answer: (answer, afterMs = 0) => {
          // What the page's message handler does before it hands the answer over.
          context.downloadRequestId = -1;
          context.downloadFallbackTimer = null;
          context.downloadSentAt -= afterMs;
          context.onHostDownloadAnswer(answer);
        },
        timeOut: () => timers.find((timer) => timer)?.(),
      };
    };

    it('downloads in the browser when the map is opened as a file, with no host to ask', () => {
      const map = page({ hostDownloads: null, standalone: true });
      map.click();

      expect(map.requests).toEqual([]);
      expect(map.browserDownloads).toBe(1);
      expect(map.notice).toEqual([]);
    });

    it('asks the app to save the file, once, and says when the download started', () => {
      const map = page({ hostDownloads: true, savedCopy: '/home/me/maps/map-1.html' });
      map.click();
      map.click(); // the app's dialog is still open

      expect(map.requests).toEqual(['magiclane-map.html']);
      expect(map.notice).toEqual(['Confirm the download in the dialog of the app.']);
      // The server's own path means nothing in a file that is saved elsewhere.
      expect(map.exported).toContain('"zoom":12');
      expect(map.exported).not.toContain('savedCopy');

      map.answer({ result: {} }, 5000);
      expect(map.notice).toEqual(['Download started. The file contains your Magic Lane API key.']);
      expect(map.browserDownloads).toBe(0);

      map.click();
      expect(map.requests).toHaveLength(2);
    });

    it('offers the map as a text file when the app refuses the HTML file at once', () => {
      const map = page({ hostDownloads: true });
      map.click();
      map.answer({ result: { isError: true } });
      expect(map.requests).toEqual(['magiclane-map.html', 'magiclane-map.html.txt']);

      map.answer({ result: {} }, 3000);
      expect(map.notice[0]).toContain('Saved as magiclane-map.html.txt. Remove ".txt" from its name');

      // Refused a second time: no third attempt, and the other ways are named.
      const refused = page({ hostDownloads: true });
      refused.click();
      refused.answer({ result: { isError: true } });
      refused.answer({ result: { isError: true } });
      expect(refused.requests).toHaveLength(2);
      expect(refused.notice[0]).toBe('The download did not finish: it was cancelled, or the app refused the file.');
    });

    it('does not ask again when the user cancels in the dialog, and names the saved copy', () => {
      const map = page({ hostDownloads: true, savedCopy: '/home/me/maps/map-1.html' });
      map.click();
      map.answer({ result: { isError: true } }, 4000);

      expect(map.requests).toEqual(['magiclane-map.html']);
      expect(map.browserDownloads).toBe(0);
      expect(map.notice).toEqual([
        'The download did not finish: it was cancelled, or the app refused the file.',
        'A copy of this map is already saved on the computer that runs the Magic Lane server:',
        '/home/me/maps/map-1.html',
        'You can also copy the page and save it as a file named magiclane-map.html. It contains your Magic Lane API key.',
      ]);
      expect(map.buttons).toEqual(['Copy file path', 'Copy map HTML', 'Close']);
    });

    it('says what else to do when the app has no download, instead of doing nothing', () => {
      const map = page({ hostDownloads: false });
      map.click();
      map.answer({ error: { code: -32601, message: 'Method not found' } });

      expect(map.browserDownloads).toBe(1);
      expect(map.notice[0]).toBe(
        'This app did not save the file (Method not found). If no download started, it does not allow a map ' +
          'shown inside a conversation to download files.'
      );
      expect(map.buttons).toEqual(['Copy map HTML', 'Close']);

      const silent = page({ hostDownloads: null });
      silent.click();
      silent.timeOut();
      expect(silent.browserDownloads).toBe(1);
      expect(silent.notice[0]).toMatch(/^This app did not save the file\. If no download started/);

      const noReason = page({ hostDownloads: false });
      noReason.click();
      noReason.answer({ error: { code: -32000 } });
      expect(noReason.notice[0]).toMatch(/^This app did not save the file\. /);
    });
  });

  it('should draw overlays once the style is ready, without waiting for base tiles', () => {
    expect(html).toContain("map.on('style.load', onMapReady);");
    expect(html).toContain("map.on('load', onMapReady);");
  });

  it('should explain an empty map when the host sends no data', () => {
    expect(html).toContain('No map data received from the host.');
  });

  it('should keep host messages that arrive before the main script listens', () => {
    expect(html).toContain('window.__mlEarlyMessages = [];');
    expect(html.indexOf('__mlEarlyListener')).toBeLessThan(html.indexOf('maplibre-gl.js'));
    expect(html).toContain('.forEach(handleHostMessage)');
  });

  it('should initialize the map at a neutral view (data recentres it later)', () => {
    expect(html).toContain('center: [0, 0]');
    expect(html).toContain('zoom: 2');
    expect(html).toContain('maxZoom: 16');
  });

  // ── Structural DOM + render functions (unchanged by the data-path change) ────

  it('should include the map container and zoom-info elements', () => {
    expect(html).toContain('id="map"');
    expect(html).toContain('id="zoom-info"');
  });

  it('should include the vector tile source configuration', () => {
    expect(html).toContain("'vector-tiles'");
    expect(html).toContain("type: 'vector'");
  });

  it('should include the Extra info panel and its builders', () => {
    expect(html).toContain('id="info-btn"');
    expect(html).toContain('id="info-panel"');
    expect(html).toContain('function toggleInfo()');
    expect(html).toContain('function collectInfoSections');
    expect(html).toContain('function renderInfoPanel');
    expect(html).toContain('>Extra info<');
    expect(html).not.toContain('>Route Info<');
    expect(html).toContain("header: 'Geofence'");
  });

  it('should include the fit-to-bounds helper', () => {
    expect(html).toContain('function fitBoundsFromCoords');
  });

  it('should include the per-index overlay rendering loop', () => {
    expect(html).toContain('routesData.forEach');
    expect(html).toContain('isochronesData.forEach');
    expect(html).toContain('geofencesData.forEach');
    expect(html).toContain("'route-' + idx");
    expect(html).toContain("'isochrone-' + idx");
    expect(html).toContain("'geofence-' + idx");
  });

  it('should fan overlapping route lines apart with a centred per-route line-offset', () => {
    expect(html).toContain("'line-offset': lineOffset");
    expect(html).toContain('routeCount > 1 ? (mainIdx - (routeCount - 1) / 2) * ROUTE_OFFSET_STEP : 0');
  });

  it('should draw alternative routes as solid lines under the main routes, without fanning them', () => {
    const alternatives = html.indexOf('if (!route.alternative || map.getSource(srcId)) return;');
    const mains = html.indexOf('if (route.alternative) return;');
    expect(alternatives).toBeGreaterThan(-1);
    expect(mains).toBeGreaterThan(alternatives);
    const block = html.slice(alternatives, mains);
    expect(block).toContain("paint: { 'line-color': color, 'line-width': 4 } });");
    expect(block).not.toContain('line-dasharray');
    expect(block).not.toContain('line-offset');
    expect(html).toContain('var routeCount = routesData.filter(function(r) { return !r.alternative; }).length;');
    expect(html).toContain("var ALTERNATIVE_ROUTE_COLOR = '#34d399';");
  });

  it('should give every route a line row in the legend and keep the Origin/Destination rows', () => {
    expect(html).toContain("rows.push({ kind: 'line', color: routeColor(r), text: r.label || 'Route' });");
    expect(html).toContain('var multi = (mainRoutes + isochronesData.length + geofencesData.length) > 1;');
  });

  it('should show the label and summary of a clicked route line with one map-wide handler', () => {
    expect(html).toContain('function routeAt(point)');
    expect(html).toContain("map.on('click', function(e) {");
    expect(html).toContain('if (e.originalEvent && e.originalEvent.target !== map.getCanvas()) return;');
    expect(html).toContain('body.textContent = route.info;');
    expect(html).toContain('if (routePopup) { routePopup.remove(); routePopup = null; }');
  });

  it('should render coincident points as one lead pin with a colored halo ring per hidden point', () => {
    expect(html).toContain('function makeStackedPinElement(frontColor, ringColors)');
    expect(html).toContain("ring.style.border = '3px solid ' + ringColors[i]");
    expect(html).toContain('makeStackedPinElement(leadColor, ringColors)');
    expect(html).toContain('markerGroups[key].push(idx)');
    expect(html).toContain('seenLabels');
    expect(html).not.toContain('computeMarkerOffsets');
    expect(html).not.toContain('MARKER_OPACITY');
  });

  it('should render each search result with a secondary details line in the list and popup', () => {
    expect(html).toContain('result-item-sub');
    expect(html).toContain('mk.secondary');
    expect(html).toContain('function markerPopupEntry(mk)');
    expect(html).toContain('markerPopupEntry(lead)');
  });

  it('should escape externally-sourced text written to the DOM', () => {
    expect(html).toContain('function escapeHtml');
  });

  describe('tool result without the full overlay', () => {
    // Runs the widget's own result handler against a stand-in for the drawing function.
    function run(initialOverlay: unknown, params: unknown): unknown[] {
      const html = getInteractiveMapTemplate();
      const body = (name: string) => {
        const start = html.indexOf(`function ${name}(`);
        return html.slice(start, html.indexOf('\n}', start) + 2);
      };
      const applied: unknown[] = [];
      new Function(
        'initialOverlay',
        'applyOverlayData',
        'params',
        `${body('applyToolResult')}\n${body('isSameMap')}\napplyToolResult(params);`
      )(initialOverlay, (data: unknown) => applied.push(data), params);
      return applied;
    }
    const summary = { center: [4.6, 51.6], zoom: 10, displayLabel: 'Amsterdam - Brussels', routeInfo: '213.0 km' };
    const overlay = {
      ...summary,
      routeCoordinates: [
        [4.9, 52.37],
        [4.35, 50.85],
      ],
    };

    it('keeps the drawn map when the host forwards only the summary of the same map', () => {
      expect(run(overlay, { structuredContent: summary })).toEqual([]);
    });

    it('draws the summary when it describes another map, or nothing is drawn yet', () => {
      const other = { ...summary, routeInfo: '90.0 km' };
      expect(run(overlay, { structuredContent: other })).toEqual([other]);
      expect(run(overlay, { structuredContent: { ...summary, center: [0, 0] } })).toHaveLength(1);
      expect(run(overlay, { structuredContent: { ...summary, displayLabel: undefined } })).toHaveLength(1);
      expect(run(null, { structuredContent: summary })).toEqual([summary]);
    });

    it('draws the full overlay whenever the host forwards it', () => {
      expect(run(overlay, { structuredContent: summary, _meta: { 'magiclane/overlay': overlay } })).toEqual([overlay]);
      expect(run(null, { _meta: { 'magiclane/overlay': overlay } })).toEqual([overlay]);
      expect(run(overlay, {})).toEqual([]);
      expect(run(overlay, null)).toEqual([]);
    });
  });

  describe('untrusted input (messages and colors)', () => {
    /** The widget's own source of a function, to run it here as the browser would. */
    const widgetFunction = (name: string): ((...args: any[]) => any) => {
      const start = html.indexOf(`function ${name}(`);
      expect(start).toBeGreaterThan(-1);
      const end = html.indexOf('\n}\n', start) + 2;
      return new Function(`${html.slice(start, end)}; return ${name};`)();
    };

    it('listens only to the host window, also before the main script runs', () => {
      expect(html).toContain(
        'window.__mlEarlyListener = function (event) { if (event.source === window.parent) window.__mlEarlyMessages.push(event.data); };'
      );
      expect(html).toContain(
        "window.addEventListener('message', function(event) { if (isFromHost(event)) handleHostMessage(event.data); });"
      );
      // No other listener passes a message on unchecked.
      expect(html.match(/addEventListener\('message'/g)).toHaveLength(2);

      const parent = {};
      const isFromHost = new Function(
        'window',
        `${html.slice(html.indexOf('function isFromHost('), html.indexOf('\n}\n', html.indexOf('function isFromHost(')) + 2)}; return isFromHost;`
      )({ parent });
      expect(isFromHost({ source: parent })).toBe(true);
      expect(isFromHost({ source: {} })).toBe(false);
      expect(isFromHost({ source: null })).toBe(false);
      expect(isFromHost(undefined)).toBe(false);
    });

    it('accepts hex colors only', () => {
      const safeHexColor = widgetFunction('safeHexColor');

      for (const color of ['#e53935', '#FFF', '#3d9bff59']) expect(safeHexColor(color, '#000000')).toBe(color);
      for (const color of [
        'red',
        '#12',
        '#e53935" onload="alert(1)',
        '#fff;background:url(https://evil.example/x)',
        '"><img src=x onerror=alert(1)>',
        'javascript:alert(1)',
        '',
        null,
        undefined,
        123456,
        { toString: () => '#ffffff' },
      ]) {
        expect(safeHexColor(color, '#000000')).toBe('#000000');
      }
    });

    it('drops a color that is not a hex color from the overlay entries, and keeps the rest of the entry', () => {
      const safeHexColor = widgetFunction('safeHexColor');
      const source = html.slice(
        html.indexOf('function withSafeColors('),
        html.indexOf('\n}\n', html.indexOf('function withSafeColors(')) + 2
      );
      const withSafeColors = new Function('safeHexColor', `${source}; return withSafeColors;`)(safeHexColor);
      const hostile = { label: 'A', coordinates: [1, 2], color: '"><script>alert(1)</script>' };
      const entries = [{ label: 'B', color: '#34d399' }, hostile, { label: 'C' }, null, 'text'];

      expect(withSafeColors(entries)).toEqual([
        { label: 'B', color: '#34d399' },
        { label: 'A', coordinates: [1, 2] },
        { label: 'C' },
        null,
        'text',
      ]);
      // The data it was given is left as it was.
      expect(hostile.color).toContain('<script>');
    });

    it('checks the colors of every overlay kind when data arrives', () => {
      expect(html).toContain('markersData = Array.isArray(d.markers) ? withSafeColors(d.markers) : [];');
      expect(html).toContain('routesData = Array.isArray(d.routes) ? withSafeColors(d.routes) : [];');
      expect(html).toContain('isochronesData = Array.isArray(d.isochrones) ? withSafeColors(d.isochrones) : [];');
      expect(html).toContain('geofencesData = Array.isArray(d.geofences) ? withSafeColors(d.geofences) : [];');
    });

    it('never builds HTML from an unchecked color', () => {
      // The results list is built from DOM nodes; the pin and the panels use checked colors.
      expect(html).not.toContain(`style="background:' + color + '"`);
      expect(html).toContain("dot.style.background = safeHexColor(mk.color, '#e53935');");
      expect(html).toContain("frontColor = safeHexColor(frontColor, '#e53935');");
      expect(html).toContain("ringColors = ringColors.map(function(c) { return safeHexColor(c, '#e53935'); });");
      expect(html).toContain("var safeColor = safeHexColor(r.color, '#888888');");
      expect(html).toContain(`style="color:' + safeHexColor(s.color, '#888888') + '"`);
    });
  });
});
