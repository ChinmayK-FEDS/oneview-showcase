(function () {
  const $ = (s) => document.querySelector(s);
  const map = OV.hiDPI($("#map"));

  $("#rail").innerHTML = OV.STEPS.map((s) => `<div>${s.title}</div>`).join("");
  const rail = [...$("#rail").children];

  const SHOTS = [
    { v: "ground-1", who: "g", name: "Ground camera 1", need: (st) => st.focus.ground.verified, wait: "The ground camera hasn't seen it yet" },
    { v: "gimbal", who: "d", name: "Drone picture 1", need: (st) => (st.focus.drone || {}).pictures >= 1, wait: "The drone takes pictures once it is looking" },
    { v: "cam-b", who: "d", name: "Drone picture 2", need: (st) => (st.focus.drone || {}).pictures >= 2, wait: "Waiting for the second picture" },
    { v: "cam-a", who: "d", name: "Drone picture 3", need: (st) => (st.focus.drone || {}).pictures >= 3, wait: "Waiting for the third picture" },
  ];
  $("#evidence").innerHTML = SHOTS.map((s, i) => `<div class="shot ${s.who}" data-i="${i}"><canvas></canvas><small>${s.name}</small><div class="wait">${s.wait}</div></div>`).join("") + `<div class="decide" id="decide"></div>`;
  const shotEls = [...document.querySelectorAll(".shot")];
  const shotState = SHOTS.map(() => false);

  let stepShown = -1, decideKey = "", saysKey = "";
  const sim = OV.mount({
    fps: 24,
    onFrame(st) {
      const f = st.focus, task = f.task, d = f.drone;
      if (st.step !== stepShown) {
        stepShown = st.step;
        const s = OV.STEPS[st.step];
        $("#num").textContent = st.step + 1;
        $("#title").textContent = s.title;
        $("#line").textContent = s.line;
        rail.forEach((r, i) => (r.className = i < st.step ? "done" : i === st.step ? "on" : ""));
      }
      const s3 = OV.STEPS.slice(0, 3).reduce((a, s) => a + s.dur, 0) + 3.5, el = st.lt - s3;
      OV.drawMap2D(map.ctx, map.w, map.h, st, { theme: "day", scale: 12, ce: 1, cn: 5, selected: f, pulse: el > 0 && el < 6 ? (el % 2) / 2 : null });

      // what each sensor says
      const checked = task && task.checks.ground;
      const rows = [
        { c: "g", src: "Ground node, LiDAR", val: `Something ${f.ground.lidar_range.toFixed(1)} m away`, lit: st.step > 0 || st.p > 0.08 },
        { c: "g", src: "Ground node, camera", val: f.ground.verified ? "A person, 83% sure" : "Looking…", lit: f.ground.verified },
        { c: "d", src: "Drone node", val: !task ? "Not asked yet" : !d ? `Turning to look, turret ${Math.round(st.payload.turret_deg)}°` : `${d.det_looks} of ${d.looks} looks say person, ${OV.pct(d.conf)}`, lit: !!task },
        { c: "g", src: "Ground node, cross-check", val: checked ? `Confirmed, ${checked.dist_m} m from the drone's spot` : "Not checked yet", lit: !!checked },
        { c: "o", src: "OneView", val: f.status === "both" ? `Seen by both, ${OV.pct(f.combined_conf)} sure` : "One node so far", lit: f.status === "both", final: true },
      ];
      const sk = rows.map((r) => r.val + r.lit).join();
      if (sk !== saysKey) {
        saysKey = sk;
        $("#says").innerHTML = rows.map((r) => `<div class="row ${r.lit ? "lit" : ""} ${r.final ? "final" : ""}"><div class="src ${r.c}">${r.src}</div><div class="val">${r.val}</div></div>`).join("");
      }

      // evidence pictures: drawn once when they arrive, then kept (they are evidence, not live video)
      SHOTS.forEach((s, i) => {
        const ok = s.need(st);
        if (ok && !shotState[i]) { const h = OV.hiDPI(shotEls[i].querySelector("canvas")); OV.drawCam(h.ctx, h.w, h.h, s.v, st); }
        if (ok !== shotState[i]) { shotState[i] = ok; shotEls[i].querySelector(".wait").style.display = ok ? "none" : "grid"; }
      });

      const dk = [st.step, task && task.decision, f.status].join();
      if (dk !== decideKey) {
        decideKey = dk;
        const D = $("#decide");
        if (st.step < 4) {
          D.innerHTML = `<div class="h">Review card</div><div class="t">${task ? "Gathering evidence" : "No card yet"}</div><div class="d">When the evidence is in, one card goes to a person. The system never acts on its own.</div>`;
        } else if (task.decision) {
          D.innerHTML = `<div class="h">Joint report J-D3</div><div class="t">Operator: ${task.decision}</div><div class="d">Every detection and decision is kept for the record.</div>`;
        } else {
          D.innerHTML = `<div class="h">Joint report J-D3, waiting for a person</div><div class="t">Person inside the restricted area</div><div class="d">Seen by both nodes, 99% sure together. ${st.joint_reports[0] ? st.joint_reports[0].where.from_ground_node.m : ""} m from the ground node.</div>
            <div class="acts"><button class="yes" data-d="confirmed">Confirm</button><button data-d="dismissed">Dismiss</button><button data-d="watching">Keep watching</button></div>`;
        }
      }
      $("#tracked").textContent = st.things.length;
      $("#bothN").textContent = st.counts.both;
    },
  });
  $("#evidence").addEventListener("click", (e) => { const d = e.target.dataset.d; if (d) sim.decide("D3", d); });
})();
