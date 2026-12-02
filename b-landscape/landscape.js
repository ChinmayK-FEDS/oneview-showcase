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

  function raw(e, n) {
    const wob = (fbm(e * 0.02 + 3, n * 0.02) - 0.5) * 30;           // terrace edges wander
    const lv = 6 * sstep(n + wob, 34, 42) + 6 * sstep(n + wob * 0.8, 70, 78) + 5 * sstep(n + wob * 0.6, 104, 112);
    const sides = 6 * sstep(Math.abs(e) + wob, 70, 92) + 4 * sstep(Math.abs(e) + wob, 120, 140);
    const roll = (fbm(e * 0.05, n * 0.05) - 0.5) * 3;
    const r = Math.hypot(e, (n - 6) * 1.2);
    return Math.max(0, lv + sides + roll * sstep(r, 20, 40)) * sstep(r, 18, 32) + (fbm(e * 0.08, n * 0.08) - 0.5) * 1.2;
  }
  function height(e, n) { const h = raw(e, n); const q = Math.round(h / 3) * 3; return q + (h - q) * 0.3; } // gentle steps

  const PTS = [];
  if (!(window.OV_THEME && window.OV_THEME.mode === "wire")) for (let n = -30; n <= 150; n += n < 30 ? 1.1 : 0.9) for (let e = -175; e <= 175; e += n < 30 ? 1.2 : 0.95) {
    const je = e + (hash(e, n) - 0.5) * 1.6, jn = n + (hash(n, e) - 0.5) * 1.6;
    const h = height(je, jn);
    const edge = clamp(Math.abs(height(je, jn + 1.2) - h) + Math.abs(height(je + 1.2, jn) - h), 0, 3) / 3; // brighten level edges
    PTS.push([je, jn, h, edge]);
  }

  const cam = OV.makeCam({ e: 6, n: -112, z: 40, yaw: 0, pitch: 11, fov: 60, cy: 560 }, 1920, 1080);
  const off = document.createElement("canvas"); off.width = 1920; off.height = 1080;
  const octx = off.getContext("2d");
  const COL = TH.COL, LIGHT = TH.LIGHT;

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
    if (TH.mode === "wire") renderWire(st); else renderPoints(st);
    const vg0 = TH.fade;
    octx.save(); octx.translate(900, 790); octx.scale(1, 0.58);
    const vg = octx.createRadialGradient(0, 0, 420, 0, 0, 1050);
    vg.addColorStop(0, `rgba(${vg0},0)`); vg.addColorStop(0.6, `rgba(${vg0},.45)`); vg.addColorStop(1, `rgba(${vg0},.96)`);
    octx.fillStyle = vg; octx.fillRect(-1400, -2600, 2800, 5200); octx.restore();
  }

  const fallAt = (x, y) => { const fx = (x - 900) / 950, fy = (y - 780) / 420; return clamp(1.35 - Math.sqrt(fx * fx + fy * fy), 0, 1); };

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

  function renderPoints(st) {
    octx.globalCompositeOperation = "lighter";
    for (const [e, n, h, edge] of PTS) {
      const v = cam.p(e, n, h); if (!v || v.x < -4 || v.x > 1924 || v.y < -4 || v.y > 1084) continue;
      const k = clamp(h / 18, 0, 1);
      let r = 20 + 90 * k, g = 95 + 110 * k, b = 110 + 90 * k;
      const fx = (v.x - 900) / 950, fy = (v.y - 780) / 420, fall = clamp(1.35 - Math.sqrt(fx * fx + fy * fy), 0, 1); // the 3D space
      let a = (0.24 + 0.36 * k + 0.6 * edge) * clamp(1.3 - v.z / 320, 0.55, 1) * fall; // quiet behind the text and windows
      for (const th of st.things) {
        const d = Math.hypot(e - th.e, n - th.n);
        if (d < 6) { const c = COL[th.status], w = 1 - d / 6; r += c[0] * w; g += c[1] * w * 0.6; b += c[2] * w; a += 0.3 * w * fall; }
      }
      octx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${clamp(a, 0, 1).toFixed(3)})`;
      const s = clamp(v.s * 0.32, 0.9, 1.9);
      octx.fillRect(v.x, v.y, s, s);
    }
    octx.globalCompositeOperation = "source-over";
  }

  // every label on the landscape gets a dark halo so it reads over the points
  function label(ctx, text, x, y, font, color, align = "left") {
    ctx.font = font.replace(/Archivo.*$/, TH.font + ", Archivo, sans-serif"); ctx.textAlign = align; ctx.lineJoin = "round";
    ctx.lineWidth = 6; ctx.strokeStyle = TH.halo; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y); ctx.textAlign = "left";
  }

  function ring(ctx, ce, cn, rad) {
    ctx.beginPath(); let on = false;
    for (let a = 0; a <= 360; a += 4) {
      const e = ce + rad * Math.sin(a * Math.PI / 180), n = cn + rad * Math.cos(a * Math.PI / 180);
      const v = cam.p(e, n, height(e, n) + 0.15); if (!v) { on = false; continue; }
      on ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y); on = true;
    }
  }

  function overlay(st, pulse) {
    const ctx = hero, S = OV.SITE, dp = st.drone_pose;
    ring(ctx, 0, 0, S.node.reach); ctx.setLineDash([8, 7]); ctx.strokeStyle = TH.ring; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
    const ra = S.restricted, q = [[ra.e0, ra.n0], [ra.e1, ra.n0], [ra.e1, ra.n1], [ra.e0, ra.n1]].map(([e, n]) => cam.p(e, n, 0.1));
    if (q.every(Boolean)) { ctx.beginPath(); q.forEach((v, i) => (i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y))); ctx.closePath(); ctx.fillStyle = TH.restrictFill; ctx.fill(); ctx.strokeStyle = TH.restrictLine; ctx.lineWidth = 2; ctx.stroke(); }
    const gn = cam.p(0, 0, 1.4);
    if (gn) {
      ctx.fillStyle = TH.gnFill; ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = (k * 60 + 30) * Math.PI / 180; const x = gn.x + 12 * Math.cos(a), y = gn.y + 6 * Math.sin(a); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.closePath(); ctx.fill();
      label(ctx, "Ground node", gn.x - 20, gn.y + 6, "600 21px Archivo", TH.gnLabel, "right");
    }
    const dv = cam.p(dp.e, dp.n, dp.alt), dg = cam.p(dp.e, dp.n, 0);
    if (dv && dg) {
      ctx.strokeStyle = `rgba(${TH.droneLine},.45)`; ctx.setLineDash([2, 5]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(dv.x, dv.y); ctx.lineTo(dg.x, dg.y); ctx.stroke(); ctx.setLineDash([]);
      if (st.payload.gimbal_follow) {
        const f = st.focus, fv = cam.p(f.e, f.n, 1);
        if (fv) { ctx.strokeStyle = `rgba(${TH.droneLine},.95)`; ctx.lineWidth = 2.2; ctx.setLineDash([9, 7]); ctx.lineDashOffset = -st.t * 20; ctx.beginPath(); ctx.moveTo(dv.x, dv.y); ctx.lineTo(fv.x, fv.y); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0; }
      }
      ctx.save(); ctx.translate(dv.x, dv.y); ctx.strokeStyle = TH.droneStroke; ctx.fillStyle = TH.droneFill; ctx.lineWidth = 2.4;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(sx * 18, sy * 9); ctx.stroke(); ctx.beginPath(); ctx.ellipse(sx * 18, sy * 9, 10, 3.2, 0, 0, 7); ctx.stroke(); });
      ctx.beginPath(); ctx.arc(0, 0, 6, 0, 7); ctx.fill(); ctx.restore();
      label(ctx, "Drone node", dv.x + 34, dv.y + 2, "600 21px Archivo", TH.droneLabel);
      label(ctx, `${dp.alt} m up`, dv.x + 34, dv.y + 26, "500 18px Archivo", TH.droneSub);
    }
    let focusPt = null;
    for (const th of st.things) {
      const hb = height(th.e, th.n), b = cam.p(th.e, th.n, hb), top = cam.p(th.e, th.n, hb + 4.5);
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

  /* ---------- windows ---------- */
  const dcam = OV.hiDPI($("#dcam"));
  const quads = [...document.querySelectorAll("#quad .q")].map((el) => ({ el, c: OV.hiDPI(el.querySelector("canvas")) }));
  const SHORT = ["Detect", "Cue drone", "Observe", "Cross-check", "Decide"];
  $("#dots").innerHTML = SHORT.map((t, i) => `<button data-i="${i}" title="Go to step ${i + 1}"><i><b></b></i><span>${t}</span></button>`).join("");
  const dots = [...$("#dots").children];
  const acts = [...document.querySelectorAll(".act")];
  let frame = 0, priority = false, infoKey = "";

  const sim = OV.mount({
    fps: 30,
    onFrame(st) {
      frame++;
      if (frame % 8 === 1) renderLand(st);
      hero.drawImage(off, 0, 0);
      const s3 = OV.STEPS.slice(0, 3).reduce((a, s) => a + s.dur, 0) + 3.5, el = st.lt - s3;
      const pulse = el > 0 && el < 6 ? (el % 2) / 2 : null;
      const fp = overlay(st, pulse);
      const f = st.focus, t = f.task, d = f.drone, cg = t && t.checks.ground;

      // ① step
      const S = OV.STEPS[st.step];
      $("#sn").textContent = st.step + 1; $("#st").textContent = S.title; $("#sl").textContent = S.line;
      dots.forEach((el2, i) => { el2.className = i < st.step ? "done" : i === st.step ? "now" : ""; el2.querySelector("b").style.width = i === st.step ? (st.p * 100).toFixed(1) + "%" : "0"; });

      // ② windows (12 fps)
      if (frame % 2 === 0) {
        const dv = st.step === 0 ? "cam-a" : st.step === 1 ? "cam-b" : "gimbal";
        OV.drawCam(dcam.ctx, dcam.w, dcam.h, dv, st);
        let seenBy = 0;
        quads.forEach((q, i) => {
          const hits = OV.drawCam(q.c.ctx, q.c.w, q.c.h, "gcam-" + (i + 1), st, { watermark: false });
          const hit = hits.length > 0; if (hit && !seenBy) seenBy = i + 1;
          q.el.classList.toggle("hit", hit);
        });
        $("#dview").textContent = { "cam-a": "Camera A, straight down", "cam-b": "Turret camera B", gimbal: "Digital gimbal, zoomed" }[dv];
        $("#dcap").innerHTML = st.step === 0 ? `Watching the whole site<small>Not asked to look yet</small>`
          : st.step === 1 ? `Turning to look<small>Turret at ${Math.round(st.payload.turret_deg)}°, task D3 opened by itself</small>`
          : `Person, ${OV.pct(d.conf)} sure<small>${d.det_looks} of ${d.looks} looks say person, ${d.pictures} pictures kept</small>`;
        $("#gcap").innerHTML = cg ? `Confirmed<small>Camera ${seenBy || 1} + LiDAR, same spot</small>`
          : f.ground.verified ? `Person, 83% sure<small>Camera ${seenBy || 1} and LiDAR agree</small>`
          : `Something, ${f.ground.lidar_range.toFixed(1)} m away<small>LiDAR only so far</small>`;
      }

      // ③ radial ring
      $("#hub").classList.toggle("both", f.status === "both");
      if (fp) $("#lead").setAttribute("d", `M${fp.x + 14},${fp.y} C ${fp.x + 200},${fp.y - 10} ${1290 + 240},${626 + 304} ${1290 + 240},${626 + 301}`);
      const decided = t && t.decision;
      acts.forEach((b) => {
        const k = b.dataset.d, live = k === "priority" ? true : st.step === 4 && !decided;
        b.classList.toggle("off", !live);
        b.setAttribute("aria-pressed", k === "priority" ? String(priority) : String(decided === k));
      });
      const ik = [f.status, st.step, d && d.looks, decided, !!cg].join();
      if (ik !== infoKey) {
        infoKey = ik;
        $("#info").innerHTML = `<div class="h">Person M2<span style="color:var(--${f.status})">${decided ? `Operator: ${decided}` : OV.statusWord[f.status]}</span></div>
          <div class="why">Inside the restricted area</div>
          <div class="cols"><div>Ground node<b class="${cg || f.ground.verified ? "" : "wait"}" style="color:var(--steel)">${cg ? "✓" : f.ground.verified ? "83%" : "Waiting"}</b></div>
          <div>Drone node<b class="${d ? "" : "wait"}" style="color:var(--lilac)">${d ? OV.pct(d.conf) : "Waiting"}</b></div>
          <div>Together<b style="color:var(--${f.status})">${OV.pct(f.combined_conf)}</b></div></div>`;
      }
      if (frame % 15 === 0) $("#clock").textContent = OV.clock();
    },
  });
  $("#dots").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { sim.jump(+b.dataset.i); infoKey = ""; } });
  $("#radial").addEventListener("click", (e) => {
    const b = e.target.closest(".act"); if (!b || b.classList.contains("off")) return;
    if (b.dataset.d === "priority") { priority = !priority; return; }
    sim.decide("D3", b.dataset.d); infoKey = "";
  });
})();
