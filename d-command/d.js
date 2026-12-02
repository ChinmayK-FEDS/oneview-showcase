(function () {
  const $ = (s) => document.querySelector(s);
  const { clamp } = OV.util;
  const hero = $("#hero").getContext("2d");

  /* ---------- the terrain: a point cloud of the hills behind the site ---------- */
  function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y) { let s = 0, a = 1, f = 1; for (let o = 0; o < 5; o++) { s += a * (1 - Math.abs(vnoise(x * f, y * f) * 2 - 1)); a *= 0.5; f *= 2.1; } return s; }
  const g = (e, n, ce, cn, se, sn) => Math.exp(-((e - ce) ** 2 / (2 * se * se) + (n - cn) ** 2 / (2 * sn * sn)));
  // a rolling landscape in terraces: low ground at the site, levels stepping up behind it
  function height(e, n) {
    const r = Math.hypot(e, (n - 6) * 1.1);
    const m = clamp((r - 22) / 40, 0, 1), mask = m * m * (3 - 2 * m);
    const back = clamp((n - 20) / 90, 0, 1) * 16;
    const hills = 16 * g(e, n, -60, 60, 34, 22) + 13 * g(e, n, 55, 70, 30, 20) + 8 * g(e, n, 0, 95, 50, 16) + 6 * g(e, n, -95, 10, 22, 30) + 6 * g(e, n, 95, 15, 22, 30);
    const ridge = fbm(e * 0.03, n * 0.03);
    const h = (back + hills + ridge * 4) * mask;
    const lv = 2.6, q = Math.floor(h / lv) * lv, f = (h - q) / lv;   // step into levels
    return q + lv * Math.pow(f, 4);
  }
  const PTS = [];
  for (let n = -30; n <= 115; n += n < 20 ? 1.1 : 0.75) for (let e = -150; e <= 150; e += n < 20 ? 1.2 : 0.8) {
    const je = e + (hash(e, n) - 0.5) * 1.2, jn = n + (hash(n, e) - 0.5) * 1.0;
    const h = height(je, jn), hx = height(je + 1, jn) - h, hy = height(je, jn + 1) - h;
    const shade = clamp(0.55 + (-hx * 0.6 + hy * 0.9) * 0.35, 0.15, 1.3); // light from the north-west
    const edge = clamp(Math.hypot(hx, hy) * 0.9, 0, 1);
    PTS.push([je, jn, h, shade, edge]);
  }

  const off = document.createElement("canvas"); off.width = 1920; off.height = 1080;
  const octx = off.getContext("2d");
  const VIEW_H = 860; // the hero area above the dock; the camera centres on it
  let cam = null;

  function camFor(t) {
    const yaw = Math.sin(t * 0.035) * 4, R = 140, cn = 6;
    const yr = (yaw * Math.PI) / 180;
    return OV.makeCam({ e: -Math.sin(yr) * R, n: cn - Math.cos(yr) * R, z: 55, yaw, pitch: 13, fov: 62 }, 1920, VIEW_H);
  }
  const COL = { both: [114, 215, 158], ground: [143, 182, 204], drone: [188, 166, 238] };

  function renderCloud(st) {
    cam = camFor(st.t);
    octx.clearRect(0, 0, 1920, 1080);
    const bg = octx.createRadialGradient(980, 330, 60, 980, 330, 1100);
    bg.addColorStop(0, "#0d2a31"); bg.addColorStop(0.55, "#081619"); bg.addColorStop(1, "#04090b");
    octx.fillStyle = bg; octx.fillRect(0, 0, 1920, 1080);
    octx.globalCompositeOperation = "lighter";
    const things = st.things;
    for (const [e, n, h, sh, ed] of PTS) {
      const v = cam.p(e, n, h); if (!v || v.x < -4 || v.x > 1924 || v.y < -4 || v.y > 1084) continue;
      const k = clamp(h / 30, 0, 1), lvl = Math.floor(h / 2.6) % 2;
      // deep teal on low ground, cyan on slopes, pale mint on the ridges
      let r = 10 + 110 * k * k, gg = 80 + 140 * k, b = 100 + 110 * k;
      let a = (0.22 + 0.6 * k + 0.55 * ed) * sh * clamp(1.45 - v.z / 220, 0.3, 1) * (lvl ? 0.55 : 1);
      if (ed > 0.3) { r += 60 * ed; gg += 40 * ed; b += 30 * ed; }
      // ground near each thing picks up its colour: green both, steel ground, lilac drone
      for (const th of things) {
        const d = Math.hypot(e - th.e, n - th.n);
        if (d < 7) { const c = COL[th.status], w = 1 - d / 7; r += c[0] * w; gg += c[1] * w * 0.6; b += c[2] * w; a += 0.35 * w; }
      }
      octx.fillStyle = `rgba(${r | 0},${gg | 0},${b | 0},${clamp(a, 0, 1).toFixed(3)})`;
      const s = clamp(v.s * 0.45, 0.9, 2);
      octx.fillRect(v.x, v.y, s, s);
    }
    octx.globalCompositeOperation = "source-over";
  }

  function ring(ctx, ce, cn, rad, z = 0.1) {
    ctx.beginPath(); let started = false;
    for (let a = 0; a <= 360; a += 4) {
      const e = ce + rad * Math.sin((a * Math.PI) / 180), n = cn + rad * Math.cos((a * Math.PI) / 180);
      const v = cam.p(e, n, Math.max(z, height(e, n) + 0.2)); if (!v) { started = false; continue; }
      started ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y); started = true;
    }
  }

  /* ---------- overlay: nodes, rings, things ---------- */
  function drawOverlay(st, pulse) {
    const ctx = hero, S = OV.SITE, dp = st.drone_pose;
    // drone camera reach: the big thin dome ring
    ring(ctx, dp.e, dp.n, 42); ctx.strokeStyle = "rgba(188,166,238,.28)"; ctx.lineWidth = 1.2; ctx.stroke();
    // ground node reach
    ring(ctx, 0, 0, S.node.reach); ctx.setLineDash([6, 6]); ctx.strokeStyle = "rgba(143,182,204,.8)"; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]);
    // restricted area
    const ra = S.restricted, q = [[ra.e0, ra.n0], [ra.e1, ra.n0], [ra.e1, ra.n1], [ra.e0, ra.n1]].map(([e, n]) => cam.p(e, n, 0.1));
    if (q.every(Boolean)) { ctx.beginPath(); q.forEach((v, i) => (i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y))); ctx.closePath(); ctx.fillStyle = "rgba(241,171,61,.18)"; ctx.fill(); ctx.strokeStyle = "#f1ab3d"; ctx.lineWidth = 1.6; ctx.stroke(); }
    // ground node
    const gn = cam.p(0, 0, 1.2);
    if (gn) {
      ctx.fillStyle = "#8fb6cc"; ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = (k * 60 + 30) * Math.PI / 180; const x = gn.x + 9 * Math.cos(a), y = gn.y + 5 * Math.sin(a); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.closePath(); ctx.fill();
      ctx.font = "500 14px Archivo, sans-serif"; ctx.fillStyle = "#cfe0ea"; ctx.fillText("Ground node", gn.x - 104, gn.y + 5);
    }
    // drone, tether line to the ground, sight line to its task
    const dv = cam.p(dp.e, dp.n, dp.alt), dg = cam.p(dp.e, dp.n, 0);
    if (dv && dg) {
      ctx.strokeStyle = "rgba(188,166,238,.35)"; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(dv.x, dv.y); ctx.lineTo(dg.x, dg.y); ctx.stroke(); ctx.setLineDash([]);
      if (st.payload.gimbal_follow) {
        const f = st.focus, fv = cam.p(f.e, f.n, 1);
        if (fv) { ctx.strokeStyle = "rgba(188,166,238,.85)"; ctx.lineWidth = 1.6; ctx.setLineDash([7, 6]); ctx.lineDashOffset = -st.t * 18; ctx.beginPath(); ctx.moveTo(dv.x, dv.y); ctx.lineTo(fv.x, fv.y); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0; }
      }
      ctx.save(); ctx.translate(dv.x, dv.y); ctx.strokeStyle = "#d9ccff"; ctx.fillStyle = "#bca6ee"; ctx.lineWidth = 2;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(sx * 14, sy * 7); ctx.stroke(); ctx.beginPath(); ctx.ellipse(sx * 14, sy * 7, 8, 2.6, 0, 0, 7); ctx.stroke(); });
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, 7); ctx.fill(); ctx.restore();
      ctx.font = "500 14px Archivo, sans-serif"; ctx.fillStyle = "#d9ccff"; ctx.fillText(`Drone node, ${dp.alt} m up`, dv.x + 24, dv.y + 5);
    }
    // things
    const anchors = {};
    for (const th of st.things) {
      const b = cam.p(th.e, th.n, height(th.e, th.n)), top = cam.p(th.e, th.n, height(th.e, th.n) + 4);
      if (!b || !top) continue;
      const c = COL[th.status], cs = `rgb(${c})`;
      ctx.strokeStyle = cs; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      if (th === st.focus && pulse != null) { ctx.globalAlpha = 1 - pulse; ctx.strokeStyle = cs; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(b.x, b.y, 10 + pulse * 70, (10 + pulse * 70) * 0.3, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.fillStyle = cs; ctx.beginPath(); ctx.arc(top.x, top.y, th === st.focus ? 6.5 : 4.5, 0, 7); ctx.fill();
      if (th !== st.focus) {
        ctx.font = "600 14px Archivo, sans-serif"; ctx.fillStyle = "#e3ecea"; ctx.fillText(`${th.guess ? "Possible soldier?" : th.what} ${th.id}`, top.x + 10, top.y);
        ctx.font = "13px Archivo, sans-serif"; ctx.fillStyle = cs; ctx.fillText(OV.statusWord[th.status], top.x + 10, top.y + 16);
      }
      anchors[th.id] = top;
    }
    return anchors;
  }

  /* ---------- panels ---------- */
  const map = OV.hiDPI($("#map"));
  let infoKey = "", cardKey = "", priority = false, frame = 0;
  const acts = [...document.querySelectorAll(".act")];

  const WIN = { main: OV.hiDPI($("#wMain")), g: OV.hiDPI($("#wG")), b: OV.hiDPI($("#wB")), a: OV.hiDPI($("#wA")) };
  let mainView = null;
  document.querySelectorAll(".win.small").forEach((w) => w.addEventListener("click", () => { mainView = mainView === w.dataset.v ? null : w.dataset.v; }));

  const sim = OV.mount({
    fps: 30,
    onFrame(st) {
      frame++;
      if (frame % 8 === 1 || !cam) renderCloud(st);
      hero.drawImage(off, 0, 0);
      const s3 = OV.STEPS.slice(0, 3).reduce((a, s) => a + s.dur, 0) + 3.5, el = st.lt - s3;
      const pulse = el > 0 && el < 6 ? (el % 2) / 2 : null;
      const anchors = drawOverlay(st, pulse);

      // camera windows
      if (frame % 2 === 0) {
        const auto = ["ground-1", "cam-b", "gimbal", "gimbal", "gimbal"][st.step], v = mainView || auto;
        const hits = OV.drawCam(WIN.main.ctx, WIN.main.w, WIN.main.h, v, st);
        $("#wMainT").textContent = OV.VIEWS[v];
        $("#wMainS").textContent = mainView ? "Kept in focus" : hits.length ? `${hits[0].th.guess ? "Possible soldier?" : hits[0].th.what} ${OV.pct(hits[0].conf)}` : "Nothing detected";
        if (frame % 6 === 0) [["g", "ground-1"], ["b", "cam-b"], ["a", "cam-a"]].forEach(([k, vv]) => {
          OV.drawCam(WIN[k].ctx, WIN[k].w, WIN[k].h, vv, st, { watermark: false });
          document.querySelector(`.win.small[data-v="${vv}"]`).classList.toggle("on", vv === v);
        });
      }

      // story pill
      const S = OV.STEPS[st.step];
      $("#sn").textContent = st.step + 1; $("#st").textContent = S.title; $("#sl").textContent = S.line;
      $("#sb").style.width = (st.p * 100).toFixed(1) + "%";

      // radial: hub sits in clear sky, a dotted lead runs down to the person on the ground
      const f = st.focus, a = anchors[f.id], R = $("#radial");
      const rx = 850, ry = 140;
      R.style.left = rx + "px"; R.style.top = ry + "px";
      if (a) $("#lead").setAttribute("d", `M${rx + 260},${ry + 310} C ${rx + 260},${ry + 420} ${a.x + 40},${a.y - 80} ${a.x},${a.y}`);
      $("#hub").classList.toggle("both", f.status === "both");
      const t = f.task, decided = t && t.decision;
      acts.forEach((b) => {
        const d = b.dataset.d;
        const live = d === "priority" ? st.step >= 0 : st.step === 4 && !decided;
        b.classList.toggle("off", !live);
        b.setAttribute("aria-pressed", d === "priority" ? String(priority) : String(decided === d));
      });
      const ik = [f.status, st.step, f.drone && f.drone.looks, decided, t && t.checks.ground && 1].join();
      if (ik !== infoKey) {
        infoKey = ik;
        const gd = f.ground.verified ? OV.pct(f.ground.conf) : "LiDAR";
        $("#info").innerHTML = `<div class="h"><span style="color:var(--high)">●</span> ${f.what} ${f.id}<span class="x">${decided ? `Operator: ${decided}` : OV.statusWord[f.status]}</span></div>
          <div class="why2">${f.why}</div><div class="cols"><div>Ground node<b style="color:var(--steel)">${t && t.checks.ground ? "Confirmed" : gd}</b></div>
          <div>Drone node<b style="color:var(--lilac)">${f.drone ? OV.pct(f.drone.conf) : t ? "Turning" : "Not asked"}</b></div>
          <div>Together<b style="color:var(--${f.status})">${OV.pct(f.combined_conf)}</b></div></div>`;
      }

      // drone panel
      const tdeg = Math.round(st.payload.turret_deg);
      $("#turretV").textContent = tdeg + "°"; $("#turretBar").style.width = (tdeg / 180) * 100 + "%";
      $("#tAuto").classList.toggle("on", !!st.payload.gimbal_follow);
      $("#turretS").textContent = st.step === 1 ? "Turning" : "Online";

      // map + stats
      if (frame % 2 === 0) OV.drawMap2D(map.ctx, map.w, map.h, st, { scale: 4.4, ce: -2, cn: 6, compact: true, selected: f, pulse });
      $("#v1").textContent = `${st.things.length} things`;
      const v2 = $("#v2"); v2.textContent = f.attention === "high" ? "High" : "Normal"; v2.style.color = f.attention === "high" ? "var(--high)" : "var(--fog)";
      const v3 = $("#v3"); v3.textContent = st.counts.both; v3.style.color = "var(--both)";
      const v4 = $("#v4"); v4.textContent = st.waiting; v4.style.color = "var(--attn)";

      // cards: the two things that most need a person
      const need = st.things.filter((x) => x.attention).slice(0, 2);
      const ck = need.map((x) => x.id + x.status + (x.drone && x.drone.pictures) + (x.task && x.task.decision)).join();
      if (ck !== cardKey) {
        cardKey = ck;
        $("#cards").innerHTML = need.map((x, i) => `<div class="card ${i === 0 ? "sel" : ""}">
          <div class="n">${x.guess ? "Possible soldier?" : x.what} ${x.id}</div>
          <div class="s" style="color:var(--${x.status})">${x.status === "both" ? "Seen by both nodes" : x.status === "drone" ? "Drone only, out of the ground node's reach" : "Ground node, drone checking"}</div>
          <div class="pic">${x.drone && x.drone.pictures ? `<canvas data-id="${x.id}"></canvas>` : `<div class="no-picture">No picture yet</div>`}</div>
          <div class="row"><span>Together <b>${OV.pct(x.combined_conf)}</b></span><span>${x.task && x.task.decision ? "Decided" : "Waiting"}</span></div></div>`).join("");
        $("#cards").querySelectorAll("canvas").forEach((c) => {
          const h = OV.hiDPI(c), th = st.things.find((x) => x.id === c.dataset.id);
          OV.drawCam(h.ctx, h.w, h.h, "gimbal", st, { target: th, watermark: false });
        });
      }
    },
  });

  $("#radial").addEventListener("click", (e) => {
    const b = e.target.closest(".act"); if (!b || b.classList.contains("off")) return;
    if (b.dataset.d === "priority") { priority = !priority; return; }
    sim.decide("D3", b.dataset.d); infoKey = ""; cardKey = "";
  });
})();
