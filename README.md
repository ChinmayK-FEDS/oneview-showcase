# OneView stall screen: design directions

Design exploration for the OneView desktop screen at the FEDS stall. Five versions, one shared simulated story.

- `index.html`: gallery and review notes
- `a-evidence/`: A, camera wall, merged evidence table, detail drawer, timeline
- `b-landscape/`: B, terraced landscape, numbered 5-step bar, two camera windows (ground node's 4 cameras; drone shows Away / Focused), "What has been detected" list, sized for a 27" monitor
- `c-blueprint-light/`, `d-blueprint-night/`, `e-summit/`: C, D and E, B in the wall-flex and print styles, built by `tools/build_themes.py` from B's page
- `assets/core.js`: the scripted simulation. Its state follows the shape of `GET /api/unified` on the drone station (port 8791), so a chosen screen can be pointed at the real `/ws` by swapping the data source.
- `assets/render.js`: simulated camera pictures, 2D shared map, 3D terrain
- `assets/tokens.css`: colours, type, simulation banner

Run: open `index.html` in a browser, or serve the folder (`python -m http.server`). GitHub Pages: Settings > Pages > deploy from `main`, root.

Controls on each screen: left and right arrows step the story, space pauses, `?kiosk` hides the controls, `?t=30` starts at 30 s.

Everything here is simulated and marked so on screen. The system only observes and cues; a person decides.
