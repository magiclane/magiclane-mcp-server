# Visual Examples

This document showcases visual outputs produced by the Magic Lane MCP Server's rendering tools. It complements the text-only example prompts in the [main README](../README.md) with rendered map images for the **Static Map Renderer** and live HTML demos for the **Interactive Map**.

---

## Static Map Renderer

The **Renderer Tool** generates static map images of calculated routes, isochrones, round trips, and custom map views using the Magic Lane rendering service. Each example below corresponds to a prompt described in the [Static Map Renderer section](../README.md#7-static-map-renderer) of the main README.

### Route Representation

> _"I'm at 10 Downing Street, London - please show a driving route to St Paul's Cathedral."_

![Route representation Overview](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/images/route.png?raw=true)

### Round Trip Representation

> _"Visualize a 5.5km jogging route starting from the Rijksmuseum in Amsterdam."_

![Round trip representation Overview](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/images/round-trip.png?raw=true)

### Isochrone Representation

> _"Please display a map of Paris with a 15-minute walking isochrone."_

![Isochrone representation Overview](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/images/isochrone.png?raw=true)

### Static Map Representation

> _"Display a wide view of Miami, including beach and the Art Deco Historic District."_

![Static map representation Overview](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/images/static-map.png?raw=true)

---

## Interactive Map

The **Interactive Map Tool** renders MagicLane vector tiles in a fully interactive, pan-and-zoom map widget powered by MapLibre GL JS. The HTML files below are self-contained demos that can be opened in any modern browser (replace the `authToken=YOUR_MAGICLANE_API_KEY` placeholder in the tile URL with your own key first). They illustrate the `display_type` modes described in the [Interactive Map section](../README.md#8-interactive-map) of the main README; a single call can also combine several overlays (e.g. multiple routes, or a route plus an isochrone plus geofences), each drawn in its own color.

| Display Mode     | Example Prompt                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Demo File                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `routing`        | _"Show three routes from Camp Nou (Carrer d'Arístides Maillol 12, Barcelona) to Sagrada Família (Carrer de Mallorca 401) — walking, cycling, and driving — on the same map."_                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | [interactive-map_routing.html](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/examples/interactive-map_routing.html)       |
| `isochrone`      | _"Show everywhere I can reach by car in 30 minutes from Berlin Central Station."_                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | [interactive-map_isochrone.html](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/examples/interactive-map_isochrone.html)   |
| `round_trip`     | _"Give a 10 km jogging loop from Vondelpark as an interactive map."_                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | [interactive-map_round_trip.html](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/examples/interactive-map_round_trip.html) |
| `search_results` | _"Show me restaurants near the Schönbrunn Museum on an interactive map."_                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | [interactive-map_search.html](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/examples/interactive-map_search.html)         |
| `geofence`       | _"Create two service areas in London and render the interactive map: a 2 km circle around the City, a rectangle covering Camden."_                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | [interactive-map_geofences.html](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/examples/interactive-map_geofences.html)   |
| `path`           | _"Plot a line on an interactive map, label it 'Delivery run', using [[11.8793, 46.4372], [11.8775, 46.4355], [11.8760, 46.4335], [11.8750, 46.4310], [11.8755, 46.4285], [11.8765, 46.4260], [11.8755, 46.4235], [11.8740, 46.4215], [11.8720, 46.4195], [11.8695, 46.4180], [11.8665, 46.4170], [11.8635, 46.4165], [11.8605, 46.4160], [11.8575, 46.4155], [11.8550, 46.4145], [11.8530, 46.4130], [11.8515, 46.4110], [11.8505, 46.4085], [11.8500, 46.4060], [11.8490, 46.4035], [11.8475, 46.4015], [11.8455, 46.3995], [11.8435, 46.3975], [11.8415, 46.3955], [11.8395, 46.3935], [11.8375, 46.3915], [11.8355, 46.3895], [11.8335, 46.3875], [11.8320, 46.3855], [11.8310, 46.3835], [11.8290, 46.3820]] coordinates."_ | [interactive-map_path.html](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/examples/interactive-map_path.html)             |

> **Tip:** To preview a demo locally, clone the repository and open the corresponding `.html` file in a browser, or serve the `docs/examples/` directory with any static HTTP server (e.g. `npx serve docs/examples`).

### Injecting Your API Key

The demos ship with an `authToken=YOUR_MAGICLANE_API_KEY` placeholder in the vector-tile URL. Replace it in all demo files at once instead of editing each one by hand.

**Linux / macOS / Git Bash** (uses the `MAGICLANE_API_KEY` environment variable):

```bash
sed -i "s/authToken=YOUR_MAGICLANE_API_KEY/authToken=${MAGICLANE_API_KEY}/g" docs/examples/*.html
```

**Windows PowerShell:**

```powershell
Get-ChildItem docs\examples\*.html | ForEach-Object {
  (Get-Content $_ -Raw) -replace 'authToken=YOUR_MAGICLANE_API_KEY', "authToken=$env:MAGICLANE_API_KEY" | Set-Content $_
}
```

---

For the full list of tools, parameters, and prompt examples, see the [main README](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/README.md).
