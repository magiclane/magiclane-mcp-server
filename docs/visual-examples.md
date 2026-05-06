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

The **Interactive Map Tool** renders MagicLane vector tiles in a fully interactive, pan-and-zoom map widget powered by MapLibre GL JS. The HTML files below are self-contained demos that can be opened in any modern browser. They illustrate the four primary `display_type` modes described in the [Interactive Map section](../README.md#8-interactive-map) of the main README.

| Display Mode     | Example Prompt                                                                    | Demo File                                                                                                                                    |
| ---------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `routing`        | _"Show an interactive map of the driving route from Amsterdam to Brussels."_      | [interactive-map_routing.html](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/examples/interactive-map_routing.html)       |
| `isochrone`      | _"Show everywhere I can reach by car in 30 minutes from Berlin Central Station."_ | [interactive-map_isochrone.html](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/examples/interactive-map_isochrone.html)   |
| `round_trip`     | _"Show a 10 km jogging loop from Vondelpark on an interactive map."_              | [interactive-map_round_trip.html](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/examples/interactive-map_round_trip.html) |
| `search_results` | _"Show me restarants near the Schönbrunn Museum on an interactive map."_          | [interactive-map_search.html](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/docs/examples/interactive-map_search.html)         |

> **Tip:** To preview a demo locally, clone the repository and open the corresponding `.html` file in a browser, or serve the `docs/examples/` directory with any static HTTP server (e.g. `npx serve docs/examples`).

---

For the full list of tools, parameters, and prompt examples, see the [main README](https://github.com/magiclane/magiclane-mcp-server/blob/HEAD/README.md).
