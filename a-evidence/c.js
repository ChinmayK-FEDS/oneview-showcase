(function () {
  const $ = (s) => document.querySelector(s);
  const focus = OV.hiDPI($("#focus"));
  const mini = OV.hiDPI($("#mini"));

  const FLOW = ["Detect", "Cue the drone", "Observe", "Cross-check", "A person decides"];
  $("#flow").innerHTML = FLOW.map((f, i) => `${i ? "<em>›</em>" : ""}<span>${f}</span>`).join("");
  const flow = [...$("#flow").querySelectorAll("span")];

  const VIEWS = ["ground-1", "cam-a", "cam-b", "gimbal"];
  $("#strip").innerHTML = VIEWS.map((v) => `<div class="tile" data-v="${v}"><canvas></canvas><small>${OV.VIEWS[v]}</small></div>`).join("") +
    `<div class="tile"><div class="no-picture"><small>Ground camera 2<br>No picture</small></div></div>`;
  const tiles = {}; document.querySelectorAll(".tile[data-v]").forEach((t) => (tiles[t.dataset.v] = { el: t, c: null }));
  let pinned = null;
  $("#strip").addEventListener("click", (e) => { const t = e.target.closest(".tile[data-v]"); if (t) pinned = pinned === t.dataset.v ? null : t.dataset.v; });

  let selected = null; // thing id chosen by a person; null = follow the story
  $("#rows").addEventListener("click", (e) => { const r = e.target.closest(".row[data-id]"); if (r) selected = selected === r.dataset.id ? null : r.dataset.id; drawerKey = ""; });

  const autoView = (st) => ["ground-1", "cam-b", "gimbal", "gimbal", "gimbal"][st.step];
  let frame = 0, rowsKey = "", drawerKey = "", tlKey = "";

  const sim = OV.mount({
    fps: 24,
    onFrame(st) {
      frame++;
      flow.forEach((f, i) => (f.className = i < st.step ? "done" : i === st.step ? "on" : ""));

      // camera wall
      if (frame % 2 === 0) {
        const v = pinned || autoView(st);
        const hits = OV.drawCam(focus.ctx, focus.w, focus.h, v, st);
        $("#fname").textContent = OV.VIEWS[v];
        $("#fdet").textContent = hits.length ? hits.map((h) => `${h.th.guess ? "Possible soldier?" : h.th.what} ${OV.pct(h.conf)}`).slice(0, 3).join(", ") : "Nothing detected";
        $("#fwhy").textContent = pinned ? "Kept in focus by you" : st.step === 0 ? "Shown large: the ground node is detecting here" : "Shown large: the drone's task D3 is here";
        if (frame % 6 === 0) VIEWS.forEach((k) => {
          const t = tiles[k]; if (!t.c) t.c = OV.hiDPI(t.el.querySelector("canvas"));
          OV.drawCam(t.c.ctx, t.c.w, t.c.h, k, st, { watermark: false });
          t.el.classList.toggle("on", k === v);
        });
      }

      // evidence list
      const sel = st.things.find((x) => x.id === selected) || st.focus;
      const rk = st.things.map((x) => x.id + x.status + x.combined_conf + (x.task && x.task.decision)).join() + sel.id;
      if (rk !== rowsKey) {
        rowsKey = rk;
        $("#counts").textContent = `${st.counts.both} seen by both, ${st.counts.ground} ground only, ${st.counts.drone} drone only`;
        const gtxt = (x) => x.status === "drone" ? "Can't reach" : x.ground && x.ground.verified ? OV.pct(x.ground.conf) : "LiDAR only";
        const dtxt = (x) => x.drone ? OV.pct(x.drone.conf) : x.task ? "Looking" : "Not asked";
        $("#rows").innerHTML = `<div class="row head"><span>Thing</span><span>Seen by</span><span>Ground</span><span>Drone</span><span style="text-align:right">Together</span></div>` +
          st.things.map((x) => `<div class="row ${x === sel ? "sel" : ""}" data-id="${x.id}">
            <span class="nm"><b>${x.guess ? "Possible soldier?" : x.what}</b><small>${x.id}</small></span>
            <span><span class="tag ${x.status}">${OV.statusWord[x.status]}</span></span>
            <span class="c">${gtxt(x)}</span><span class="c">${dtxt(x)}</span>
            <span class="tog" style="color:var(--${x.status})">${OV.pct(x.combined_conf)}</span></div>`).join("");
      }

      // detail drawer: both nodes side by side
      const t = sel.task, cg = t && t.checks.ground;
      const dk = [sel.id, sel.status, st.step, t && t.state, t && t.decision, sel.drone && sel.drone.pictures, !!cg].join();
      if (dk !== drawerKey) {
        drawerKey = dk;
        const gPic = sel.ground && sel.ground.verified;
        const gV = sel.status === "drone" ? "Out of its reach" : cg ? OV.verdictText(cg.verdict) : gPic ? "A person, 83% sure" : "Something, LiDAR only";
        const gS = sel.status === "drone" ? "It cannot say. The drone is the only witness." : cg ? `${cg.dist_m} m from the drone's spot` : "LiDAR and camera";
        const dV = sel.drone ? `${sel.drone.identified}` : t ? "Turning to look" : "Not asked yet";
        const dS = sel.drone ? `${sel.drone.det_looks} of ${sel.drone.looks} looks, ${OV.pct(sel.drone.conf)} sure` : t ? `Turret ${Math.round(st.payload.turret_deg)}°` : "";
        const ready = t && t.state === "ready" && (sel !== st.focus || st.step === 4);
        $("#drawer").innerHTML = `
          <div class="h"><b>${sel.guess ? "Possible soldier?" : sel.what} ${sel.id}</b><span class="tag ${sel.status}">${OV.statusWord[sel.status]}</span>${sel.attention ? `<span class="tag ${sel.attention === "high" ? "high" : "attn"}">Needs a person</span>` : ""}</div>
          <div class="why">${sel.why}. ${Math.hypot(sel.e, sel.n).toFixed(1)} m from the ground node${sel.speed_ms > 0.3 ? `, moving ${sel.speed_ms} m/s` : ""}.</div>
          <div class="pair">
            <div class="side-n g"><div class="pic">${gPic ? `<canvas data-v="ground-1"></canvas>` : `<div class="no-picture">No picture</div>`}</div>
              <div class="meta"><div class="who">Ground node</div><div class="v">${gV}</div><div class="s">${gS}</div></div></div>
            <div class="side-n d"><div class="pic">${sel.drone && sel.drone.pictures ? `<canvas data-v="gimbal"></canvas>` : `<div class="no-picture">No picture yet</div>`}</div>
              <div class="meta"><div class="who">Drone node</div><div class="v">${dV}</div><div class="s">${dS}</div></div></div>
          </div>
          ${sel.guess ? `<div class="guess">${sel.evidence}</div>` : ""}
          <div class="sum"><div class="pc" style="color:var(--${sel.status})">${OV.pct(sel.combined_conf)}</div>
            <div class="pt">${sel.status === "both" ? "Chance at least one node is right, both together" : "One node only"}</div>
            ${t && t.decision ? `<div class="acts" style="color:var(--both)">Operator: ${t.decision}</div>` : ready ? `<div class="acts"><button class="yes" data-d="confirmed">Confirm</button><button data-d="dismissed">Dismiss</button><button data-d="watching">Keep watching</button></div>` : ""}</div>`;
        $("#drawer").querySelectorAll("canvas").forEach((c) => {
          const h = OV.hiDPI(c);
          OV.drawCam(h.ctx, h.w, h.h, c.dataset.v, st, { watermark: true, target: c.dataset.v === "gimbal" ? sel : null });
        });
      }

      // timeline for the story's thing
      const tk = st.timeline.map((e) => e.done + e.label).join();
      if (tk !== tlKey) {
        tlKey = tk;
        $("#tlh").innerHTML = `Timeline for Person M2 <span>every step is kept for after-action review</span>`;
        const firstOpen = st.timeline.findIndex((e) => !e.done);
        $("#tl").innerHTML = st.timeline.map((e, i) => `<div class="ev ${e.done ? "done" : i === firstOpen ? "next" : ""}"><i></i><b>${e.label}</b><span>${e.done && e.at != null ? `at ${e.at.toFixed(1)} s` : e.done ? "" : "not yet"}</span></div>`).join("");
      }

      if (frame % 2 === 0) {
        const s3 = OV.STEPS.slice(0, 3).reduce((a, s) => a + s.dur, 0) + 3.5, el = st.lt - s3;
        OV.drawMap2D(mini.ctx, mini.w, mini.h, st, { scale: 3.2, ce: -2, cn: 4, compact: true, selected: sel, pulse: el > 0 && el < 6 ? (el % 2) / 2 : null });
      }
    },
  });
  $("#drawer").addEventListener("click", (e) => {
    const d = e.target.dataset.d; if (!d) return;
    const sel = sim.state.things.find((x) => x.id === selected) || sim.state.focus;
    if (sel.task) { sim.decide(sel.task.id, d); drawerKey = ""; }
  });
})();
