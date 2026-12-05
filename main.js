/* Tony Wang · portfolio. Plain JS, no dependencies. */
(() => {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };

  /* ---------- Small bits: clock, year ---------- */
  const pad2 = (n) => String(n).padStart(2, "0");
  $("#year").textContent = new Date().getFullYear();

  /* ---------- Hue (shared by knob + canvas) ---------- */
  const DEFAULT_HUE = 32; // signal orange
  const savedHue = store.get("accentHue");
  let hue = savedHue === null ? DEFAULT_HUE : Number(savedHue);
  if (!Number.isFinite(hue)) hue = DEFAULT_HUE;
  const hueListeners = [];
  function setHue(h, save = true) {
    hue = ((Math.round(h) % 360) + 360) % 360;
    root.style.setProperty("--h", hue);
    if (save) store.set("accentHue", hue);
    hueListeners.forEach((fn) => fn(hue));
  }

  /* ---------- Rotating word ---------- */
  const swapEl = $(".swap");
  const words = ["circuit boards", "AI tools", "desktop apps", "data pipelines", "browser games"];
  let wi = 0;
  if (!reduceMotion) {
    setInterval(() => {
      swapEl.classList.add("out");
      setTimeout(() => {
        wi = (wi + 1) % words.length;
        swapEl.textContent = words[wi];
        swapEl.classList.remove("out");
      }, 220);
    }, 2800);
  }

  /* ---------- Rotary encoder knob ---------- */
  const knob = $("#knob");
  const cap = $(".knob-cap", knob);
  let rot = hue; // degrees of rotation, unbounded
  function renderKnob() {
    cap.style.setProperty("--rot", rot + "deg");
    knob.setAttribute("aria-valuenow", hue);
    knob.setAttribute("aria-valuetext", "hue " + hue);
  }
  hueListeners.push(renderKnob);
  setHue(hue, false);

  function turn(delta) {
    rot += delta;
    setHue(rot);
  }
  let dragging = false, lastAngle = 0;
  const angleOf = (e) => {
    const r = knob.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
  };
  knob.addEventListener("pointerdown", (e) => {
    dragging = true;
    lastAngle = angleOf(e);
    knob.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  knob.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const a = angleOf(e);
    let d = a - lastAngle;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    lastAngle = a;
    turn(d);
  });
  const endDrag = () => { dragging = false; };
  knob.addEventListener("pointerup", endDrag);
  knob.addEventListener("pointercancel", endDrag);
  knob.addEventListener("wheel", (e) => {
    e.preventDefault();
    turn(e.deltaY > 0 ? 12 : -12);
  }, { passive: false });
  knob.addEventListener("keydown", (e) => {
    const step = e.shiftKey ? 30 : 10;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") turn(step);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") turn(-step);
    else if (e.key === "Home") { rot = DEFAULT_HUE; setHue(rot); }
    else return;
    e.preventDefault();
    e.stopPropagation();
  });

  /* ---------- Scroll reveal ---------- */
  if ("IntersectionObserver" in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    $$(".reveal").forEach((el, i) => {
      el.style.transitionDelay = (i % 2) * 80 + "ms";
      io.observe(el);
    });
  } else {
    $$(".reveal").forEach((el) => el.classList.add("in"));
  }

  /* ---------- Filters ---------- */
  const chips = $$(".chip");
  chips.forEach((chip) => chip.addEventListener("click", () => {
    const f = chip.dataset.filter;
    chips.forEach((c) => {
      const on = c === chip;
      c.classList.toggle("on", on);
      c.setAttribute("aria-pressed", on);
    });
    $$(".card").forEach((card) => {
      const show = f === "all" || card.dataset.tags.split(" ").includes(f);
      card.classList.toggle("hide", !show);
    });
  }));

  /* ---------- Opportune: worker-pool race ---------- */
  const TASKS = 16;
  const lanes = $$(".lane").map((lane) => {
    const slots = $(".slots", lane);
    const workers = Number(slots.dataset.workers);
    slots.innerHTML = "";
    const els = [];
    for (let i = 0; i < TASKS; i++) {
      const s = document.createElement("div");
      s.className = "slot";
      s.appendChild(document.createElement("i"));
      slots.appendChild(s);
      els.push(s);
    }
    // Scaled to the README's measurements: ~60 s sequential, < 20 s with 8 workers.
    // Parallel calls are slower each (shared rate limits) but overlap.
    const per = workers === 1 ? 3.75 : 7.5;
    const overhead = workers === 1 ? 0 : 3;
    const free = new Array(workers).fill(overhead);
    const plan = els.map((el, i) => {
      let w = 0;
      for (let k = 1; k < workers; k++) if (free[k] < free[w]) w = k;
      const dur = per * (0.85 + ((i * 37) % 10) / 33); // deterministic jitter
      const start = free[w];
      free[w] = start + dur;
      return { el, start, end: start + dur };
    });
    const total = Math.max(...plan.map((p) => p.end));
    return { plan, total, timeEl: $(".lane-time", lane) };
  });
  const raceBtn = $("#race-run");
  let raceRaf = 0;
  function renderRace(simT) {
    lanes.forEach((lane) => {
      lane.plan.forEach((p) => {
        const k = Math.max(0, Math.min(1, (simT - p.start) / (p.end - p.start)));
        p.el.firstChild.style.transform = `scaleX(${k})`;
        p.el.classList.toggle("done", k >= 1);
      });
      lane.timeEl.textContent = Math.min(simT, lane.total).toFixed(1) + " s";
    });
  }
  raceBtn.addEventListener("click", () => {
    cancelAnimationFrame(raceRaf);
    const longest = Math.max(...lanes.map((l) => l.total));
    if (reduceMotion) { renderRace(longest); return; }
    const SPEED = 10; // 10× real time
    const t0 = performance.now();
    raceBtn.disabled = true;
    const step = (now) => {
      const simT = ((now - t0) / 1000) * SPEED;
      renderRace(simT);
      if (simT < longest) raceRaf = requestAnimationFrame(step);
      else { raceBtn.disabled = false; raceBtn.textContent = "Run again"; }
    };
    raceRaf = requestAnimationFrame(step);
  });

  /* ---------- Hanzi Lens: mini dictionary ---------- */
  const DICT = {
    "你好": ["nǐ hǎo", "hello; hi"],
    "学习": ["xué xí", "to learn; to study"],
    "中文": ["Zhōng wén", "Chinese language"],
    "地理": ["dì lǐ", "geography"],
    "音乐": ["yīn yuè", "music"],
    "喜欢": ["xǐ huan", "to like; to be fond of"],
  };
  const hzPop = $("#hz-pop");
  function showWord(word, srcEl) {
    const entry = DICT[word];
    $$(".hz").forEach((el) => el.classList.toggle("on", el === srcEl));
    hzPop.hidden = false;
    hzPop.innerHTML = "";
    if (!entry) {
      hzPop.textContent = `“${word}” isn't in this mini dictionary. The real app uses all of CC-CEDICT.`;
      return;
    }
    const w = document.createElement("span"); w.className = "w"; w.lang = "zh-Hans"; w.textContent = word;
    const py = document.createElement("span"); py.className = "py"; py.textContent = entry[0];
    const def = document.createElement("span"); def.className = "def"; def.textContent = entry[1];
    hzPop.append(w, py, def);
    // re-trigger the pop animation
    hzPop.style.animation = "none";
    void hzPop.offsetWidth;
    hzPop.style.animation = "";
  }
  $$(".hz").forEach((el) => {
    el.addEventListener("click", () => showWord(el.textContent, el));
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showWord(el.textContent, el); }
    });
  });
  window.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey && e.shiftKey && (e.key === "D" || e.key === "d"))) return;
    const sel = String(window.getSelection() || "").trim();
    if (!sel) return;
    e.preventDefault();
    const hit = Object.keys(DICT).find((k) => sel.includes(k));
    showWord(hit || sel.slice(0, 12), null);
    const card = $("#hanzi-lens");
    const r = card.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) card.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
  });

  /* ---------- Hackpad: arrow keys flip images ---------- */
  const PAD = [
    ["assets/hackpad.webp", "Assembly render", "Fusion 360 render of the macropad", 550, 466],
    ["assets/hackpad-pcb.webp", "PCB layout", "KiCad PCB layout of the macropad", 951, 675],
  ];
  let padI = 0;
  const padImg = $("#pad-img"), padCap = $("#pad-cap");
  const padKeys = $$(".key");
  function flipPad(dir) {
    padI = (padI + dir + PAD.length) % PAD.length;
    const [src, cap, alt, w, h] = PAD[padI];
    padImg.classList.add("swap-out");
    setTimeout(() => {
      padImg.src = src; padImg.alt = alt; padImg.width = w; padImg.height = h;
      padCap.textContent = cap;
      padImg.classList.remove("swap-out");
    }, reduceMotion ? 0 : 160);
  }
  padKeys.forEach((k) => k.addEventListener("click", () => flipPad(Number(k.dataset.dir))));
  // Physical arrow keys work while the Hackpad card is on screen.
  let padVisible = false;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([en]) => { padVisible = en.isIntersecting; }, { threshold: 0.5 }).observe($("#hackpad"));
  }
  window.addEventListener("keydown", (e) => {
    if (!padVisible || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const t = e.target;
    if (t.closest && t.closest("input, select, textarea, [role=slider], .palette")) return;
    const dir = e.key === "ArrowRight" ? 1 : -1;
    const keyEl = padKeys.find((k) => Number(k.dataset.dir) === dir);
    keyEl.classList.add("press");
    setTimeout(() => keyEl.classList.remove("press"), 120);
    flipPad(dir);
    e.preventDefault();
  });

  /* ---------- Song Recommender (port of song_recommender.py) ---------- */
  const TRACKS = [
    ["Midnight Signal", "North Pier", 0.82, 0.76, 0.05, 0.12, 0.45],
    ["Midnight Ferry", "North Pier", 0.80, 0.73, 0.06, 0.14, 0.50],
    ["Signal Fires", "Glass Radio", 0.71, 0.83, 0.07, 0.16, 0.41],
    ["Neon Window", "North Pier", 0.74, 0.68, 0.05, 0.19, 0.38],
    ["River at Dawn", "Willow Field", 0.30, 0.24, 0.04, 0.92, 0.12],
    ["Static Garden", "Glass Radio", 0.77, 0.79, 0.09, 0.10, 0.52],
    ["Paper Moon", "Willow Field", 0.46, 0.35, 0.07, 0.85, 0.10],
  ];
  const vectors = (() => {
    const nF = 5;
    const lo = [], hi = [];
    for (let f = 0; f < nF; f++) {
      const col = TRACKS.map((t) => t[2 + f]);
      lo.push(Math.min(...col)); hi.push(Math.max(...col));
    }
    return TRACKS.map((t) => {
      const v = new Map();
      const toks = (t[1] + " " + t[0]).toLowerCase().match(/\b\w\w+\b/g) || [];
      toks.forEach((w) => v.set("w:" + w, (v.get("w:" + w) || 0) + 1));
      for (let f = 0; f < nF; f++) v.set("a:" + f, hi[f] > lo[f] ? (t[2 + f] - lo[f]) / (hi[f] - lo[f]) : 0);
      const len = Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0));
      if (len) v.forEach((x, k) => v.set(k, x / len));
      return v;
    });
  })();
  function recommend(i, limit = 5) {
    const q = vectors[i];
    return TRACKS.map((_, j) => {
      if (j === i) return null;
      let s = 0;
      q.forEach((x, k) => { s += x * (vectors[j].get(k) || 0); });
      return { j, s };
    }).filter(Boolean).sort((a, b) => b.s - a.s).slice(0, limit);
  }
  const pick = $("#song-pick"), recs = $("#recs");
  TRACKS.forEach((t, i) => {
    const o = document.createElement("option");
    o.value = i; o.textContent = `${t[0]} · ${t[1]}`;
    pick.appendChild(o);
  });
  function renderRecs() {
    const res = recommend(Number(pick.value));
    recs.innerHTML = "";
    res.forEach((r, n) => {
      const li = document.createElement("li");
      li.style.animationDelay = n * 60 + "ms";
      const bar = document.createElement("span"); bar.className = "bar";
      bar.style.transform = "scaleX(0)";
      const name = document.createElement("span");
      name.textContent = TRACKS[r.j][0] + " ";
      const who = document.createElement("span"); who.className = "who"; who.textContent = TRACKS[r.j][1];
      name.appendChild(who);
      const sc = document.createElement("span"); sc.className = "score"; sc.textContent = r.s.toFixed(3);
      li.append(bar, name, sc);
      recs.appendChild(li);
      requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transform = `scaleX(${Math.max(0.04, r.s)})`; }));
    });
  }
  pick.addEventListener("change", renderRecs);
  renderRecs();

  /* ---------- PortfolioAI: margin of safety ---------- */
  const VALUE = 120;
  const price = $("#price"), priceOut = $("#price-out"), mosFill = $("#mos-fill"), mosOut = $("#mos-out");
  function renderMos() {
    const p = Number(price.value);
    const m = (VALUE - p) / VALUE;
    priceOut.textContent = "$" + p.toFixed(2);
    mosFill.style.width = Math.min(100, Math.abs(m) * 100 * 2) + "%";
    mosFill.classList.toggle("neg", m < 0);
    mosOut.textContent = m >= 0
      ? `${(m * 100).toFixed(1)}% margin of safety`
      : `Priced ${(-m * 100).toFixed(1)}% above modeled value`;
  }
  price.addEventListener("input", renderMos);
  renderMos();

  /* ---------- Provincele countdown ---------- */
  const cd = $("#countdown");
  function tickCountdown() {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const s = Math.max(0, Math.floor((next - now) / 1000));
    cd.textContent = `${pad2((s / 3600) | 0)}:${pad2(((s % 3600) / 60) | 0)}:${pad2(s % 60)}`;
  }
  tickCountdown();
  setInterval(tickCountdown, 1000);

  /* ---------- Strava: idempotent load ---------- */
  const ROWS = 10, READ = 12; // sample export: 12 activities, 2 GPS outliers dropped
  const etlBtn = $("#etl-run"), etlRows = $("#etl-rows"), etlRuns = $("#etl-runs"), etlNote = $("#etl-note");
  let runs = 0;
  etlBtn.addEventListener("click", () => {
    runs++;
    etlRuns.textContent = runs;
    const flash = (el) => { el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); };
    flash(etlRuns);
    if (runs === 1) {
      let n = 0;
      const step = () => {
        n++;
        etlRows.textContent = n;
        if (n < ROWS) setTimeout(step, reduceMotion ? 0 : 60);
      };
      step();
      etlNote.textContent = `Read ${READ} activities, dropped ${READ - ROWS} GPS outliers, inserted ${ROWS}.`;
    } else {
      flash(etlRows);
      etlNote.textContent = `Run ${runs}: replaced ${ROWS} rows by activity_id. The table still has ${ROWS} rows, no duplicates.`;
    }
  });

  /* ---------- Stack hints ---------- */
  const hint = $("#layer-hint");
  $$(".layer").forEach((l) => {
    l.tabIndex = 0;
    const show = () => { hint.textContent = "Used in → " + l.dataset.proj; };
    l.addEventListener("pointerenter", show);
    l.addEventListener("focus", show);
  });

  /* ---------- Command palette ---------- */
  const palette = $("#palette"), pInput = $("#palette-input"), pList = $("#palette-list");
  const ITEMS = [
    ["Opportune", "#opportune", "project"],
    ["Hanzi Lens", "#hanzi-lens", "project"],
    ["Hackpad", "#hackpad", "project"],
    ["Song Recommender", "#songs", "project"],
    ["PortfolioAI", "#portfolio-ai", "project"],
    ["Provincele", "#provincele", "project"],
    ["Strava Activity Warehouse", "#strava", "project"],
    ["All work", "#work", "section"],
    ["Stack", "#stack", "section"],
    ["Contact", "#contact", "section"],
    ["Top", "#top", "section"],
    ["GitHub profile", "https://github.com/Web1000", "link"],
  ];
  let pSel = 0, pShown = [], lastFocus = null;
  function renderPalette() {
    const q = pInput.value.trim().toLowerCase();
    pShown = ITEMS.filter(([n]) => n.toLowerCase().includes(q));
    pSel = Math.min(pSel, Math.max(0, pShown.length - 1));
    pList.innerHTML = "";
    pShown.forEach(([name, , kind], i) => {
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", i === pSel);
      li.textContent = name;
      const s = document.createElement("span"); s.textContent = kind;
      li.appendChild(s);
      li.addEventListener("click", () => go(i));
      li.addEventListener("pointermove", () => { if (pSel !== i) { pSel = i; renderPalette(); } });
      pList.appendChild(li);
    });
  }
  function openPalette() {
    lastFocus = document.activeElement;
    palette.hidden = false;
    pInput.value = ""; pSel = 0;
    renderPalette();
    pInput.focus();
  }
  function closePalette() {
    palette.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function go(i) {
    const item = pShown[i];
    if (!item) return;
    closePalette();
    const [, href] = item;
    if (href.startsWith("http")) { window.open(href, "_blank", "noopener"); return; }
    const target = $(href);
    // make sure a filtered-out card is visible again
    if (target && target.classList.contains("hide")) $('.chip[data-filter="all"]').click();
    if (target) {
      target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      target.classList.add("in");
    }
  }
  $(".palette-btn").addEventListener("click", openPalette);
  pInput.addEventListener("input", () => { pSel = 0; renderPalette(); });
  palette.addEventListener("click", (e) => { if (e.target === palette) closePalette(); });
  palette.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); closePalette(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); pSel = (pSel + 1) % Math.max(1, pShown.length); renderPalette(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); pSel = (pSel - 1 + pShown.length) % Math.max(1, pShown.length); renderPalette(); }
    else if (e.key === "Enter") { e.preventDefault(); go(pSel); }
    else if (e.key === "Tab") { e.preventDefault(); pInput.focus(); } // keep focus inside the dialog
  });
  window.addEventListener("keydown", (e) => {
    const typing = e.target.closest && e.target.closest("input, select, textarea");
    if (!palette.hidden) return;
    if ((e.key === "/" && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
      e.preventDefault();
      openPalette();
    }
  });
})();
