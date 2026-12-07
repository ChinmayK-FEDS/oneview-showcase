/* OneView showcase — renderers.
   Every picture here is drawn from the simulated site. They stand in for
   the real camera streams (/api/view/*.mjpg, /api/cam/*.mjpg). */
(function () {
  const OV = window.OV;
  const { clamp } = OV.util;
  const D2R = Math.PI / 180;

  /* ---------- seeded random so textures don't shimmer ---------- */
  function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
  const R = rng(7);
  const GRASS = Array.from({ length: 900 }, () => [R() * 140 - 70, R() * 140 - 70, R()]);

  /* ---------- a pinhole camera over the site ---------- */
  function makeCam(o, w, h) {
    const yaw = o.yaw * D2R, pitch = o.pitch * D2R;
    const f = [Math.sin(yaw), Math.cos(yaw), 0], r = [Math.cos(yaw), -Math.sin(yaw), 0];
    const F = [f[0] * Math.cos(pitch), f[1] * Math.cos(pitch), -Math.sin(pitch)];
    const U = [f[0] * Math.sin(pitch), f[1] * Math.sin(pitch), Math.cos(pitch)];
    const focal = w / 2 / Math.tan((o.fov * D2R) / 2);
    return {
      w, h, focal, pitch, o,
      p(e, n, z = 0) {
        const d = [e - o.e, n - o.n, z - o.z];
        const cz = d[0] * F[0] + d[1] * F[1] + d[2] * F[2];
        if (cz < 0.3) return null;
        const cx = d[0] * r[0] + d[1] * r[1];
        const cy = d[0] * U[0] + d[1] * U[1] + d[2] * U[2];
        return { x: w / 2 + (cx * focal) / cz, y: (o.cy ?? h / 2) - (cy * focal) / cz, s: focal / cz, z: cz };
      },
    };
  }

  function poly(ctx, cam, pts, z = 0) {
    const q = pts.map(([e, n]) => cam.p(e, n, z));
    if (q.some((v) => !v)) return false;
    ctx.beginPath(); q.forEach((v, i) => (i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y))); ctx.closePath();
    return true;
  }

  /* ---------- the world as a camera sees it ---------- */
  function drawWorld(ctx, cam, st, opt = {}) {
    const { w, h } = cam, S = OV.SITE;
    const night = opt.night;
    // sky / ground
    const hy = h / 2 - cam.focal * Math.tan(cam.pitch);
    ctx.fillStyle = night ? "#27342c" : "#4f6b3d"; ctx.fillRect(0, 0, w, h);
    if (hy > 0) {
      const g = ctx.createLinearGradient(0, 0, 0, hy);
      g.addColorStop(0, night ? "#121a24" : "#9fb6c6"); g.addColorStop(1, night ? "#2b3a40" : "#d7dfd9");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, Math.min(h, hy));
    }
    // grass texture
    for (const [e, n, k] of GRASS) {
      const v = cam.p(e, n); if (!v || v.x < -4 || v.x > w + 4 || v.y < -4 || v.y > h + 4) continue;
      const s = clamp(v.s * 0.9, 0.6, 9);
      ctx.fillStyle = k > 0.5 ? (night ? "#2f3f34" : "#5c7a46") : (night ? "#223029" : "#45603a");
      ctx.fillRect(v.x - s / 2, v.y - s / 4, s, s / 2);
    }
    // road
    if (poly(ctx, cam, S.road)) { ctx.fillStyle = night ? "#3a3c37" : "#a99f86"; ctx.fill(); }
    // restricted area: red/white stripes, like the sim
    const ra = S.restricted, bands = 6;
    for (let b = 0; b < bands; b++) {
      const n0 = ra.n0 + ((ra.n1 - ra.n0) * b) / bands, n1 = ra.n0 + ((ra.n1 - ra.n0) * (b + 1)) / bands;
      if (poly(ctx, cam, [[ra.e0, n0], [ra.e1, n0], [ra.e1, n1], [ra.e0, n1]])) {
        ctx.fillStyle = b % 2 ? (night ? "#b9b7ad" : "#f2efe6") : (night ? "#8a3b36" : "#cf4a40"); ctx.fill();
      }
    }
    // buildings (roof + walls, far to near)
    const bl = S.buildings.map((b) => ({ b, d: Math.hypot(b.e - cam.o.e, b.n - cam.o.n) })).sort((a, b) => b.d - a.d);
    for (const { b } of bl) {
      const c = [[b.e - b.w / 2, b.n - b.d / 2], [b.e + b.w / 2, b.n - b.d / 2], [b.e + b.w / 2, b.n + b.d / 2], [b.e - b.w / 2, b.n + b.d / 2]];
      for (let k = 0; k < 4; k++) {
        const a = c[k], z = c[(k + 1) % 4];
        const q = [cam.p(a[0], a[1], 0), cam.p(z[0], z[1], 0), cam.p(z[0], z[1], b.h), cam.p(a[0], a[1], b.h)];
        if (q.some((v) => !v)) continue;
        ctx.beginPath(); q.forEach((v, i) => (i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y))); ctx.closePath();
        ctx.fillStyle = k % 2 ? "#8d8f88" : "#a3a59c"; ctx.fill();
      }
      if (poly(ctx, cam, c, b.h)) { ctx.fillStyle = night ? "#5a5047" : "#9b5a43"; ctx.fill(); }
    }
    // trees
    for (const [e, n] of S.trees) {
      const v = cam.p(e, n, 0), top = cam.p(e, n, 4); if (!v || !top) continue;
      ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(v.x, v.y, v.s * 1.6, v.s * 0.8, 0, 0, 7); ctx.fill();
      ctx.fillStyle = night ? "#22382a" : "#2f5a33"; ctx.beginPath(); ctx.arc(top.x, top.y, top.s * 1.8, 0, 7); ctx.fill();
    }
    // things
    const boxes = [];
    for (const th of st.things) {
      const v = cam.p(th.e, th.n, 0); if (!v || v.x < -40 || v.x > w + 40 || v.y < -40 || v.y > h + 40) continue;
      if (th.label === "tank") {
        const L = 7, W = 3.4, a = 30 * D2R;
        const rot = (x, y) => [th.e + x * Math.cos(a) - y * Math.sin(a), th.n + x * Math.sin(a) + y * Math.cos(a)];
        const fp = [rot(-L / 2, -W / 2), rot(L / 2, -W / 2), rot(L / 2, W / 2), rot(-L / 2, W / 2)];
        if (poly(ctx, cam, fp, 0)) { ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fill(); }
        if (poly(ctx, cam, fp, 2.2)) { ctx.fillStyle = "#59603f"; ctx.fill(); }
        const tt = cam.p(th.e, th.n, 2.6); if (tt) { ctx.fillStyle = "#4b5235"; ctx.beginPath(); ctx.arc(tt.x, tt.y, tt.s * 1.2, 0, 7); ctx.fill(); }
        const r0 = cam.p(th.e, th.n, 2.6); boxes.push({ th, x: v.x, y: (r0 || v).y, r: v.s * 4.2 });
      } else {
        const head = cam.p(th.e, th.n, 1.7);
        ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(v.x, v.y, v.s * 0.45, v.s * 0.22, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = th.guess ? "#4d5440" : "#c25d3c"; ctx.lineCap = "round";
        ctx.lineWidth = Math.max(2, v.s * 0.5);
        ctx.beginPath(); ctx.moveTo(v.x, v.y - 0.01); ctx.lineTo(head ? head.x : v.x, head ? head.y : v.y); ctx.stroke();
        boxes.push({ th, x: v.x, y: head ? (head.y + v.y) / 2 : v.y, r: Math.max(10, v.s * 1.3) });
      }
    }
    return boxes;
  }

  const COL = { both: "#72d79e", ground: "#8fb6cc", drone: "#bca6ee" };

  /* ---------- camera views: cam-a, cam-b (turret), gimbal, ground-1 ---------- */
  OV.drawCam = function (ctx, w, h, view, st, opt = {}) {
    const dp = st.drone_pose, f = st.focus;
    let o;
    if (view === "cam-a") o = { e: dp.e, n: dp.n, z: dp.alt, yaw: dp.heading, pitch: 89.5, fov: 110 };
    else if (view === "cam-b") {
      const tilt = st.payload.turret_deg; // 0 = straight down, 90 = forward
      o = { e: dp.e, n: dp.n, z: dp.alt, yaw: dp.heading, pitch: 90 - tilt * 0.9 - 10, fov: 70 };
    } else if (view === "gimbal") {
      const tgt = opt.target || (st.payload.gimbal_follow ? f : { e: dp.e, n: dp.n + 5 });
      const dx = tgt.e - dp.e, dy = tgt.n - dp.n, dist = Math.hypot(dx, dy);
      o = { e: dp.e, n: dp.n, z: dp.alt, yaw: Math.atan2(dx, dy) / D2R, pitch: Math.atan2(dp.alt, dist) / D2R, fov: opt.fov ? opt.fov : opt.target || st.payload.gimbal_follow ? (Math.hypot(dx, dy) > 20 ? 22 : 30) : 60 };
    } else if (view.startsWith("gcam-")) {
      // the ground node's own cameras: 4 faces of the enclosure, 90° apart, 110° lenses
      const k = +view.slice(5) - 1;
      o = { e: 0, n: 0, z: 1.5, yaw: OV.GCAM_YAW[k], pitch: 8, fov: 110 };
    } else {
      o = { e: -1.2, n: -2.5, z: 1.6, yaw: 18, pitch: 9, fov: 100 };
    }
    const cam = makeCam(o, w, h);
    const boxes = drawWorld(ctx, cam, st, opt);
    // detection boxes (what this camera's AI says)
    ctx.font = `600 ${Math.max(11, Math.min(15, w / 40))}px Archivo, sans-serif`;
    let hits = [];
    for (const b of boxes) {
      const th = b.th;
      const isG = view === "ground-1" || view.startsWith("gcam-");
      if (isG && th.id !== "M2") continue; // ground cameras only cover their own zone
      if (!isG && !th.drone) continue;
      if (isG && (b.x < 0 || b.x > w)) continue;
      const conf = isG ? th.ground && th.ground.cam_conf : th.drone && th.drone.conf;
      if (!conf) continue;
      const c = (OV.BOXCOL || COL)[th.status];
      const r = b.r;
      ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.strokeRect(b.x - r * 0.7, b.y - r, r * 1.4, r * 2);
      const label = `${th.guess ? "Possible soldier?" : th.what} ${Math.round(conf * 100)}%`;
      const tw = ctx.measureText(label).width + 10;
      ctx.fillStyle = "rgba(10,20,24,.78)"; ctx.fillRect(b.x - r * 0.7, b.y - r - 20, tw, 18);
      ctx.fillStyle = c; ctx.fillText(label, b.x - r * 0.7 + 5, b.y - r - 6);
      hits.push({ th, conf });
    }
    // gimbal reticle
    if (view === "gimbal" && st.payload.gimbal_follow) {
      ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1;
      const cx = w / 2, cy = h / 2, k = Math.min(w, h) * 0.12;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => {
        ctx.beginPath(); ctx.moveTo(cx + sx * k, cy + sy * k * 0.6); ctx.lineTo(cx + sx * k, cy + sy * k); ctx.lineTo(cx + sx * k * 0.6, cy + sy * k); ctx.stroke();
      });
    }
    // simulated watermark (every picture says what it is)
    if (opt.watermark !== false) {
      ctx.font = `700 ${Math.max(10, Math.min(14, w / 46))}px Archivo, sans-serif`;
      ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.textAlign = "right";
      ctx.fillText("Simulated picture", w - 8, h - 8); ctx.textAlign = "left";
    }
    return hits;
  };
  OV.makeCam = makeCam;
  OV.GCAM_YAW = [20, 110, 200, 290];
  OV.GCAM_DIR = ["north-east", "south-east", "south-west", "north-west"];
  OV.SHORT = { "cam-a": "Drone, down", "cam-b": "Drone, turret", gimbal: "Gimbal", "ground-1": "Ground cam 1" };
  OV.VIEWS = {
    "cam-a": "Drone camera A, straight down",
    "cam-b": "Drone camera B, turret",
    gimbal: "Drone digital gimbal",
    "ground-1": "Ground camera 1",
  };

  /* ---------- 2D top-down shared map ---------- */
  OV.drawMap2D = function (ctx, w, h, st, opt = {}) {
    const S = OV.SITE, theme = opt.theme || "night";
    const P = theme === "day"
      ? { bg: "#e9eeec", grid: "rgba(20,40,40,.07)", ring: "rgba(40,80,100,.45)", text: "#1b2a2a", mute: "#5e7472", ra: "#c97c12", road: "rgba(80,70,50,.12)",
          both: "#1f9a5a", ground: "#3d6f8c", drone: "#7a5cc8", bld: "rgba(30,40,40,.12)", cone: "rgba(122,92,200,.10)" }
      : { bg: "#10201f", grid: "rgba(160,200,200,.06)", ring: "rgba(143,182,204,.5)", text: "#dbe6e4", mute: "#8aa3a5", ra: "#f1ab3d", road: "rgba(200,190,160,.08)",
          both: "#72d79e", ground: "#8fb6cc", drone: "#bca6ee", bld: "rgba(200,220,220,.08)", cone: "rgba(188,166,238,.10)" };
    const scale = opt.scale || Math.min(w, h) / 70;
    const ce = opt.ce ?? 0, cn = opt.cn ?? 6;
    const X = (e) => w / 2 + (e - ce) * scale, Y = (n) => h / 2 - (n - cn) * scale;
    ctx.fillStyle = P.bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = P.grid; ctx.lineWidth = 1;
    for (let g = -80; g <= 80; g += 5) {
      ctx.beginPath(); ctx.moveTo(X(g), 0); ctx.lineTo(X(g), h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, Y(g)); ctx.lineTo(w, Y(g)); ctx.stroke();
    }
    ctx.beginPath(); S.road.forEach(([e, n], i) => (i ? ctx.lineTo(X(e), Y(n)) : ctx.moveTo(X(e), Y(n)))); ctx.closePath(); ctx.fillStyle = P.road; ctx.fill();
    S.buildings.forEach((b) => { ctx.fillStyle = P.bld; ctx.fillRect(X(b.e - b.w / 2), Y(b.n + b.d / 2), b.w * scale, b.d * scale); });
    // ground node reach
    ctx.setLineDash([6, 6]); ctx.strokeStyle = P.ring; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(X(0), Y(0), S.node.reach * scale, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = theme === "day" ? "rgba(61,111,140,.07)" : "rgba(143,182,204,.06)"; ctx.fill();
    // restricted area
    const ra = S.restricted;
    ctx.strokeStyle = P.ra; ctx.lineWidth = 2; ctx.strokeRect(X(ra.e0), Y(ra.n1), (ra.e1 - ra.e0) * scale, (ra.n1 - ra.n0) * scale);
    if (!opt.compact) { ctx.fillStyle = P.ra; ctx.font = "600 13px Archivo, sans-serif"; ctx.fillText("Restricted area", X(ra.e0), Y(ra.n1) - 6); }
    // ground node
    const hx = X(0), hy = Y(0);
    ctx.fillStyle = P.ground; ctx.beginPath();
    for (let k = 0; k < 6; k++) { const a = (k * 60 + 30) * D2R; const px = hx + 8 * Math.cos(a), py = hy + 8 * Math.sin(a); k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.closePath(); ctx.fill();
    if (!opt.compact) { ctx.fillStyle = P.text; ctx.font = "600 13px Archivo, sans-serif"; ctx.fillText("Ground node", hx + 12, hy + 18); }
    // drone + its view cone toward the task target
    const dp = st.drone_pose, dx = X(dp.e), dy = Y(dp.n);
    if (st.payload.gimbal_follow) {
      const f = st.focus, tx = X(f.e), ty = Y(f.n), a = Math.atan2(ty - dy, tx - dx), L = Math.hypot(tx - dx, ty - dy) + 20;
      ctx.fillStyle = P.cone; ctx.beginPath(); ctx.moveTo(dx, dy);
      ctx.lineTo(dx + L * Math.cos(a - 0.18), dy + L * Math.sin(a - 0.18)); ctx.lineTo(dx + L * Math.cos(a + 0.18), dy + L * Math.sin(a + 0.18)); ctx.closePath(); ctx.fill();
      ctx.setLineDash([4, 5]); ctx.strokeStyle = P.drone; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.save(); ctx.translate(dx, dy); ctx.rotate(dp.heading * D2R);
    ctx.fillStyle = P.drone; ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 8); ctx.lineTo(0, 4); ctx.lineTo(-8, 8); ctx.closePath(); ctx.fill(); ctx.restore();
    if (!opt.compact) { ctx.fillStyle = P.text; ctx.fillText(`Drone, ${dp.alt} m up`, dx + 12, dy + 4); }
    // things
    st.things.forEach((th) => {
      const x = X(th.e), y = Y(th.n), c = P[th.status];
      if (x < -20 || x > w + 20 || y < -20 || y > h + 20) return;
      // how sure the place is
      ctx.fillStyle = c + "22"; ctx.beginPath(); ctx.arc(x, y, Math.max(8, Math.min(46, th.sure_m * scale * 0.5)), 0, 7); ctx.fill();
      if (th === st.focus && th.status === "both" && opt.pulse != null) {
        ctx.strokeStyle = c; ctx.globalAlpha = 1 - opt.pulse; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, 8 + opt.pulse * 40, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      }
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, th === opt.selected ? 8 : 6, 0, 7); ctx.fill();
      if (th === opt.selected) { ctx.strokeStyle = P.text; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.stroke(); }
      if (!opt.compact || th === opt.selected) {
        ctx.fillStyle = P.text; ctx.font = "600 14px Archivo, sans-serif";
        ctx.fillText(`${th.guess ? "Possible soldier?" : th.what} ${th.id}`, x + 12, y - 6);
      }
    });
    // scale bar
    ctx.strokeStyle = P.mute; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(16, h - 18); ctx.lineTo(16 + 10 * scale, h - 18); ctx.stroke();
    ctx.fillStyle = P.mute; ctx.font = "13px Archivo, sans-serif"; ctx.fillText("10 m", 16, h - 24);
    return { X, Y };
  };

  /* ---------- 3D terrain hero (point cloud) ---------- */
  const N = 120, SPAN = 230;
  const H = new Float32Array(N * N);
  (function buildTerrain() {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const e = (i / (N - 1) - 0.5) * SPAN, n = (j / (N - 1) - 0.5) * SPAN;
      const r = Math.hypot(e, n - 6);
      const ridge = 9 * Math.sin(e * 0.045 + 1.1) * Math.cos(n * 0.05) + 6 * Math.sin((e + n) * 0.08) + 3.5 * Math.cos(n * 0.13 - e * 0.04);
      const rise = clamp((r - 38) / 45, 0, 1); // flat site in the middle, hills outside
      H[j * N + i] = (Math.max(0, ridge + 12) * 1.7 + 14) * rise * rise;
    }
  })();
  OV.terrainHeight = (e, n) => {
    const i = clamp(Math.round((e / SPAN + 0.5) * (N - 1)), 0, N - 1), j = clamp(Math.round((n / SPAN + 0.5) * (N - 1)), 0, N - 1);
    return H[j * N + i];
  };

  OV.drawTerrain = function (ctx, w, h, st, opt = {}) {
    const t = st.t;
    const orbit = (opt.yaw ?? 200) + Math.sin(t * 0.05) * 14;
    const dist = opt.dist ?? 78, ce = 0, cn = 8;
    const yawR = orbit * D2R;
    const cam = makeCam({ e: ce - Math.sin(yawR) * dist, n: cn - Math.cos(yawR) * dist, z: opt.camZ ?? 44, yaw: orbit, pitch: opt.pitch ?? 29, fov: opt.fov ?? 62 }, w, h);
    // background glow
    const g = ctx.createRadialGradient(w * 0.55, h * 0.45, 40, w * 0.55, h * 0.45, w * 0.75);
    g.addColorStop(0, "#14303a"); g.addColorStop(1, "#0a1417");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // ridgelines: one line per row of the height map, far to near,
    // each filled below so nearer ground hides what is behind it
    const rows = [];
    for (let j = 0; j < N; j += 2) {
      const n = (j / (N - 1) - 0.5) * SPAN;
      rows.push({ j, d: Math.abs(cam.o.n - n) });
    }
    rows.sort((x, y) => y.d - x.d);
    for (const { j } of rows) {
      const q = []; let top = 0;
      for (let i = 0; i < N; i++) {
        const e = (i / (N - 1) - 0.5) * SPAN, n = (j / (N - 1) - 0.5) * SPAN, z = H[j * N + i];
        const v = cam.p(e, n, z); if (!v) continue; q.push(v); top = Math.max(top, z);
      }
      if (q.length < 2) continue;
      ctx.beginPath(); ctx.moveTo(q[0].x, q[0].y);
      for (let k = 1; k < q.length; k++) ctx.lineTo(q[k].x, q[k].y);
      ctx.lineTo(q[q.length - 1].x, h + 10); ctx.lineTo(q[0].x, h + 10); ctx.closePath();
      ctx.fillStyle = "#0a1618"; ctx.fill();
      const depth = q[(q.length / 2) | 0].z, hk = clamp(top / 60, 0, 1), fade = clamp(1.6 - depth / 220, 0.3, 1);
      ctx.beginPath(); ctx.moveTo(q[0].x, q[0].y);
      for (let k = 1; k < q.length; k++) ctx.lineTo(q[k].x, q[k].y);
      ctx.strokeStyle = `rgba(${Math.round(60 + 140 * hk)},${Math.round(150 + 80 * hk)},${Math.round(160 + 70 * hk)},${(0.18 + 0.55 * hk) * fade})`;
      ctx.lineWidth = 1 + hk * 0.6; ctx.stroke();
    }
    const S = OV.SITE, ring = (cx, cn2, rad, col, dash) => {
      ctx.beginPath(); let first = true;
      for (let a = 0; a <= 360; a += 6) {
        const v = cam.p(cx + rad * Math.sin(a * D2R), cn2 + rad * Math.cos(a * D2R), 0.05); if (!v) { first = true; continue; }
        first ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y); first = false;
      }
      ctx.setLineDash(dash || []); ctx.strokeStyle = col; ctx.stroke(); ctx.setLineDash([]);
    };
    // ground node reach
    ctx.lineWidth = 1.5; ring(0, 0, S.node.reach, "rgba(143,182,204,.75)", [7, 6]);
    ring(0, 0, S.node.reach * 0.5, "rgba(143,182,204,.25)");
    // restricted area
    const ra = S.restricted;
    if (poly(ctx, cam, [[ra.e0, ra.n0], [ra.e1, ra.n0], [ra.e1, ra.n1], [ra.e0, ra.n1]], 0.05)) {
      ctx.fillStyle = "rgba(241,171,61,.16)"; ctx.fill(); ctx.strokeStyle = "#f1ab3d"; ctx.lineWidth = 2; ctx.stroke();
    }
    // ground node: hexagon prism
    const hex = [...Array(6)].map((_, k) => [1.2 * Math.sin((k * 60) * D2R), 1.2 * Math.cos((k * 60) * D2R)]);
    if (poly(ctx, cam, hex, 1.4)) { ctx.fillStyle = "#8fb6cc"; ctx.fill(); }
    const gnl = cam.p(0, 0, 1.4);
    // drone, its camera footprint and sight line
    const dp = st.drone_pose, dv = cam.p(dp.e, dp.n, dp.alt), dg = cam.p(dp.e, dp.n, 0);
    const out = { cam, anchors: {} };
    if (dv && dg) {
      ctx.strokeStyle = "rgba(188,166,238,.35)"; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(dv.x, dv.y); ctx.lineTo(dg.x, dg.y); ctx.stroke(); ctx.setLineDash([]);
      if (st.payload.gimbal_follow) {
        const f = st.focus, fv = cam.p(f.e, f.n, 1);
        if (fv) {
          const gr = ctx.createLinearGradient(dv.x, dv.y, fv.x, fv.y);
          gr.addColorStop(0, "rgba(188,166,238,.9)"); gr.addColorStop(1, "rgba(188,166,238,.15)");
          ctx.strokeStyle = gr; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -t * 20;
          ctx.beginPath(); ctx.moveTo(dv.x, dv.y); ctx.lineTo(fv.x, fv.y); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
        }
      }
      ctx.save(); ctx.translate(dv.x, dv.y);
      ctx.fillStyle = "#bca6ee"; ctx.strokeStyle = "#bca6ee"; ctx.lineWidth = 2;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(sx * 13, sy * 7); ctx.stroke(); ctx.beginPath(); ctx.ellipse(sx * 13, sy * 7, 7, 2.5, 0, 0, 7); ctx.stroke(); });
      ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, 7); ctx.fill(); ctx.restore();
      out.anchors.drone = { x: dv.x, y: dv.y };
    }
    if (gnl) { out.anchors.ground = { x: gnl.x, y: gnl.y }; ctx.font = "600 14px Archivo, sans-serif"; ctx.fillStyle = "#8fb6cc"; ctx.fillText("Ground node", gnl.x - 96, gnl.y + 4); }
    // things as stalks
    const C = { both: "#72d79e", ground: "#8fb6cc", drone: "#bca6ee" };
    for (const th of st.things) {
      const base = cam.p(th.e, th.n, OV.terrainHeight(th.e, th.n)), top = cam.p(th.e, th.n, OV.terrainHeight(th.e, th.n) + 5);
      if (!base || !top) continue;
      const c = C[th.status];
      ctx.fillStyle = c + "30"; ctx.beginPath(); ctx.ellipse(base.x, base.y, Math.max(6, Math.min(40, th.sure_m * base.s * 0.6)), Math.max(3, Math.min(18, th.sure_m * base.s * 0.27)), 0, 0, 7); ctx.fill();
      ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      if (th === st.focus && th.status === "both" && opt.pulse != null) {
        ctx.globalAlpha = 1 - opt.pulse; ctx.strokeStyle = c; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(base.x, base.y, 10 + opt.pulse * 60, (10 + opt.pulse * 60) * 0.45, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      }
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(top.x, top.y, th === st.focus ? 7 : 5, 0, 7); ctx.fill();
      if (th !== st.focus) {
        ctx.font = "600 15px Archivo, sans-serif"; ctx.fillStyle = "#dbe6e4";
        ctx.fillText(`${th.guess ? "Possible soldier?" : th.what} ${th.id}`, top.x + 10, top.y - 2);
        ctx.font = "13px Archivo, sans-serif"; ctx.fillStyle = c; ctx.fillText(OV.statusWord[th.status], top.x + 10, top.y + 15);
      }
      out.anchors[th.id] = { x: top.x, y: top.y, th };
    }
    return out;
  };
})();
