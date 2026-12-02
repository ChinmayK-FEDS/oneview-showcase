(function () {
  const $ = (s) => document.querySelector(s);
  const hero = $("#hero").getContext("2d");
  const big = OV.hiDPI($("#bigcam"));

  // thumbs
  const ALL = ["ground-1", "cam-b", "gimbal", "cam-a"];
  const thumbs = {};
  ALL.forEach((v) => {
    const d = document.createElement("div"); d.className = "thumb"; d.dataset.v = v;
    d.innerHTML = `<canvas></canvas><small>${OV.SHORT[v]}</small>`;
    $("#thumbs").appendChild(d);
    thumbs[v] = { el: d, c: null };
  });
  let pinned = null;
  $("#thumbs").addEventListener("click", (e) => { const t = e.target.closest(".thumb"); if (t) pinned = pinned === t.dataset.v ? null : t.dataset.v; });

  // story list
  $("#steps").innerHTML = OV.STEPS.map((s, i) => `<li><span class="n">${i + 1}</span><span class="t">${s.title}</span><span class="line">${s.line}</span><span class="bar"><i></i></span></li>`).join("");
  const lis = [...document.querySelectorAll("#steps li")];

  const autoView = (st) => ["ground-1", "cam-b", "gimbal", "gimbal", "gimbal"][st.step];

  let floatKey = "", reportKey = "", frame = 0;
  const sim = OV.mount({
    fps: 30,
    onFrame(st) {
      frame++;
      const lt = st.lt;
      // calm "seen by both" pulse: three rings, then still
      const s3 = OV.STEPS.slice(0, 3).reduce((a, s) => a + s.dur, 0) + 3.5;
      const el = lt - s3, pulse = el > 0 && el < 6 ? (el % 2) / 2 : null;

      const out = OV.drawTerrain(hero, 1920, 1080, st, { pulse, yaw: 196, dist: 84, camZ: 38, pitch: 17, fov: 60 });

      // story
      lis.forEach((li, i) => { li.className = i < st.step ? "done" : i === st.step ? "now" : ""; });
      lis[st.step].querySelector(".bar i").style.width = (st.p * 100).toFixed(1) + "%";

      // cameras (12 fps is plenty)
      if (frame % 2 === 0) {
        const v = pinned || autoView(st);
        big.ctx.clearRect(0, 0, big.w, big.h);
        const hits = OV.drawCam(big.ctx, big.w, big.h, v, st);
        $("#bigcap").textContent = OV.VIEWS[v];
        $("#bigsub").textContent = pinned ? "Kept in focus" : hits.length ? `${hits[0].th.what} ${OV.pct(hits[0].conf)}` : "Nothing detected";
        if (frame % 6 === 0) ALL.forEach((k) => {
          const t = thumbs[k];
          if (!t.c) t.c = OV.hiDPI(t.el.querySelector("canvas"));
          OV.drawCam(t.c.ctx, t.c.w, t.c.h, k, st, { watermark: false });
          t.el.classList.toggle("on", k === v);
        });
      }

      // floating card
      const f = st.focus, a = out.anchors[f.id];
      const card = $("#float");
      const task = f.task;
      const key = [f.status, st.step, task && task.state, task && task.decision, f.drone && f.drone.looks, task && task.checks.ground && 1].join("|");
      if (key !== floatKey) {
        floatKey = key;
        const g = f.ground, d = f.drone;
        const gV = task && task.checks.ground ? `${OV.verdictText(task.checks.ground.verdict)}` : g.verified ? "Person, 83% sure" : "Something 3.6 m away";
        const gS = task && task.checks.ground ? `${task.checks.ground.dist_m} m from the drone's spot` : g.verified ? "LiDAR and camera agree" : "LiDAR only so far";
        const dV = !task ? "Not asked yet" : !d ? "Turning to look" : `${d.det_looks} of ${d.looks} looks: person`;
        const dS = d ? `${OV.pct(d.conf)} sure, ${d.pictures} pictures` : task ? `Turret ${Math.round(st.payload.turret_deg)}°` : "Waiting for a cue";
        card.innerHTML = `
          <div class="head"><span class="what">${f.what}</span><span class="id">${f.id}</span>
            <span class="tag ${f.status}" style="margin-left:auto">${OV.statusWord[f.status]}</span></div>
          <div class="why">${f.attention ? f.why : "Walking toward the restricted area"}</div>
          <div class="nodes">
            <div class="node g"><div class="who">Ground node</div><div class="v">${gV}</div><div class="s">${gS}</div></div>
            <div class="node d"><div class="who">Drone node</div><div class="v">${dV}</div><div class="s">${dS}</div></div>
          </div>
          <div class="together"><b style="color:var(--${f.status})">${OV.pct(f.combined_conf)}</b><span>${f.status === "both" ? "sure, with both nodes together" : "sure, one node so far"}</span></div>
          ${st.step === 4 ? (task.decision
            ? `<div class="decided">Decided by the operator: ${task.decision}. Kept for the record.</div>`
            : `<div class="acts"><button class="yes" data-d="confirmed">Confirm</button><button data-d="dismissed">Dismiss</button><button data-d="watching">Keep watching</button></div>`) : ""}`;
      }
      if (a) {
        const x = Math.min(1920 - 520 - 400, Math.max(470, a.x + 90)), y = Math.max(140, Math.min(560, a.y - 260));
        card.style.left = x + "px"; card.style.top = y + "px";
        const L = $("#leadline"); L.setAttribute("x1", a.x); L.setAttribute("y1", a.y); L.setAttribute("x2", x); L.setAttribute("y2", y + 40);
      }

      // dock
      $("#sTracked").textContent = st.things.length;
      $("#sBoth").textContent = st.counts.both;
      $("#sWait").textContent = st.waiting;
      const jr = st.joint_reports[0];
      const rk = jr ? jr.id + (task && task.decision) : "none" + (st.step > 0);
      if (rk !== reportKey) {
        reportKey = rk;
        const R = $("#report");
        if (!jr) {
          R.innerHTML = `<div class="empty">When both nodes see the same thing, their evidence is joined into one report here.</div>`;
        } else {
          R.innerHTML = `<div><div class="rt">Joint report ${jr.id}</div>
              <div class="rh">Person in the restricted area, seen by both nodes</div>
              <div class="rd">Ground node confirmed it 0.4 m from the drone's spot. Drone: 5 of 8 looks say person. ${jr.where.from_ground_node.m} m from the ground node, bearing ${jr.where.from_ground_node.bearing_deg}°.${task.decision ? ` Operator: ${task.decision}.` : ""}</div></div>
            <div class="pics">
              <div class="pic g"><canvas data-v="ground-1"></canvas><small>Ground camera</small></div>
              <div class="pic d"><canvas data-v="gimbal"></canvas><small>Drone</small></div>
              <div class="pic d"><canvas data-v="cam-b"></canvas><small>Drone</small></div>
            </div>`;
          R.querySelectorAll("canvas").forEach((c) => { const h = OV.hiDPI(c); OV.drawCam(h.ctx, h.w, h.h, c.dataset.v, st, { watermark: false }); });
        }
      }
      if (frame % 15 === 0) $("#clock").textContent = OV.clock();
    },
  });

  $("#float").addEventListener("click", (e) => { const d = e.target.dataset.d; if (d) sim.decide("D3", d); });
})();
