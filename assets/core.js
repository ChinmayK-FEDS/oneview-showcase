/* OneView showcase — shared core.
   A scripted simulation that produces state in the same shape as the
   drone station's GET /api/unified, so a screen built here can later be
   pointed at the real /ws with only the data source swapped. */
(function () {
  const OV = (window.OV = window.OV || {});

  /* ---------- the story, in the order the system really works ---------- */
  OV.STEPS = [
    { key: "detect",  dur: 7,  title: "Ground node spots someone",
      line: "LiDAR finds something 3.2 m away. The camera says it is a person, 83% sure. They are inside the restricted area." },
    { key: "cue",     dur: 5,  title: "The drone is asked to look",
      line: "A task opens by itself. The turret camera turns and the digital gimbal zooms in. Nobody pressed anything." },
    { key: "observe", dur: 10, title: "The drone gathers evidence",
      line: "It looks every 0.6 s: what its AI calls it, how sure, how big. Up to 4 pictures." },
    { key: "verify",  dur: 7,  title: "Both nodes agree",
      line: "The ground node checks the same spot and confirms it, 0.4 m apart. One record, seen by both." },
    { key: "decide",  dur: 12, title: "A person decides",
      line: "One card with everything both nodes know. A person confirms, dismisses or keeps watching. The system never acts." },
  ];
  const TOTAL = OV.STEPS.reduce((a, s) => a + s.dur, 0);
  OV.TOTAL = TOTAL;

  /* ---------- the site, in metres east (e) / north (n) of the ground node ---------- */
  OV.SITE = {
    node: { e: 0, n: 0, reach: 12 },
    restricted: { e0: -0.5, e1: 4.5, n0: 4, n1: 8.5 },
    drone: { e: 7, n: -8, alt: 17 },
    road: [[-60, -14], [60, -6], [60, -2], [-60, -10]],
    buildings: [
      { e: 14, n: 18, w: 8, d: 6, h: 5 },
      { e: -22, n: -16, w: 6, d: 9, h: 4 },
      { e: 26, n: -20, w: 10, d: 5, h: 6 },
    ],
    trees: [[-9, 14], [-12, 9], [9, 26], [-30, 18], [18, 4], [32, 8], [-4, -20], [-34, -2]],
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  OV.util = { clamp, lerp, ease };

  /* ---------- simulation ---------- */
  OV.createSim = function () {
    let t = 0, cycle = 0, paused = false;
    let decisions = {};
    const subs = [];

    function stepAt(lt) {
      let acc = 0;
      for (let i = 0; i < OV.STEPS.length; i++) {
        const d = OV.STEPS[i].dur;
        if (lt < acc + d) return { i, p: (lt - acc) / d, start: acc };
        acc += d;
      }
      return { i: OV.STEPS.length - 1, p: 1, start: TOTAL - OV.STEPS.at(-1).dur };
    }
    const startOf = (i) => OV.STEPS.slice(0, i).reduce((a, s) => a + s.dur, 0);

    function compute() {
      const lt = t % TOTAL;
      const { i, p } = stepAt(lt);
      const S = OV.SITE;
      const wob = (k, a = 0.25) => Math.sin(t * 0.7 + k) * a;

      /* ---- M2: the person the story is about ---- */
      let m2e, m2n;
      if (i === 0) { const q = ease(clamp(p * 1.3, 0, 1)); m2e = lerp(-4, 1.96, q); m2n = lerp(1.5, 6.03, q); }
      else { m2e = 1.96 + wob(1, 0.18); m2n = 6.03 + wob(2, 0.12); }
      const verified = i > 0 || p > 0.35;
      const both = i > 3 || (i === 3 && p > 0.5);
      const droneConf = i < 2 ? null : i === 2 ? 0.55 + 0.4 * ease(p) : 0.95;
      const looks = i < 2 ? 0 : i === 2 ? Math.round(p * 8) : 8;
      const detLooks = i < 2 ? 0 : i === 2 ? Math.round(p * 5) : 5;
      const pics = i < 2 ? 0 : i === 2 ? Math.min(3, Math.floor(p * 4)) : 3;
      const taskState = i === 0 ? null : ["", "turning", "observing", "checking", "ready"][i];
      const groundChecked = i > 3 || (i === 3 && p > 0.35);
      const joint = i > 3 || (i === 3 && p > 0.75);
      const decision = decisions["D3"] || null;

      const m2 = {
        id: "M2", ground_id: "T102", what: "Person", label: "human",
        status: both ? "both" : "ground",
        status_text: both ? "seen by both nodes" : "seen by the ground node",
        e: +m2e.toFixed(2), n: +m2n.toFixed(2), sure_m: both ? 0.1 : 0.3,
        speed_ms: i === 0 ? 1.1 : 0.2, age_s: Math.round(lt + 3),
        combined_conf: both ? 0.99 : verified ? 0.83 : 0.4,
        attention: verified ? "high" : null,
        why: "Inside the restricted area",
        ground: verified ? { id: "T102", verified: true, cam_conf: 0.83, lidar_range: 3.2 + wob(3, 0.1),
          posture: "standing", holding: null, cams: ["camera-01"], conf: 0.83 } : { id: "T102", verified: false, conf: 0.4, lidar_range: 3.6 },
        drone: droneConf ? { conf: +droneConf.toFixed(2), sure_m: 7.4, identified: "Person, standing", label: "Person", pictures: pics, looks, det_looks: detLooks } : null,
        task: taskState ? {
          id: "D3", state: taskState, source: "ground node", kind: "restricted area",
          reason: "T102 is inside the restricted area", decision,
          joint_report: joint ? "J-D3" : null, pictures: pics,
          checks: {
            ground: groundChecked ? { verdict: "confirmed", track: "T102", dist_m: 0.4 } : null,
            drone: i >= 3 ? { verdict: "confirmed", looks: 8, det_looks: 5 } : null,
            joint: both ? "both" : null,
          },
        } : null,
      };

      /* ---- the rest of the field: drone-only things the ground node can't reach ---- */
      const m26 = {
        id: "M26", what: "Tank", label: "tank", status: "drone", status_text: "drone only",
        e: -36, n: 30, sure_m: 3.1, speed_ms: 0, age_s: 140, combined_conf: 0.96, attention: "medium",
        why: "Vehicle outside the ground node's reach",
        drone: { conf: 0.96, sure_m: 3.1, identified: "Tank", label: "Tank", pictures: 4, looks: 13, det_looks: 12 },
        task: { id: "D5", state: "ready", source: "drone", kind: "vehicle", decision: decisions["D5"] || null,
          checks: { ground: { verdict: "out of reach" }, drone: { verdict: "confirmed" }, joint: "drone only" } },
      };
      const m31 = {
        id: "M31", what: "Possible soldier", label: "person", status: "drone", status_text: "drone only",
        e: -21 + wob(4, 1.2), n: 1 + wob(5, 0.8), sure_m: 5.2, speed_ms: 0.6, age_s: 64, combined_conf: 0.71, attention: "medium",
        guess: true, evidence: "Held weapon and gear seen. Shown as a guess.",
        why: "Held weapon and gear seen, a guess",
        drone: { conf: 0.71, sure_m: 5.2, identified: "Person, holding a long object", label: "Person", pictures: 2, looks: 9, det_looks: 6 },
        task: { id: "D6", state: "ready", source: "drone", kind: "person outside reach", decision: decisions["D6"] || null,
          checks: { ground: { verdict: "out of reach" }, drone: { verdict: "confirmed" }, joint: "drone only" } },
      };
      const m27 = {
        id: "M27", what: "Person", label: "person", status: "drone", status_text: "drone only",
        e: 18 + wob(6, 1.5), n: 22 + wob(7, 1), sure_m: 6.8, speed_ms: 0.9, age_s: 30, combined_conf: 0.69, attention: null,
        why: "Walking on the far side of the road",
        drone: { conf: 0.69, sure_m: 6.8, identified: "Person, walking", label: "Person", pictures: 1, looks: 5, det_looks: 3 },
        task: null,
      };

      const things = [m2, m31, m26, m27];
      const order = { high: 0, medium: 1 };
      things.sort((a, b) => (order[a.attention] ?? 2) - (order[b.attention] ?? 2) || (a.status === "both" ? -1 : 0) || b.combined_conf - a.combined_conf);
      const counts = { both: 0, ground: 0, drone: 0 };
      things.forEach((x) => counts[x.status]++);
      const waiting = things.filter((x) => x.task && x.task.state === "ready" && !x.task.decision).length;

      /* ---- payload: turret + gimbal ---- */
      let turret = 0;
      if (i === 1) turret = lerp(0, 38, ease(p));
      else if (i >= 2) turret = 38;
      const gimbalOn = i >= 1 ? "M2" : null;

      /* ---- timeline for M2 (seconds into this run) ---- */
      const timeline = [
        { k: "detect",  label: "Ground node detected it",       at: 2.4,               done: lt >= 2.4 },
        { k: "cue",     label: "Drone task D3 opened",          at: startOf(1),        done: i >= 1 },
        { k: "turn",    label: "Turret turned to 38°",          at: startOf(1) + 3.6,  done: i > 1 || (i === 1 && p > 0.72) },
        { k: "observe", label: "8 looks, 5 say person",         at: startOf(2) + 9.5,  done: i > 2 || (i === 2 && p > 0.95) },
        { k: "check",   label: "Ground node confirmed, 0.4 m",  at: startOf(3) + 2.5,  done: groundChecked },
        { k: "report",  label: "Joint report J-D3",             at: startOf(3) + 5.3,  done: joint },
        { k: "decide",  label: decision ? `Operator: ${decision}` : "Waiting for a person", at: null, done: !!decision },
      ];

      return {
        mode: "sim", t, lt, cycle, step: i, p, steps: OV.STEPS,
        counts, waiting, things, focus: m2,
        payload: { turret_deg: turret, gimbal_follow: gimbalOn, gps: { fix: "3D", sats: 9, sure_m: 4 } },
        drone_pose: { e: OV.SITE.drone.e + wob(8, 0.4), n: OV.SITE.drone.n + wob(9, 0.3), alt: OV.SITE.drone.alt, heading: 22 },
        joint_reports: joint ? [{ id: "J-D3", what: "Person", verdict: "both",
          where: { from_ground_node: { m: Math.hypot(m2e, m2n).toFixed(1), bearing_deg: Math.round((Math.atan2(m2e, m2n) * 180 / Math.PI + 360) % 360) },
                   lat: 19.13362, lon: 72.91541 } }] : [],
        timeline,
        visitors: 171 + cycle * 3,
      };
    }

    let state = compute();
    const api = {
      get state() { return state; },
      tick(dt) {
        if (!paused) {
          const before = Math.floor(t / TOTAL);
          t += dt;
          cycle = Math.floor(t / TOTAL);
          if (cycle !== before) decisions = {};
        }
        state = compute();
        subs.forEach((f) => f(state));
      },
      on(f) { subs.push(f); },
      toggle() { paused = !paused; return paused; },
      jump(i) { t = cycle * TOTAL + startOf(((i % OV.STEPS.length) + OV.STEPS.length) % OV.STEPS.length) + 0.01; },
      next() { api.jump(state.step + 1); },
      prev() { api.jump(state.step - 1); },
      decide(task, d) { decisions[task] = d; },
      seek(s) { t = s; },
      get paused() { return paused; },
    };
    return api;
  };

  /* ---------- stage scaling + run loop ---------- */
  OV.mount = function ({ onFrame, fps = 30 } = {}) {
    const stage = document.querySelector(".stage");
    const fit = () => {
      const s = Math.min(innerWidth / 1920, innerHeight / 1080);
      stage.style.transform = `translate(${(innerWidth - 1920 * s) / 2}px, ${(innerHeight - 1080 * s) / 2}px) scale(${s})`;
    };
    addEventListener("resize", fit); fit();
    if (new URLSearchParams(location.search).has("kiosk")) document.body.classList.add("kiosk");

    const sim = OV.createSim();
    const q = new URLSearchParams(location.search);
    if (q.has("t")) sim.seek(+q.get("t"));
    if (q.has("hold")) sim.toggle();
    let last = performance.now(), acc = 0;
    const frame = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now; acc += dt;
      if (acc >= 1 / fps) { sim.tick(acc); onFrame && onFrame(sim.state, acc); acc = 0; }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);

    // demo controls: presenter can step the story
    const ctl = document.createElement("div");
    ctl.className = "demo-ctl";
    ctl.innerHTML = `<a href="../">All directions</a><button data-a="prev">◀ Step</button><button data-a="toggle">Pause</button><button data-a="next">Step ▶</button>`;
    ctl.addEventListener("click", (e) => {
      const a = e.target.dataset.a; if (!a) return;
      const r = sim[a](); if (a === "toggle") e.target.textContent = r ? "Play" : "Pause";
    });
    document.body.appendChild(ctl);
    addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") sim.next();
      if (e.key === "ArrowLeft") sim.prev();
      if (e.key === " ") { e.preventDefault(); sim.toggle(); }
    });
    return sim;
  };

  /* ---------- helpers ---------- */
  OV.pct = (x) => (x == null ? "–" : Math.round(x * 100) + "%");
  OV.clock = () => new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  OV.statusWord = { both: "Seen by both", ground: "Ground node", drone: "Drone only" };
  OV.verdictText = (v) => ({ confirmed: "Confirmed", "not seen": "Not seen", "out of reach": "Out of its reach", unsure: "Not sure" }[v] || "Checking…");
  OV.hiDPI = function (canvas) {
    const r = Math.min(2, window.devicePixelRatio || 1) * 1;
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(w * r); canvas.height = Math.round(h * r);
    const ctx = canvas.getContext("2d"); ctx.setTransform(r, 0, 0, r, 0, 0);
    return { ctx, w, h };
  };
})();
