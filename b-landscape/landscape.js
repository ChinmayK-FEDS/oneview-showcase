(function () {
  const $ = (s) => document.querySelector(s);
  const { clamp } = OV.util;
  const hero = $("#hero").getContext("2d");
  const DEF = {
    mode: "points", font: "Archivo", glow: true,
    COL: { both: [114, 215, 158], ground: [143, 182, 204], drone: [188, 166, 238] },
    LIGHT: { both: "#9ff0c0", ground: "#c4dcea", drone: "#dccfff" },
    text: "#f2f7f6", halo: "rgba(4,10,12,.92)", gnLabel: "#e4f0f6", droneLabel: "#ece6ff", droneSub: "#d2c6f5",
    ring: "rgba(143,182,204,.85)", gnFill: "#8fb6cc", droneLine: "188,166,238", droneStroke: "#ddd2ff", droneFill: "#bca6ee",
    restrictFill: "rgba(241,171,61,.2)", restrictLine: "#f1ab3d", focusRing: "#fff", brackets: null,
    bg: ["#050b0d", "#081619", "#0a1b1f", "#060f12"], grid: null, fade: "5,11,13",
    line: null, slab: null,
  };
  const TH = Object.assign({}, DEF, window.OV_THEME || {});
  if (TH.boxes) OV.BOXCOL = TH.boxes; // detection boxes drawn over the camera pictures

  /* ---------- terraced landscape: low rolling ground in levels, all inside the frame ---------- */
  function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const fbm = (x, y) => { let s = 0, a = 1, f = 1; for (let o = 0; o < 4; o++) { s += a * vnoise(x * f, y * f); a *= 0.5; f *= 2.03; } return s / 1.875; };
  const sstep = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  const RELIEF = (window.OV_THEME && window.OV_THEME.relief) || 0; // extra rolling ground, so contour lines have something to follow
  function raw(e, n) {
    const wob = (fbm(e * 0.02 + 3, n * 0.02) - 0.5) * 30;           // terrace edges wander
    const lv = 6 * sstep(n + wob, 34, 42) + 6 * sstep(n + wob * 0.8, 70, 78) + 5 * sstep(n + wob * 0.6, 104, 112);
    const sides = 6 * sstep(Math.abs(e) + wob, 70, 92) + 4 * sstep(Math.abs(e) + wob, 120, 140);
    const roll = (fbm(e * 0.05, n * 0.05) - 0.5) * 3;
    const r = Math.hypot(e, (n - 6) * 1.2);
    return Math.max(0, lv + sides + roll * sstep(r, 20, 40)) * sstep(r, 18, 32) + (RELIEF ? 0 : (fbm(e * 0.08, n * 0.08) - 0.5) * 1.2); // fine grain only for the point/wire looks
  }
  function height(e, n) {
    const r = Math.hypot(e, (n - 6) * 1.2), h = raw(e, n) + RELIEF * (fbm(e * 0.035 + 7, n * 0.035 + 2) - 0.35) * sstep(r, 16, 34); // the site itself stays flat
    if (RELIEF) return h; // contour map: smooth ground, no steps
    const q = Math.round(h / 3) * 3; return q + (h - q) * 0.3; // gentle steps
  }

  const PTS = [];
  if (!(window.OV_THEME && /wire|contour/.test(window.OV_THEME.mode))) for (let n = -30; n <= 150; n += n < 30 ? 1.1 : 0.9) for (let e = -175; e <= 175; e += n < 30 ? 1.2 : 0.95) {
    const je = e + (hash(e, n) - 0.5) * 1.6, jn = n + (hash(n, e) - 0.5) * 1.6;
    const h = height(je, jn);
    const edge = clamp(Math.abs(height(je, jn + 1.2) - h) + Math.abs(height(je + 1.2, jn) - h), 0, 3) / 3; // brighten level edges
    PTS.push([je, jn, h, edge]);
  }

  // the scene sits low-left, in the open space under the step text and left of the detections list
  const SX = 760, SY = 880; // centre of the lit 3D area on screen
  const cam = OV.makeCam({ e: 16, n: -112, z: 40, yaw: 0, pitch: 11, fov: 60, cy: 650 }, 1920, 1080);
  const off = document.createElement("canvas"); off.width = 1920; off.height = 1080;
  const octx = off.getContext("2d");
  const COL = TH.COL, LIGHT = TH.LIGHT;

  /* ---------- pan + zoom: one 2D view transform over the whole 3D scene ---------- */
  const VIEW = { z: 1, x: 0, y: 0 };
  let viewVer = 0, lastInput = -1e9, dirty = false;
  const vset = (ctx) => ctx.setTransform(VIEW.z, 0, 0, VIEW.z, VIEW.x, VIEW.y);
  const toView = (p) => ({ x: VIEW.z * p.x + VIEW.x, y: VIEW.z * p.y + VIEW.y });

  function renderLand(st) {
    octx.clearRect(0, 0, 1920, 1080);
    const bg = octx.createLinearGradient(0, 0, 0, 1080);
    [0, 0.55, 0.8, 1].forEach((k, i) => bg.addColorStop(k, TH.bg[i]));
    octx.fillStyle = bg; octx.fillRect(0, 0, 1920, 1080);
    if (TH.grid) { // blueprint paper
      octx.strokeStyle = TH.grid[0]; octx.lineWidth = 1;
      for (let x = 0; x <= 1920; x += 24) { octx.beginPath(); octx.moveTo(x + 0.5, 0); octx.lineTo(x + 0.5, 1080); octx.stroke(); }
      for (let y = 0; y <= 1080; y += 24) { octx.beginPath(); octx.moveTo(0, y + 0.5); octx.lineTo(1920, y + 0.5); octx.stroke(); }
      octx.strokeStyle = TH.grid[1];
      for (let x = 0; x <= 1920; x += 120) { octx.beginPath(); octx.moveTo(x + 0.5, 0); octx.lineTo(x + 0.5, 1080); octx.stroke(); }
      for (let y = 0; y <= 1080; y += 120) { octx.beginPath(); octx.moveTo(0, y + 0.5); octx.lineTo(1920, y + 0.5); octx.stroke(); }
    }
    octx.save();
    if (TH.mode === "contour") renderContour(st); else { vset(octx); TH.mode === "wire" ? renderWire(st) : renderPoints(st); }
    octx.restore();
    const vg0 = TH.fade; // the fade stays fixed on screen so the panels always sit on dark
    octx.save(); octx.translate(SX, SY + 10); octx.scale(1, 0.58);
    const vg = octx.createRadialGradient(0, 0, 420, 0, 0, 1050);
    vg.addColorStop(0, `rgba(${vg0},0)`); vg.addColorStop(0.6, `rgba(${vg0},.45)`); vg.addColorStop(1, `rgba(${vg0},.96)`);
    octx.fillStyle = vg; octx.fillRect(-1400, -2600, 2800, 5200); octx.restore();
  }

  const fallAt = (x, y) => { const fx = (x - SX) / 950, fy = (y - SY) / 420; return clamp(1.35 - Math.sqrt(fx * fx + fy * fy), 0, 1); };

  /* blueprint wireframe: a slab of ground drawn as a grid, like the wall flexes */
  const W = { e0: -84, e1: 84, n0: -30, n1: 132, step: 4, sub: 1.5, base: -7 };
  function renderWire(st) {
    if (TH.glow) octx.globalCompositeOperation = "lighter";
    const seg = (pts, base) => {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i]; if (!a || !b) continue;
        const f = fallAt((a.x + b.x) / 2, (a.y + b.y) / 2); if (f <= 0) continue;
        octx.strokeStyle = TH.line(clamp((a.h + b.h) / 36, 0, 1), f * base); octx.beginPath(); octx.moveTo(a.x, a.y); octx.lineTo(b.x, b.y); octx.stroke();
      }
    };
    const P = (e, n) => { const h = height(e, n), v = cam.p(e, n, h); return v && Object.assign(v, { h }); };
    octx.lineWidth = 1;
    // front face of the slab
    const top = [], bot = [];
    for (let e = W.e0; e <= W.e1; e += W.sub) { top.push(P(e, W.n0)); bot.push(cam.p(e, W.n0, W.base)); }
    if (top.every(Boolean) && bot.every(Boolean)) {
      octx.beginPath(); top.forEach((v, i) => (i ? octx.lineTo(v.x, v.y) : octx.moveTo(v.x, v.y))); for (let i = bot.length - 1; i >= 0; i--) octx.lineTo(bot[i].x, bot[i].y); octx.closePath();
      octx.fillStyle = TH.slab[0]; octx.fill();
      octx.strokeStyle = TH.slab[1];
      for (let e = W.e0; e <= W.e1; e += W.step) { const a = P(e, W.n0), b = cam.p(e, W.n0, W.base); if (a && b) { octx.beginPath(); octx.moveTo(a.x, a.y); octx.lineTo(b.x, b.y); octx.stroke(); } }
      octx.lineWidth = 1.6; octx.strokeStyle = TH.slab[2];
      octx.beginPath(); bot.forEach((v, i) => (i ? octx.lineTo(v.x, v.y) : octx.moveTo(v.x, v.y))); octx.stroke();
      octx.lineWidth = 1;
    }
    for (let n = W.n0; n <= W.n1; n += W.step) { const row = []; for (let e = W.e0; e <= W.e1; e += W.sub) row.push(P(e, n)); seg(row, 1); }
    for (let e = W.e0; e <= W.e1; e += W.step) { const col = []; for (let n = W.n0; n <= W.n1; n += W.sub) col.push(P(e, n)); seg(col, 0.8); }
    // things glow on the ground
    for (const th of st.things) {
      const c = COL[th.status], v = cam.p(th.e, th.n, height(th.e, th.n)); if (!v) continue;
      const r = Math.max(14, v.s * 5), gr = octx.createRadialGradient(v.x, v.y, 0, v.x, v.y, r);
      gr.addColorStop(0, `rgba(${c},.45)`); gr.addColorStop(1, `rgba(${c},0)`);
      octx.save(); octx.translate(v.x, v.y); octx.scale(1, 0.35); octx.translate(-v.x, -v.y); octx.fillStyle = gr; octx.beginPath(); octx.arc(v.x, v.y, r, 0, 7); octx.fill(); octx.restore();
    }
    octx.globalCompositeOperation = "source-over";
  }

  /* contour map: lines of equal height, like the level lines on a survey map. Drawn once, reused. */
  let CCACHE = null;
  let CSEGS = null;
  function contourSegs() {
    const out = [];
    const E0 = -150, E1 = 150, N0 = -30, N1 = 150, D = 1;
    const nx = Math.round((E1 - E0) / D) + 1, ny = Math.round((N1 - N0) / D) + 1;
    const H = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = height(E0 + i * D, N0 + j * D);
    const step = TH.contourStep || 1;
    let hmax = 0; for (const v of H) hmax = Math.max(hmax, v);
    for (let L = step * 0.5, li = 0; L < hmax; L += step, li++) {
      const major = li % 5 === 4;
      const segs = [];
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const a = H[j * nx + i], b = H[j * nx + i + 1], d = H[(j + 1) * nx + i], cc = H[(j + 1) * nx + i + 1];
        const k = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (cc > L ? 2 : 0) | (d > L ? 1 : 0);
        if (k === 0 || k === 15) continue;
        const e = E0 + i * D, n = N0 + j * D, t = (p, q) => (L - p) / (q - p);
        const top = [e + D * t(a, b), n], right = [e + D, n + D * t(b, cc)], bot = [e + D * t(d, cc), n + D], left = [e, n + D * t(a, d)];
        const P = { 1: [[left, bot]], 2: [[bot, right]], 3: [[left, right]], 4: [[top, right]], 5: [[left, top], [bot, right]], 6: [[top, bot]], 7: [[left, top]],
          8: [[left, top]], 9: [[top, bot]], 10: [[top, right], [left, bot]], 11: [[top, right]], 12: [[left, right]], 13: [[bot, right]], 14: [[left, bot]] }[k];
        for (const [p, q] of P) segs.push(p, q);
      }
      for (let s2 = 0; s2 < segs.length; s2 += 2) {
        const p = segs[s2], q = segs[s2 + 1];
        const v1 = cam.p(p[0], p[1], L), v2 = cam.p(q[0], q[1], L); if (!v1 || !v2) continue;
        const f = fallAt((v1.x + v2.x) / 2, (v1.y + v2.y) / 2); if (f <= 0) continue;
        const near = clamp(1.25 - v1.z / 260, 0.45, 1);
        out.push([v1.x, v1.y, v2.x, v2.y, TH.contour(clamp(L / 18, 0, 1), major, f * near), major ? 1.5 : 1]);
      }
    }
    return out;
  }
  function contourLayer() {
    CSEGS = CSEGS || contourSegs();
    const c = document.createElement("canvas"); c.width = 1920; c.height = 1080;
    const cx = c.getContext("2d"); cx.lineCap = "round"; vset(cx);
    for (const [x1, y1, x2, y2, col, w] of CSEGS) { cx.strokeStyle = col; cx.lineWidth = w / Math.sqrt(VIEW.z); cx.beginPath(); cx.moveTo(x1, y1); cx.lineTo(x2, y2); cx.stroke(); }
    c.v = { ...VIEW }; c.ver = viewVer;
    return c;
  }
  function renderContour(st) {
    // redraw the lines sharp once the visitor stops moving; while moving, stretch the last drawing
    if (!CCACHE || (CCACHE.ver !== viewVer && performance.now() - lastInput > 180)) CCACHE = contourLayer();
    const cv = CCACHE.v, zr = VIEW.z / cv.z;
    octx.setTransform(zr, 0, 0, zr, VIEW.x - zr * cv.x, VIEW.y - zr * cv.y);
    octx.drawImage(CCACHE, 0, 0);
    vset(octx);
    octx.globalCompositeOperation = "lighter";
    for (const th of st.things) {
      const c = COL[th.status], v = cam.p(th.e, th.n, height(th.e, th.n)); if (!v) continue;
      const r = Math.max(16, v.s * 5), gr = octx.createRadialGradient(v.x, v.y, 0, v.x, v.y, r);
      gr.addColorStop(0, `rgba(${c},.4)`); gr.addColorStop(1, `rgba(${c},0)`);
      octx.save(); octx.translate(v.x, v.y); octx.scale(1, 0.35); octx.translate(-v.x, -v.y); octx.fillStyle = gr; octx.beginPath(); octx.arc(v.x, v.y, r, 0, 7); octx.fill(); octx.restore();
    }
    octx.globalCompositeOperation = "source-over";
  }

  /* the point landscape never changes, so it is drawn once into pixels and reused; only the glows move */
  let PCACHE = null;
  function pointLayer() {
    const c = document.createElement("canvas"); c.width = 1920; c.height = 1080;
    const cx = c.getContext("2d"), img = cx.createImageData(1920, 1080), buf = img.data;
    for (const [e, n, h, edge] of PTS) {
      const v = cam.p(e, n, h); if (!v || v.x < 0 || v.x > 1918 || v.y < 0 || v.y > 1078) continue;
      const k = clamp(h / 18, 0, 1);
      const [r, g, b] = TH.ptCol ? TH.ptCol(k, edge) : [20 + 90 * k, 95 + 110 * k, 110 + 90 * k];
      const fx = (v.x - SX) / 950, fy = (v.y - SY) / 420, fall = clamp(1.35 - Math.sqrt(fx * fx + fy * fy), 0, 1); // the 3D space
      const a = clamp((0.24 + 0.36 * k + 0.6 * edge) * clamp(1.3 - v.z / 320, 0.55, 1) * fall, 0, 1); // quiet behind the text and windows
      if (a <= 0) continue;
      const sz = v.s * 0.32 > 1.4 ? 2 : 1, x0 = v.x | 0, y0 = v.y | 0;
      for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) {
        const i = ((y0 + dy) * 1920 + x0 + dx) * 4;
        buf[i] = Math.min(255, buf[i] + r * a); buf[i + 1] = Math.min(255, buf[i + 1] + g * a); buf[i + 2] = Math.min(255, buf[i + 2] + b * a); buf[i + 3] = 255;
      }
    }
    cx.putImageData(img, 0, 0);
    return c;
  }
  function renderPoints(st) {
    PCACHE = PCACHE || pointLayer();
    octx.globalCompositeOperation = "lighter";
    octx.drawImage(PCACHE, 0, 0);
    for (const th of st.things) { // a soft glow of the thing's colour on the ground under it
      const c = COL[th.status], v = cam.p(th.e, th.n, height(th.e, th.n)); if (!v) continue;
      const r = Math.max(16, v.s * 5), gr = octx.createRadialGradient(v.x, v.y, 0, v.x, v.y, r);
      gr.addColorStop(0, `rgba(${c},.5)`); gr.addColorStop(1, `rgba(${c},0)`);
      octx.save(); octx.translate(v.x, v.y); octx.scale(1, 0.35); octx.translate(-v.x, -v.y); octx.fillStyle = gr; octx.beginPath(); octx.arc(v.x, v.y, r, 0, 7); octx.fill(); octx.restore();
    }
    octx.globalCompositeOperation = "source-over";
  }

  // every label on the landscape gets a dark halo so it reads over the points
  function label(ctx, text, x, y, font, color, align = "left") {
    ctx.font = font.replace(/Archivo.*$/, TH.font + ", Archivo, sans-serif"); ctx.textAlign = align; ctx.lineJoin = "round";
    ctx.lineWidth = 6; ctx.strokeStyle = TH.halo; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y); ctx.textAlign = "left";
  }

  // the overlay is projected through the view, but drawn at its normal size: zooming moves things apart, text stays readable
  const vp = (e, n, h) => { const v = cam.p(e, n, h); return v && Object.assign({}, v, { x: VIEW.z * v.x + VIEW.x, y: VIEW.z * v.y + VIEW.y, s: v.s * VIEW.z }); };
  function ring(ctx, ce, cn, rad) {
    ctx.beginPath(); let on = false;
    for (let a = 0; a <= 360; a += 4) {
      const e = ce + rad * Math.sin(a * Math.PI / 180), n = cn + rad * Math.cos(a * Math.PI / 180);
      const v = vp(e, n, height(e, n) + 0.15); if (!v) { on = false; continue; }
      on ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y); on = true;
    }
  }

  function overlay(st, pulse) {
    const ctx = hero, S = OV.SITE, dp = st.drone_pose;
    ring(ctx, 0, 0, S.node.reach); ctx.setLineDash([8, 7]); ctx.strokeStyle = TH.ring; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
    const ra = S.restricted, q = [[ra.e0, ra.n0], [ra.e1, ra.n0], [ra.e1, ra.n1], [ra.e0, ra.n1]].map(([e, n]) => vp(e, n, 0.1));
    if (q.every(Boolean)) { ctx.beginPath(); q.forEach((v, i) => (i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y))); ctx.closePath(); ctx.fillStyle = TH.restrictFill; ctx.fill(); ctx.strokeStyle = TH.restrictLine; ctx.lineWidth = 2; ctx.stroke(); }
    const gn = vp(0, 0, 1.4);
    if (gn) {
      ctx.fillStyle = TH.gnFill; ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = (k * 60 + 30) * Math.PI / 180; const x = gn.x + 12 * Math.cos(a), y = gn.y + 6 * Math.sin(a); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.closePath(); ctx.fill();
      label(ctx, "Ground node", gn.x - 20, gn.y + 6, "600 21px Archivo", TH.gnLabel, "right");
    }
    const dv = vp(dp.e, dp.n, dp.alt), dg = vp(dp.e, dp.n, 0);
    if (dv && dg) {
      ctx.strokeStyle = `rgba(${TH.droneLine},.45)`; ctx.setLineDash([2, 5]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(dv.x, dv.y); ctx.lineTo(dg.x, dg.y); ctx.stroke(); ctx.setLineDash([]);
      if (st.payload.gimbal_follow || st.awayTarget) {
        const f = st.payload.gimbal_follow ? st.focus : st.awayTarget, fv = vp(f.e, f.n, 1);
        if (fv) { ctx.strokeStyle = `rgba(${TH.droneLine},.95)`; ctx.lineWidth = 2.2; ctx.setLineDash([9, 7]); ctx.lineDashOffset = -st.t * 20; ctx.beginPath(); ctx.moveTo(dv.x, dv.y); ctx.lineTo(fv.x, fv.y); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0; }
      }
      ctx.save(); ctx.translate(dv.x, dv.y); ctx.strokeStyle = TH.droneStroke; ctx.fillStyle = TH.droneFill; ctx.lineWidth = 2.4;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(sx * 18, sy * 9); ctx.stroke(); ctx.beginPath(); ctx.ellipse(sx * 18, sy * 9, 10, 3.2, 0, 0, 7); ctx.stroke(); });
      ctx.beginPath(); ctx.arc(0, 0, 6, 0, 7); ctx.fill(); ctx.restore();
      // labels go on the side away from the camera line, so the line never runs through them
      const tg = st.payload.gimbal_follow ? st.focus : st.awayTarget, tv = tg && vp(tg.e, tg.n, 1), lft = tv && tv.x > dv.x && tv.y > dv.y + 20 && !st.payload.gimbal_follow;
      const lx = lft ? dv.x - 34 : dv.x + 34, al = lft ? "right" : "left";
      label(ctx, "Drone node", lx, dv.y + 2, "600 21px Archivo", TH.droneLabel, al);
      label(ctx, `${dp.alt} m up · ${st.droneMode}`, lx, dv.y + 26, "500 18px Archivo", TH.droneSub, al);
    }
    let focusPt = null;
    for (const th of st.things) {
      const hb = height(th.e, th.n), b = vp(th.e, th.n, hb), top = vp(th.e, th.n, hb + 4.5);
      if (!b || !top) continue;
      const cs = `rgb(${COL[th.status]})`, isF = th === st.focus;
      ctx.strokeStyle = cs; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      if (isF && pulse != null) { ctx.globalAlpha = 1 - pulse; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(b.x, b.y, 12 + pulse * 80, (12 + pulse * 80) * 0.28, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.fillStyle = cs; ctx.beginPath(); ctx.arc(top.x, top.y, isF ? 9 : 6, 0, 7); ctx.fill();
      if (isF) {
        ctx.strokeStyle = TH.focusRing; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(top.x, top.y, 14, 0, 7); ctx.stroke(); focusPt = top;
        if (TH.brackets) { // corner brackets around the thing that needs a person, as on the wall flexes
          const x0 = top.x - 30, y0 = top.y - 26, x1 = top.x + 30, y1 = b.y + 14, k = 12;
          ctx.strokeStyle = TH.brackets; ctx.lineWidth = 2.6;
          [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]].forEach(([x, y, sx, sy]) => { ctx.beginPath(); ctx.moveTo(x, y + sy * k); ctx.lineTo(x, y); ctx.lineTo(x + sx * k, y); ctx.stroke(); });
        }
      }
      else {
        label(ctx, th.guess ? "Possible soldier?" : th.what, top.x + 12, top.y + 2, "600 21px Archivo", TH.text);
        label(ctx, OV.statusWord[th.status], top.x + 12, top.y + 26, "500 18px " + TH.font + ", Archivo, sans-serif", LIGHT[th.status]);
      }
    }
    return focusPt;
  }

  /* ---------- story text for this screen: plain words ---------- */
  const STEP_TEXT = [
    { title: "Ground node spots someone", line: "Its LiDAR picks up movement 3 m away. Camera 1 sees a person, 83% sure. They are inside the restricted area." },
    { title: "Drone is called over", line: "The drone was away, watching the far side. The ground node asks it to come and look. Nobody pressed a button." },
    { title: "Drone takes a closer look", line: "It zooms in on the person and checks again every half second. It keeps the best pictures." },
    { title: "Both nodes agree", line: "The ground node checks the same spot. Both see the same person, 0.4 m apart." },
    { title: "One shared picture", line: "Everything both nodes saw is now one record, 99% sure, ready for whoever is on watch." },
  ];
  const SHORT = ["Spot", "Call drone", "Zoom in", "Cross-check", "Report"];

  /* ---------- the drone's two states: away (own patrol) and focused (when asked) ---------- */
  const AWAY = { e: -30, n: -6 }, HERE = { e: -7, n: -22 };
  function placeDrone(st) {
    const k = st.step === 0 ? 0 : st.step === 1 ? OV.util.ease(clamp(st.p * 1.25, 0, 1)) : 1;
    const dp = st.drone_pose;
    const we = dp.e - OV.SITE.drone.e, wn = dp.n - OV.SITE.drone.n; dp.e = OV.util.lerp(AWAY.e, HERE.e, k) + we; dp.n = OV.util.lerp(AWAY.n, HERE.n, k) + wn;
    st.droneMode = st.step === 0 ? "away" : st.step === 1 ? (k < 1 ? "on its way" : "focused") : "focused";
    st.awayTarget = st.step === 0 ? st.things.find((x) => x.id === "M26") : null;
  }

  /* ---------- windows ---------- */
  const dcam = OV.hiDPI($("#dcam"));
  const quads = [...document.querySelectorAll("#quad .q")].map((el) => ({ el, c: OV.hiDPI(el.querySelector("canvas")) }));
  $("#dots").innerHTML = SHORT.map((t, i) => `<button data-i="${i}" title="Go to step ${i + 1}"><span><em>${i + 1}</em>${t}</span><i><b></b></i></button>`).join("");
  const dots = [...$("#dots").children];
  const modes = [...document.querySelectorAll("#dmode em")];
  let frame = 0, listKey = "";

  const CV = { both: "--both", ground: "--steel", drone: "--lilac" };
  const WHO = { both: "Ground + drone", ground: "Ground node", drone: "Drone only" };
  function row(th, st) {
    const isF = th === st.focus;
    let name = th.guess ? "Possible soldier?" : th.what, why = th.why, conf = th.combined_conf, who = WHO[th.status];
    if (isF && !th.ground.verified) { name = "Something moving"; conf = null; who = "Ground node, checking"; }
    if (th.id === "M27") why = "Walking beyond the road";
    if (th.id === "M26") why = "Outside the ground node's range";
    if (th.id === "M31") why = "Holding a long object, a guess";
    return `<li class="${isF ? "focus" : ""}"><i style="background:var(${CV[th.status]})"></i>
      <div><b>${name}</b><small class="${isF ? "why" : ""}">${why}</small></div>
      <div class="n"><b style="color:var(${CV[th.status]})">${conf == null ? "…" : OV.pct(conf)}</b><small>${who}</small></div></li>`;
  }

  /* ---------- visual detection panel options (?det=bars | ring | line): less text, the guess settles into one answer ---------- */
  const DETV = new URLSearchParams(location.search).get("det") || TH.det || null;
  const ICO = {
    person: '<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2.6"/><path d="M8.5 22l1.2-7.5-2-1 1.6-5h5.4l1.6 5-2 1 1.2 7.5"/></svg>',
    tank: '<svg viewBox="0 0 24 24"><path d="M3 15h18l-2 4H5z"/><path d="M6 15v-3h10v3M11 12V9.5h4M15 10.5h6"/><circle cx="7" cy="17.2" r=".9"/><circle cx="12" cy="17.2" r=".9"/><circle cx="17" cy="17.2" r=".9"/></svg>',
    soldier: '<svg viewBox="0 0 24 24"><circle cx="11" cy="5" r="2.6"/><path d="M7.5 22l1.2-7.5-2-1 1.6-5h5.4l1.6 5-2 1 1.2 7.5M15 9l5-5"/></svg>',
  };
  // how sure the system is about the person, over the run (seconds into the story)
  const S0 = OV.STEPS.map((_, i) => OV.STEPS.slice(0, i).reduce((a, x) => a + x.dur, 0));
  function confAt(lt) {
    const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    let c = 0.22 + 0.18 * sm(0.5, 2.4, lt);                       // LiDAR: something is there
    c += (0.83 - c) * sm(2.4, S0[1] - 2, lt);                     // camera 1 says person
    c += (0.95 - c) * sm(S0[2], S0[3] - 0.5, lt);                 // drone's looks agree
    c += (0.99 - c) * sm(S0[3] + 1, S0[3] + 4, lt);               // both nodes, same spot
    return c;
  }
  const CLASSES = (c) => [["Person", c], ["Tank", (1 - c) * 0.42], ["Drone", (1 - c) * 0.33], ["Other", (1 - c) * 0.25]];
  const SURE = 0.95;
  const pc = (x) => (x > 0.99 ? ">99" : x < 0.01 ? "<1" : Math.round(x * 100)) + "%";
  function alsoRow(st) {
    const o = st.things.filter((x) => x !== st.focus);
    const ic = (x) => (x.id === "M26" ? ICO.tank : x.id === "M31" ? ICO.soldier : ICO.person);
    const nm = (x) => (x.id === "M26" ? "Tank" : x.id === "M31" ? "Soldier?" : "Person");
    return `<li class="also"><small>Also seen by the drone</small><div>${o.map((x) => `<span class="ch">${ic(x)}<b>${nm(x)}</b><em>${pc(x.combined_conf)}</em></span>`).join("")}</div></li>`;
  }
  const hist = [];
  function detVisual(st) {
    const c = confAt(st.lt), sure = c >= SURE, cls = CLASSES(c);
    const who = st.focus.status === "both" ? "Ground + drone" : st.focus.drone ? "Drone checking" : "Ground node";
    let main = "";
    const final = `<div class="final"><span class="fi">${ICO.person}</span><div><b>Person</b><small>In the restricted area<br>Seen by <b>${who}</b></small></div><em>${pc(c)}</em></div>`;
    if (DETV === "bars") {
      main = sure ? final : `<div class="state">Identifying<span>${who}</span></div>` + cls.map(([n, v], i) =>
        `<div class="bar ${i ? "" : "lead"}"><span>${n}</span><i><b style="width:${(v * 100).toFixed(1)}%"></b></i><em>${pc(v)}</em></div>`).join("");
    } else if (DETV === "ring") {
      const R = 54, C = 2 * Math.PI * R, top2 = cls.slice(0, 2);
      main = `<div class="ringw"><svg viewBox="0 0 140 140"><circle cx="70" cy="70" r="${R}" class="trk"/><circle cx="70" cy="70" r="${R}" class="val ${sure ? "sure" : ""}" stroke-dasharray="${(C * c).toFixed(1)} ${C.toFixed(1)}"/><line x1="70" y1="${70 - R - 10}" x2="70" y2="${70 - R + 10}" class="tick" transform="rotate(${SURE * 360} 70 70)"/></svg>
        <div class="rv"><b>${pc(c)}</b></div></div>
        <div class="rt">${sure ? `<span class="fi">${ICO.person}</span><b class="big">Person</b><small>In the restricted area · ${who}</small>`
          : `<div class="state">Identifying<span>${who}</span></div>${top2.map(([n, v]) => `<div class="g"><span>${n}?</span><em>${pc(v)}</em></div>`).join("")}`}</div>`;
    } else {
      if (!hist.length || st.lt < hist[hist.length - 1][0]) hist.length = 0;
      hist.push([st.lt, c]); if (hist.length > 400) hist.shift();
      const W = 488, H = 120, T = OV.TOTAL, X = (t) => (t / T) * W, Y = (v) => H - v * H;
      const d = "M" + [[0, confAt(0)], ...[...Array(60)].map((_, k) => { const t = (k / 59) * st.lt; return [t, confAt(t)]; })].map(([t, v]) => `${X(t).toFixed(1)},${Y(v).toFixed(1)}`).join("L");
      main = `<div class="spark"><svg viewBox="0 0 ${W} ${H + 4}" preserveAspectRatio="none"><line x1="0" x2="${W}" y1="${Y(SURE)}" y2="${Y(SURE)}" class="th"/><path d="${d}" class="ln ${sure ? "sure" : ""}"/><circle cx="${X(st.lt)}" cy="${Y(c)}" r="5" class="dot"/></svg><span class="thl">Sure</span></div>` +
        (sure ? final : `<div class="state">Identifying · Person ${pc(c)}<span>${who}</span></div>`);
    }
    $("#dlist").innerHTML = `<li class="focus main det-${DETV} ${sure ? "sured" : ""}">${main}</li>` + alsoRow(st);
    $("#dcount").textContent = "";
  }

  const sim = OV.mount({
    fps: 30,
    onFrame(st) {
      frame++;
      placeDrone(st);
      easeHome();
      if (frame % 8 === 1 || dirty) { renderLand(st); dirty = false; }
      hero.setTransform(1, 0, 0, 1, 0, 0);
      hero.drawImage(off, 0, 0);
      const s3 = OV.STEPS.slice(0, 3).reduce((a, s) => a + s.dur, 0) + 3.5, el = st.lt - s3;
      const pulse = el > 0 && el < 6 ? (el % 2) / 2 : null;
      const fp = overlay(st, pulse);
      const f = st.focus, d = f.drone, cg = f.task && f.task.checks.ground;

      // ① step
      const S = STEP_TEXT[st.step];
      $("#sn").textContent = st.step + 1; $("#st").innerHTML = TH.redLast ? S.title.replace(/(\S+)$/, '<em class="hl">$1</em>') : S.title; $("#sl").textContent = S.line;
      dots.forEach((el2, i) => { el2.className = i < st.step ? "done" : i === st.step ? "now" : ""; el2.querySelector("b").style.width = i === st.step ? (st.p * 100).toFixed(1) + "%" : "0"; });

      // ② windows (12 fps)
      if (frame % 2 === 0) {
        OV.drawCam(dcam.ctx, dcam.w, dcam.h, "gimbal", st, st.awayTarget ? { target: st.awayTarget, fov: 58 } : {});
        let seenBy = 0;
        quads.forEach((q, i) => {
          const hits = OV.drawCam(q.c.ctx, q.c.w, q.c.h, "gcam-" + (i + 1), st, { watermark: false });
          const hit = hits.length > 0; if (hit && !seenBy) seenBy = i + 1;
          q.el.classList.toggle("hit", hit);
        });
        const focused = st.droneMode === "focused";
        modes[0].className = st.droneMode === "away" ? "on" : "";
        modes[1].className = focused ? "on" : st.droneMode === "on its way" ? "go" : "";
        $("#dcap").innerHTML = st.step === 0 ? `Away, watching the far side<small>Its own patrol. Not asked to look yet</small>`
          : !focused ? `Coming to look<small>Asked by the ground node, flying over</small>`
          : st.step === 1 ? `Focused on the person<small>Zooming in now</small>`
          : `Person, ${OV.pct(d.conf)} sure<small>${d.det_looks} of ${d.looks} looks say person</small>`;
        $("#gcap").innerHTML = cg ? `Same person, confirmed<small>Camera ${seenBy || 1} and LiDAR, 0.4 m from the drone's fix</small>`
          : f.ground.verified ? `Person, 83% sure<small>Camera ${seenBy || 1} and LiDAR agree</small>`
          : `Something moving, ${f.ground.lidar_range.toFixed(1)} m away<small>LiDAR only, camera checking</small>`;
      }

      // ③ what has been detected
      if (DETV) { if (frame % 2 === 0) detVisual(st); } else {
      const lk = [f.status, f.ground.verified, st.step].join();
      if (lk !== listKey) {
        listKey = lk;
        const things = [f, ...st.things.filter((x) => x !== f)];
        $("#dlist").innerHTML = things.map((x) => row(x, st)).join("");
        $("#dcount").textContent = `${things.length} so far`;
      }
      }
      const li = $("#dlist li.focus");
      if (fp && li) { const y = $(".det").offsetTop + li.offsetTop + li.offsetHeight / 2; $("#lead").setAttribute("d", `M${fp.x + 14},${fp.y} C ${fp.x + 220},${fp.y} 1150,${y} ${$(".det").offsetLeft - 14},${y}`); }
      if (frame % 15 === 0) $("#clock").textContent = OV.clock();
    },
  });
  /* ---------- input: drag to pan, wheel or pinch to zoom, double-click to reset ---------- */
  const stage = document.querySelector(".stage");
  const local = (e) => { const r = stage.getBoundingClientRect(), k = r.width / 1920; return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; };
  const onPanel = (e) => e.target.closest(".win, .det, .dots, .demo-ctl, header, button, a");
  const touched = () => { lastInput = performance.now(); viewVer++; dirty = true; };
  function zoomAt(p, f) {
    const nz = clamp(VIEW.z * f, 0.6, 3.5); f = nz / VIEW.z;
    VIEW.x = p.x - (p.x - VIEW.x) * f; VIEW.y = p.y - (p.y - VIEW.y) * f; VIEW.z = nz;
    VIEW.x = clamp(VIEW.x, -1800 * VIEW.z, 1400); VIEW.y = clamp(VIEW.y, -1100 * VIEW.z, 800); touched();
  }
  stage.addEventListener("wheel", (e) => { if (onPanel(e)) return; e.preventDefault(); zoomAt(local(e), Math.exp(-e.deltaY * 0.0016)); }, { passive: false });
  const ptrs = new Map(); let pinch0 = 0;
  stage.addEventListener("pointerdown", (e) => {
    if (onPanel(e)) return; ptrs.set(e.pointerId, local(e)); stage.setPointerCapture(e.pointerId); stage.classList.add("panning");
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  stage.addEventListener("pointermove", (e) => {
    if (!ptrs.has(e.pointerId)) return;
    const p = local(e), prev = ptrs.get(e.pointerId); ptrs.set(e.pointerId, p);
    if (ptrs.size === 1) { VIEW.x = clamp(VIEW.x + p.x - prev.x, -1800 * VIEW.z, 1400); VIEW.y = clamp(VIEW.y + p.y - prev.y, -1100 * VIEW.z, 800); touched(); }
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0) zoomAt({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, d / pinch0); pinch0 = d; }
  });
  const up = (e) => { ptrs.delete(e.pointerId); pinch0 = 0; if (!ptrs.size) stage.classList.remove("panning"); };
  stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
  stage.addEventListener("dblclick", (e) => { if (onPanel(e)) return; VIEW.z = 1; VIEW.x = 0; VIEW.y = 0; touched(); });
  // left alone for 40 s, the view drifts back home so the next visitor sees the whole scene
  function easeHome() {
    if (performance.now() - lastInput < 40000 || (Math.abs(VIEW.z - 1) < 0.002 && Math.abs(VIEW.x) < 0.5 && Math.abs(VIEW.y) < 0.5)) return;
    VIEW.z += (1 - VIEW.z) * 0.06; VIEW.x *= 0.94; VIEW.y *= 0.94; viewVer++; dirty = true;
    if (Math.abs(VIEW.z - 1) < 0.002 && Math.abs(VIEW.x) < 0.5 && Math.abs(VIEW.y) < 0.5) { VIEW.z = 1; VIEW.x = 0; VIEW.y = 0; lastInput = performance.now() - 40000 - 200; }
  }

  $("#dots").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) sim.jump(+b.dataset.i); });

})();
