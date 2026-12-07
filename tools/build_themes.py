"""Build the blueprint-themed copies of direction B from b-landscape/index.html.

Run from the repo root:  python3 tools/build_themes.py
The pages share b-landscape/landscape.js; only the theme (CSS + window.OV_THEME) differs,
so a fix to B's layout or story lands in every theme on the next build.
"""
import pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = (ROOT / "b-landscape" / "index.html").read_text()

FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lexend:wght@300..700&family=Doto:wght@900&display=swap">'

LOGO = '<div class="logo"><span class="feds">FEDS</span><span class="ov">OneView</span></div>'

COMMON_CSS = """
  /* ---- blueprint theme, shared ---- */
  .stage.bp { font-family: "Lexend", "Segoe UI", sans-serif; letter-spacing: .01em; }
  .stage.bp .step h1 { font-weight: 600; letter-spacing: -.005em; font-size: 58px; }
  .stage.bp .logo { gap: 16px; }
  .stage.bp .feds { font-family: "Doto", monospace; font-weight: 900; font-size: 30px; letter-spacing: .14em; padding: 4px 10px 4px 14px; line-height: 1; }
  .stage.bp .ov { font-size: 30px; font-weight: 600; }
  .stage.bp .tagline { position: absolute; right: 56px; top: 54px; font-size: 18px; z-index: 6; }
  .stage.bp .top .clock { margin-left: auto; margin-right: 0; }
"""

THEMES = {
    "c-blueprint-light": dict(
        title="OneView · C · Blueprint light",
        cls="bp light",
        css="""
  .stage.light { background: #f5f8fc; color: #12355a; --mute: #4a6788; --steel: #2a7396; --lilac: #6a4fc4; --both: #18874f; --attn: #b06a00; --high: #d1342b; }
  .light .scrim { background: radial-gradient(120% 100% at 0% 0%, rgba(245,248,252,.97) 45%, rgba(245,248,252,0) 100%); }
  .light .glass { background: #ffffff; backdrop-filter: none; border: 1px solid #c3d4e8; box-shadow: 0 1px 3px rgba(18,53,90,.10), 0 12px 32px rgba(18,53,90,.14); }
  .light .feds { background: #1d4f80; color: #fff; }
  .light .ov { color: #1d4f80; }
  .light .tagline { color: #1d4f80; }
  .light .top .clock { color: #1d4f80; }
  .light .chip { color: #12355a; background: #fff; border-color: #c9d8ea; }
  .light .chip small { color: #4a6788; }
  .light .chip.next { color: #4a6788; }
  .light .step .of { color: #3b5c80; }
  .light .step h1 { color: #12355a; }
  .light .step p { color: #1f3f63; }
  .light .win .lbl { color: #12355a; }
  .light .win .lbl span { color: #4a6788; }
  .light .win .cap { color: #12355a; }
  .light .win .cap small { color: #3b5c80; }
  .light .q small { background: rgba(255,255,255,.92); color: #12355a; }
  .light .q.hit { outline-color: #2a7396; }
  .light .q.hit small { background: #2a7396; color: #fff; }
  .light .dots::before { background: #d6e2f0; }
  .light .dots em { background: #fff; border-color: #9fb6d1; color: #4a6788; }
  .light .dots .done em { background: var(--both); border-color: var(--both); }
  .light .dots .now em { background: var(--attn); border-color: var(--attn); }
  .light .dots .done em { color: #fff; }
  .light .dots .now em { color: #3a2300; box-shadow: 0 0 0 6px rgba(176,106,0,.18), 0 0 22px rgba(176,106,0,.35); }
  .light .dots span { color: #4a6788; }
  .light .dots .done span { color: #1f3f63; }
  .light .dots .now span { color: #12355a; }
  .light .dots button:hover em { box-shadow: 0 0 0 4px #1d4f8030; }
  .light .mode em { border-color: #c3d4e8; color: #4a6788; }
  .light .mode em.on { background: var(--lilac); border-color: var(--lilac); color: #fff; }
  .light .mode em.go { border-color: var(--lilac); color: var(--lilac); }
  .light .det li { border-top-color: #dbe6f2; }
  .light .det .h { color: #12355a; }
  .light .det li.focus { background: rgba(209,52,43,.06); box-shadow: inset 0 0 0 1.5px rgba(209,52,43,.5); }
  .light #lead { stroke: #1d4f8080; }
""",
        theme="""{
  mode: "wire", font: "Lexend", glow: false,
  bg: ["#f5f8fc", "#f5f8fc", "#f1f6fb", "#eef4fa"], grid: ["rgba(29,79,128,.05)", "rgba(29,79,128,.09)"], fade: "245,248,252",
  line: (k, a) => `rgba(${Math.round(80 - 50 * k)},${Math.round(130 - 60 * k)},${Math.round(200 - 80 * k)},${(0.36 + 0.45 * k) * a})`,
  slab: ["rgba(214,230,247,.7)", "rgba(29,79,128,.22)", "rgba(29,79,128,.5)"],
  COL: { both: [24, 135, 79], ground: [42, 115, 150], drone: [106, 79, 196] },
  LIGHT: { both: "#13703f", ground: "#205f7e", drone: "#5a40b0" },
  text: "#12355a", halo: "rgba(245,248,252,.95)", gnLabel: "#12355a", droneLabel: "#3d2a8a", droneSub: "#5a4a9a",
  ring: "rgba(29,79,128,.7)", gnFill: "#1d4f80", droneLine: "106,79,196", droneStroke: "#5a40b0", droneFill: "#6a4fc4",
  restrictFill: "rgba(209,52,43,.08)", restrictLine: "#d1342b", focusRing: "#12355a", brackets: "#d1342b"
}""",
    ),
    "d-blueprint-night": dict(
        title="OneView · D · Blueprint night",
        cls="bp night",
        css="""
  .stage.night { background: #08132e; color: #eef3ff; --mute: #a9bde6; --steel: #8cc6ee; --lilac: #c3b0ff; --both: #6fe0a0; --attn: #f2b34a; --high: #ff5a4f; }
  .night .scrim { background: radial-gradient(120% 100% at 0% 0%, rgba(8,19,46,.97) 45%, rgba(8,19,46,0) 100%); }
  .night .glass { background: rgba(12,28,68,.95); backdrop-filter: blur(12px); border: 1px solid rgba(120,170,255,.34); box-shadow: 0 2px 6px rgba(2,6,20,.55), 0 18px 46px rgba(2,6,20,.7); }
  .night .feds { background: #fff; color: #0b1a3e; }
  .night .ov, .night .tagline { color: #eef3ff; }
  .night .chip { color: #eef3ff; background: rgba(20,40,90,.6); border-color: rgba(110,160,255,.3); }
  .night .chip small { color: #a9bde6; }
  .night .step .of { color: #c2d2f2; }
  .night .step p { color: #dfe8fb; }
  .night .win .lbl, .night .win .cap { color: #eef3ff; }
  .night .win .cap small { color: #c2d2f2; }
  .night .q small { background: rgba(8,19,46,.85); }
  .night .q.hit small { background: #2f6fb0; color: #fff; }
  .night .dots::before { background: rgba(110,160,255,.22); }
  .night .dots em { background: #0b1a3e; border-color: rgba(140,180,255,.5); color: #c2d2f2; }
  .night .dots .done em { background: var(--both); border-color: var(--both); color: #06140d; }
  .night .dots .now em { background: var(--attn); border-color: var(--attn); color: #1d1100; }
  .night .dots span { color: #b3c4e8; }
  .night .dots .done span { color: #dfe8fb; }
  .night .dots .now span { color: #fff; }
  .night .mode em { border-color: rgba(140,180,255,.35); color: #a9bde6; }
  .night .mode em.on { background: var(--lilac); border-color: var(--lilac); color: #160c33; }
  .night .mode em.go { border-color: var(--lilac); color: var(--lilac); }
  .night .det li { border-top-color: rgba(120,170,255,.18); }
  .night .det li.focus { background: rgba(255,90,79,.12); box-shadow: inset 0 0 0 1.5px rgba(255,90,79,.6); }
  .night #lead { stroke: rgba(150,190,255,.55); }
""",
        theme="""{
  mode: "wire", font: "Lexend", glow: true,
  bg: ["#071129", "#0a1636", "#0b1a3e", "#071129"], grid: ["rgba(90,140,255,.05)", "rgba(90,140,255,.09)"], fade: "8,19,46",
  line: (k, a) => `rgba(${Math.round(40 + 90 * k)},${Math.round(110 + 90 * k)},255,${(0.3 + 0.45 * k) * a})`,
  slab: ["rgba(30,80,200,.22)", "rgba(80,150,255,.28)", "rgba(110,175,255,.85)"],
  COL: { both: [111, 224, 160], ground: [140, 198, 238], drone: [195, 176, 255] },
  LIGHT: { both: "#a6f2c6", ground: "#c4e2f6", drone: "#ddd1ff" },
  text: "#f2f6ff", halo: "rgba(7,17,41,.94)", gnLabel: "#e3efff", droneLabel: "#efe8ff", droneSub: "#d1c4ff",
  ring: "rgba(140,198,238,.85)", gnFill: "#8cc6ee", droneLine: "195,176,255", droneStroke: "#e0d6ff", droneFill: "#c3b0ff",
  restrictFill: "rgba(255,90,79,.12)", restrictLine: "#ff5a4f", focusRing: "#ffffff", brackets: "#ff5a4f"
}""",
    ),
}

for slug, t in THEMES.items():
    h = SRC
    h = re.sub(r"<title>.*?</title>", f"<title>{t['title']}</title>", h)
    h = h.replace('<link rel="stylesheet" href="../assets/tokens.css', FONTS + '\n<link rel="stylesheet" href="../assets/tokens.css', 1)
    h = h.replace("</style>", COMMON_CSS + t["css"] + "</style>", 1)
    h = h.replace('<div class="stage">', f'<div class="stage {t["cls"]}">', 1)
    h = re.sub(r'<div class="logo">.*?OneView</div>', LOGO, h, count=1, flags=re.S)
    h = h.replace('<div class="clock" id="clock"></div>', '<div class="clock" id="clock"></div>', 1)
    h = h.replace('<script src="landscape.js', f'<script>window.OV_THEME = {t["theme"]};</script>\n<script src="../b-landscape/landscape.js', 1)
    out = ROOT / slug
    out.mkdir(exist_ok=True)
    (out / "index.html").write_text(h)
    print("built", slug)
