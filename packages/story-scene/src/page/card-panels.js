// SPDX-License-Identifier: Apache-2.0
// The video's panels with data, in the step's card on the page: in the video they are drawn on
// the frame over the map; the page shows the map clean, so their content goes under the card's text. Drawn here from
// the same story fields and the same numbers (the place's manifest, through scene.fill), in the page's theme colours.
import { panelShown } from "@orizont3d/maplibre-story/layout/story-settings.js";

const NS = "http://www.w3.org/2000/svg";
const h = (tag, attrs = {}, ...kids) => {
  const e = tag.startsWith("svg:") ? document.createElementNS(NS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) e.setAttribute(k, v === true ? "" : v);
  e.append(...kids.flat().filter((k) => k != null && k !== false));
  return e;
};
const HOLE = /\{[\w.-]+\}/;
/** A step picture that is a film. */
const FILM = /\.(mp4|webm|mov)(\?|#|$)/i;

export function cardPanels(raw, lang, scene) {
  const t = (x) => (typeof x === "string" ? x : x?.[lang] ?? x?.en ?? "");
  // a text with the manifest's numbers in it; null until they are all there
  const fill = (x) => { const s = t(x); if (!s.includes("{")) return s; const o = scene.fill(s); return o && !HOLE.test(o) ? o : null; };
  const cardOf = (i) => document.querySelector(`#step-${i + 1} .play-card-inner`);
  const box = (kind, ...kids) => h("div", { class: `ex-panel ex-panel-${kind}` }, ...kids);
  const head = (s) => (s ? h("p", { class: "ex-panel-head" }, s) : null);
  const dek = (s) => (s ? h("p", { class: "ex-panel-dek" }, s) : null);
  // "[[green]]" marks the headline's key word (the video's highlight)
  const marked = (s) => s.split(/(\[\[[^\]]+\]\])/).map((p) => (p.startsWith("[[") ? h("mark", { class: "ex-hl" }, p.slice(2, -2)) : p));
  const json = new Map();
  const load = (src) => { if (!json.has(src)) json.set(src, fetch(src).then((r) => (r.ok ? r.json() : null)).catch(() => null)); return json.get(src); };

  const R = {
    // The opening line and the closing figures
    kitCard(v) {
      if (v.kind === "takeaway") {
        const rows = (v.items ?? []).map((it) => [fill(it.value), fill(it.label)]);
        if (rows.some(([a, b]) => a == null || b == null)) return null;
        return box("kit", h("ul", { class: "ex-panel-figs" }, rows.map(([a, b]) => h("li", {}, h("strong", {}, a), h("span", {}, b)))));
      }
      const hd = fill(v.headline), dk = fill(v.dek);
      if (hd == null || dk == null) return null;
      return box("kit", h("p", { class: "ex-panel-head" }, marked(hd)), dek(dk));
    },
    unitDots(v) { const y = v.note?.year ? fill(`{${v.note.year}}`) : "", s = fill(v.note?.text); return s == null || y == null ? null : box("note", dek(y ? `${y}: ${s}` : s)); },
    districtPack(v) { const s = fill(v.note); return s == null ? null : box("note", dek(s)); },
    heartCard(v) {
      const title = fill(v.title), heart = fill(v.heart);
      if (title == null || heart == null) return null;
      const groups = (v.groups ?? []).map((g) => [t(g.label), typeof g.line === "object" ? fill(g.line) : g.line ?? ""]);
      if (groups.some(([, l]) => l == null)) return null;
      return box("heart", head(title), ...heart.split("\n").map((l) => dek(l)),
        groups.length ? h("ul", { class: "ex-panel-list" }, groups.map(([a, l]) => h("li", {}, h("strong", {}, a), l ? ` ${l}` : ""))) : null);
    },
    // The trails of the place, as the video lists them
    trailList(v) {
      const kmL = "km", up = lang === "ro" ? "urcare" : "climb";
      return box("trails", head(t(v.title)),
        h("table", { class: "ex-panel-table" }, h("tbody", {}, (v.rows ?? []).map((r) => h("tr", {},
          h("td", {}, h("span", { class: `ex-mark ex-mark-${r.shape ?? "dot"}`, style: `--c:${r.color ?? "currentColor"}`, "aria-hidden": "true" })),
          h("th", { scope: "row" }, r.name),
          h("td", {}, `${r.km} ${kmL}`), h("td", {}, `${r.climb} m ${up}`), h("td", {}, r.time ?? ""))))),
        v.more ? dek(lang === "ro" ? `și încă ${v.more}` : `and ${v.more} more`) : null);
    },
    // A trail's height along it (or the gorge's cross-section), drawn from its profile
    async elevation(v) {
      const d = await load(v.src); const tr = d?.trails?.find((x) => x.id === v.trail);
      if (!tr?.profile?.length) return null;
      const p = tr.profile, W = 320, H = 90, x0 = p[0][0], x1 = p[p.length - 1][0];
      const ys = p.map((q) => q[1]), lo = Math.min(...ys), hi = Math.max(...ys);
      const X = (x) => ((x - x0) / (x1 - x0 || 1)) * W, Y = (y) => H - 4 - ((y - lo) / (hi - lo || 1)) * (H - 14);
      const line = p.map((q, n) => `${n ? "L" : "M"}${X(q[0]).toFixed(1)},${Y(q[1]).toFixed(1)}`).join("");
      const col = v.color ?? tr.mark ?? "currentColor";
      const name = t(v.title) || tr.name;
      const label = `${name}: ${Math.round(lo)} to ${Math.round(hi)} m${tr.km ? `, ${tr.km} km` : ""}`;
      return box("profile", head(name),
        h("svg:svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": label, class: "ex-panel-svg" },
          h("svg:path", { d: `${line}L${W},${H}L0,${H}Z`, fill: col, "fill-opacity": "0.22" }),
          h("svg:path", { d: line, fill: "none", stroke: "var(--sp-fg)", "stroke-width": "3.5", "stroke-opacity": "0.85" }), h("svg:path", { d: line, fill: "none", stroke: col, "stroke-width": "2" }),
          h("svg:text", { x: 2, y: 10, class: "ex-svg-t" }, `${Math.round(hi)} m`), h("svg:text", { x: 2, y: H - 6, class: "ex-svg-t" }, `${Math.round(lo)} m`),
          ...(v.ends ?? []).map((e, n) => h("svg:text", { x: n ? W - 2 : 2, y: H / 2, "text-anchor": n ? "end" : "start", class: "ex-svg-t" }, e))),
        dek(`${Math.round(lo)} - ${Math.round(hi)} m${tr.km ? ` · ${tr.km} km` : ""}`));
    },
    // The city's limit at true scale and as Web Mercator draws it
    async areaSquares(v) {
      const small = fill(`{${v.small}}`), big = fill(`{${v.big}}`), factor = fill(`{${v.factor}}`);
      if ([small, big, factor].some((x) => x == null)) return null;
      const g = await load(v.outline); const geom = g?.features?.[0]?.geometry;
      const svg = geom ? outlinePair(geom, Number(String(factor).replace(",", ".")) || 1) : null;
      return box("area", head(t(v.headline)), dek(t(v.dek)), svg,
        h("p", { class: "ex-panel-pair" }, h("span", {}, h("strong", {}, `${small} km²`), ` ${t(v.smallLabel)}`), h("span", {}, h("strong", {}, `${big} km²`), ` ${t(v.bigLabel)}`)));
    },
    clujSlide(v) {
      const sub = (s) => t(s).replace("{magnify}", String(v.magnify ?? ""));
      const lines = [v.startLabel, v.endLabel, v.factorLabel].map((x) => (x ? fill(sub(x)) : ""));
      if (lines.some((l) => l == null)) return null;
      return box("slide", head(t(v.title)), h("ul", { class: "ex-panel-list" }, lines.filter(Boolean).map((l) => h("li", {}, l))), v.enlarged ? dek(sub(v.enlarged)) : null);
    },
    // The step's photo and the dish's history
    async photoCard(v) {
      // the photo's own caption (places/<place>/photos-23.json, from the pipeline's list), its alt and its line under it
      const d = v.key && raw["x-place"] ? await load(`places/${raw["x-place"]}/${v.key}.json`) : null;
      const cap = t(d?.photos?.find((p) => p.id === v.id)?.caption);
      return box("photo", v.title ? head(t(v.title)) : null, h("img", { src: v.src, alt: cap || t(v.title), loading: "lazy", decoding: "async" }), cap ? dek(cap) : null);
    },
    historyCard(v) {
      return box("history", h("ol", { class: "ex-panel-list" }, (v.rows ?? []).map((r) => h("li", {},
        h("strong", {}, `${r.year} · ${r.name}`), h("span", {}, ` ${t(r.label)}`),
        h("small", {}, (r.items?.[lang] ?? r.items?.en ?? []).join(", "))))));
    },
    // The environment petitions by subtheme, their signatures as the bar's length (the video's circle pack, as a bar
    // per subtheme: the same counts and signatures, petitions.stats env_*; colours of core/kit-colors.ts)
    petitionPack() {
      const ro = lang === "ro";
      const SUB = [["trees", ro ? "Copaci și păduri" : "Trees and forests", "#2c7a29", "#1a4d18"], ["water", ro ? "Lacuri și maluri" : "Lakes and riverbanks", "#3a9fa0", "#226566"],
        ["waste", ro ? "Deșeuri" : "Waste", "#b5b83a", "#6b6d1f"], ["other", ro ? "Altele" : "Other", "#c9d3c0", "#6d7867"]];
      const rows = SUB.map(([id, lab, c, o]) => [lab, fill(`{petitions.env_${id}_n}`), fill(`{petitions.env_${id}_signatures}`), c, o]);
      const tot = [fill("{petitions.env_n}"), fill("{petitions.env_signatures}")];
      if (rows.some((r) => r[1] == null || r[2] == null) || tot.some((x) => x == null)) return null;
      const num = (x) => Number(String(x).replace(/[^\d]/g, "")) || 0, max = Math.max(...rows.map((r) => num(r[2])));
      const sigW = ro ? "semnături" : "signatures", petW = ro ? "petiții" : "petitions";
      return box("petitions", head(ro ? `${tot[0]} petiții de mediu, ${tot[1]} semnături` : `${tot[0]} environment petitions, ${tot[1]} signatures`),
        h("ul", { class: "ex-wf", role: "list" }, rows.map(([lab, n, sig, c, o]) => h("li", {}, h("span", { class: "ex-wf-lab" }, lab),
          h("span", { class: "ex-wf-track" }, h("span", { class: "ex-wf-bar", style: `width:${(num(sig) / max) * 100}%;background:${c};box-shadow:inset 0 0 0 1px ${o}` })),
          h("strong", { title: `${n} ${petW}` }, sig)))),
        dek(ro ? `Lungimea barei: ${sigW}. Declic, petiții locale.` : `Bar length: ${sigW}. Declic, local petitions.`));
    },
    // The tree the camera stands on, its OpenStreetMap record as the map has it
    featureCard(v) {
      const m = scene.map, layer = v.layer ?? "od:copaci", L = m.getLayer(layer);
      if (!L) return null;
      const hit = m.querySourceFeatures(L.source, { sourceLayer: L.sourceLayer, filter: ["==", ["get", "id"], v.id] })[0];
      if (!hit) return null;
      const pr = hit.properties, mm = /^([nwr])\/(\d+)$/.exec(String(pr.id ?? ""));
      const kind = { n: ["node", "nodul"], w: ["way", "calea"], r: ["relation", "relația"] }[mm?.[1] ?? "n"][lang === "ro" ? 1 : 0];
      const ro = lang === "ro", sp = typeof pr.species === "string" && pr.species.trim(), cm = typeof pr.common === "string" && pr.common.trim(), dbh = typeof pr.dbh === "number" && pr.dbh > 0 ? pr.dbh : null;
      return box("feature", head(`OpenStreetMap · ${kind} ${mm?.[2] ?? pr.id}`), dek("natural = tree"),
        h("ul", { class: "ex-panel-list" },
          h("li", {}, `${ro ? "Specia" : "Species"}: ${sp ? (cm ? `${sp} (${cm})` : sp) : ro ? "necunoscută" : "unknown"}`),
          h("li", {}, `${ro ? "Trunchiul" : "Trunk"}: ${dbh ? `${dbh} cm` : ro ? "necunoscut" : "unknown"}`)));
    },
    // The walk's minutes (the video's clock over the route)
    walkClock(v) {
      const n = fill(`{${v.minutes}}`); if (n == null) return null;
      return box("walk", h("p", { class: "ex-figure" }, h("strong", {}, `~${n}`), h("span", {}, "min"), h("small", {}, lang === "ro" ? "pe jos, pe traseul de pe hartă" : "on foot, along the route on the map")));
    },
    // The ground's height between the step's two points, read from the map's own terrain
    profile(v) {
      // only with the camera over both ends (their relief tiles loaded: an unloaded tile reads 0 m, not null)
      const m = scene.map; if (!m.getTerrain?.()) return null;
      { const bb = m.getBounds(); if (!bb.contains(v[0]) || !bb.contains(v[1])) return null; }
      const [a, b] = v, N = 80, pts = [];
      for (let n = 0; n <= N; n++) { const f = n / N, ll = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; const z = m.queryTerrainElevation(ll); if (z == null || z === 0) return null; pts.push([f, z / (m.getTerrain().exaggeration ?? 1)]); }
      const dx = (b[0] - a[0]) * 111320 * Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180), dy = (b[1] - a[1]) * 110540, km = Math.hypot(dx, dy) / 1000;
      return R.elevationOf(pts.map(([f, z]) => [f * km, z]), lang === "ro" ? "Profilul terenului" : "The ground's profile", km, ["A", "B"]);
    },
    // the step's picture: in the video it fills the frame, in the reading it sits in the card; its credit stays in the
    // credits at the foot of the page
    image(v) {
      if (!v?.src) return null;
      const alt = t(v.alt);
      // a film: the reader plays it, muted, with the browser's own controls (the keyboard's too), never by itself;
      // named by its description, its caption under it as in the Video
      if (FILM.test(v.src)) {
        const cap = t(v.caption);
        const film = h("video", { src: v.src, muted: true, controls: true, playsinline: true, preload: "metadata", "aria-label": alt || cap || null });
        film.muted = true;
        return box("photo", film, cap || alt ? dek(cap || alt) : null);
      }
      return box("photo", h("img", { src: v.src, alt, loading: "lazy", decoding: "async" }), alt ? dek(alt) : null);
    },
    // The old view of the city the step looks through (not twice: the step's picture may already be it)
    async veduta(v, i) {
      if (raw.steps[i]["x-image"]) return box("none");
      const d = raw["x-place"] ? await load(`places/${raw["x-place"]}/vedute.json`) : null; const it = d?.vedute?.find((x) => x.id === v);
      if (!it) return null;
      const cap = `${t(it.title)}, ${it.year}`;
      return box("photo", h("img", { src: it.url, alt: cap, loading: "lazy", decoding: "async" }), dek(cap));
    },
    // The green in hectares, the parks and the car parks added (the video's waterfall)
    greenWaterfall() {
      const num = (k) => { const x = fill(`{${k}}`); return x == null ? null : [x, Number(String(x).replace(/[^\d.,-]/g, "").replace(/\.(?=\d{3}\b)/g, "").replace(",", "."))]; };
      const pk = num("utopia.parks_ha"), pg = num("utopia.parking_ha"), gn = num("utopia.parking_gain_pct");
      if (!pk || !pg || !gn || !(pk[1] > 0)) return null;
      const sum = pk[1] + pg[1], nf = new Intl.NumberFormat(lang === "ro" ? "ro-RO" : "en-US", { maximumFractionDigits: 1 });
      const ro = lang === "ro";
      const bar = (lab, from, to, val, cls) => h("li", {}, h("span", { class: "ex-wf-lab" }, lab),
        h("span", { class: "ex-wf-track" }, h("span", { class: `ex-wf-bar ${cls}`, style: `margin-left:${(from / sum) * 100}%;width:${((to - from) / sum) * 100}%` })), h("strong", {}, val));
      return box("waterfall", head(ro ? "Verde în Cluj-Napoca, hectare" : "Green in Cluj-Napoca, hectares"),
        h("ul", { class: "ex-wf", role: "list" },
          bar(ro ? "parcuri cartate azi" : "parks mapped today", 0, pk[1], pk[0], "is-green"),
          bar(ro ? "+ parcări la sol" : "+ surface car parks", pk[1], sum, `+${pg[0]}`, "is-asphalt"),
          bar(ro ? "scenariul" : "the scenario", 0, sum, nf.format(sum), "is-green")),
        dek(`+${gn[0]}% · ${ro ? "OpenStreetMap; totalul e suma lor" : "OpenStreetMap; the total is their sum"}`));
    },
    // The question the map answers (on its first step)
    askMap(v, i) {
      const first = raw.steps.findIndex((st) => st["x-effects"]?.askMap?.enabled);
      return i === first ? box("ask", h("p", { class: "ex-panel-head ex-ask" }, t(v.question))) : box("none");
    },
    // The walk's stops, found so far and the one sought now
    quizMap(v) {
      const n = v.stops?.length ?? 0, ro = lang === "ro";
      const st = v.active > 0 ? (ro ? `Oprirea ${v.active} din ${n}` : `Stop ${v.active} of ${n}`) : ro ? `Toate cele ${n} opriri găsite` : `All ${n} stops found`;
      return box("quiz", h("p", { class: "ex-panel-dek" }, st),
        h("ol", { class: "ex-quiz", "aria-hidden": "true" }, Array.from({ length: n }, (_, k) => h("li", { class: k + 1 === v.active ? "is-now" : k < v.found ? "is-found" : "" }, String(k + 1)))));
    },
  };
  // a profile drawn from its points [km, m]
  R.elevationOf = (p, name, km, ends) => {
    const W = 320, H = 90, x0 = p[0][0], x1 = p[p.length - 1][0];
    const ys = p.map((q) => q[1]), lo = Math.min(...ys), hi = Math.max(...ys);
    const X = (x) => ((x - x0) / (x1 - x0 || 1)) * W, Y = (y) => H - 4 - ((y - lo) / (hi - lo || 1)) * (H - 14);
    const line = p.map((q, n) => `${n ? "L" : "M"}${X(q[0]).toFixed(1)},${Y(q[1]).toFixed(1)}`).join("");
    const label = `${name}: ${Math.round(lo)} to ${Math.round(hi)} m${km ? `, ${km.toFixed ? km.toFixed(1) : km} km` : ""}`;
    return box("profile", head(name),
      h("svg:svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": label, class: "ex-panel-svg" },
        h("svg:path", { d: `${line}L${W},${H}L0,${H}Z`, class: "ex-svg-fill" }),
        h("svg:text", { x: 2, y: 10, class: "ex-svg-t" }, `${Math.round(hi)} m`), h("svg:text", { x: 2, y: H - 6, class: "ex-svg-t" }, `${Math.round(lo)} m`),
        ...(ends ?? []).map((e, n) => h("svg:text", { x: n ? W - 2 : 2, y: H / 2, "text-anchor": n ? "end" : "start", class: "ex-svg-t" }, e))),
      dek(`${Math.round(lo)} - ${Math.round(hi)} m${km ? ` · ${km.toFixed ? km.toFixed(1) : km} km` : ""}`));
  };

  // the two outlines side by side: as on the ground (left) and enlarged by the area factor (right), same shape
  function outlinePair(geom, factor) {
    const rings = (geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates).map((p) => p[0]);
    const pts = rings.flat(); const lat = pts.reduce((a, q) => a + q[1], 0) / pts.length, k = Math.cos((lat * Math.PI) / 180);
    const xs = pts.map((q) => q[0] * k), ys = pts.map((q) => q[1]);
    const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
    const W = 320, H = 120, lin = Math.sqrt(factor), side = Math.max(maxx - minx, maxy - miny);
    const s = (H - 10) / (side * lin);
    const path = (ox, sc) => rings.map((r) => r.map((q, n) => `${n ? "L" : "M"}${(ox + (q[0] * k - minx) * sc).toFixed(1)},${(H - 4 - (q[1] - miny) * sc).toFixed(1)}`).join("") + "Z").join("");
    return h("svg:svg", { viewBox: `0 0 ${W} ${H}`, class: "ex-panel-svg", "aria-hidden": "true" },
      h("svg:path", { d: path(20, s), class: "ex-svg-fill" }), h("svg:path", { d: path(W / 2 + 10, s * lin), class: "ex-svg-fill ex-svg-big" }));
  }

  const jobs = [], all = !!scene?.shown?.all;
  raw.steps.forEach((st, i) => {
    const fx = st["x-effects"] ?? {};
    for (const k of Object.keys(R).filter((x) => x !== "elevationOf")) {
      const v = st[`x-${k}`] ?? fx[k];
      if (!v || v.enabled === false) continue;
      if (!panelShown(raw.id, st, k, { all })) continue;
      jobs.push({ i, k, v });
    }
  });
  let tries = 0;
  const run = async () => {
    let left = 0;
    for (const j of jobs) {
      if (j.done) continue;
      const card = cardOf(j.i); if (!card) { left++; continue; }
      let el = null;
      try { el = await R[j.k](j.v, j.i); } catch (e) { console.warn(`card panel ${j.k} on step ${j.i + 1}:`, e); j.done = true; continue; }
      if (!el) { left++; continue; }
      j.done = true; if (!el.classList.contains("ex-panel-none")) card.append(el);
    }
    // (the numbers come in a few seconds; a tree or the terrain only once the camera has been near: tried for 15 min)
    if (left && ++tries < 900) setTimeout(run, tries < 60 ? 500 : 1000);
  };
  if (jobs.length) run();

  const yearNow = typeof scene.year === "function" ? () => scene.year() : typeof scene.epoch === "function" ? () => scene.epoch() : null;
  const runs = yearNow ? yearSteps(raw, typeof scene.year === "function") : [];
  if (runs.length) {
    const outs = runs.map((i) => { const c = cardOf(i); if (!c) return null; const p = h("p", { class: "ex-panel-year", hidden: true }, h("span", {}, lang === "ro" ? "Anul pe hartă" : "Year on the map"), h("strong", {})); c.append(p); return { p, i }; }).filter(Boolean);
    let last = null;
    setInterval(() => {
      const y = yearNow();
      if (y === last) return; last = y;
      for (const { p, i } of outs) { const t = yearText(raw.steps[i], y, lang); p.hidden = t == null; p.querySelector("strong").textContent = t ?? ""; }
    }, 150);
  }

  // The map's scale, live, in the card of the step that counts it (the video's scale counter)
  const counted = raw.steps.map((st, i) => (st["x-effects"]?.scaleCounter?.enabled ? i : -1)).filter((i) => i >= 0);
  if (counted.length) {
    const outs = counted.map((i) => { const c = cardOf(i); if (!c) return null; const p = h("p", { class: "ex-panel-scale", "aria-live": "off" }); c.append(p); return p; }).filter(Boolean);
    const nf = new Intl.NumberFormat(lang === "ro" ? "ro-RO" : "en-US");
    const upd = () => {
      const m = scene.map, z = m.getZoom(), lat = m.getCenter().lat;
      const mpp = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** z);
      // rounded as a map's scale is written (1 : 500, 1 : 2 500, 1 : 25 000), never to 0 at street level
      const raw = mpp / 0.000264583, step = raw < 1000 ? 10 : raw < 10000 ? 100 : 1000, den = Math.max(1, Math.round(raw / step) * step);
      const s = `${lang === "ro" ? "Scara hărții acum" : "Map scale now"} ≈ 1 : ${nf.format(den)} · zoom ${z.toFixed(1)}`;
      for (const p of outs) p.textContent = s;
    };
    scene.map.on("moveend", upd); scene.map.on("zoom", () => requestAnimationFrame(upd)); upd();
  }
}

/** The steps that show the year in their card: a year run (x-epochRun) or an epoch bar (x-epochBar), the video's year
 *  counter or epoch bar; with `clipYears` false (an engine without the clip's year) not the ones that rise by the clip's
 *  own clock (x-effects.reveal). */
export function yearSteps(raw, clipYears = true) {
  return raw.steps.map((st, i) => ((st["x-epochRun"] || st["x-epochBar"]) && (clipYears || !st["x-effects"]?.reveal) ? i : -1)).filter((i) => i >= 0);
}

/** The year as the step's card writes it: a step that rises by the clip's clock (x-effects.reveal) counts up to the data's
 *  last year (its panelTo or to, at most 2026) and past it says the date is unknown, as the video's time line does
 *  (ui/clip-overlay/timewalk-panels.ts); any other step its year as it is. null: no year now. */
export function yearText(step, y, lang) {
  if (y == null || !Number.isFinite(y)) return null;
  const r = step?.["x-effects"]?.reveal;
  if (!r) return String(Math.floor(y));
  const max = Math.min(2026, r.panelTo ?? r.to ?? 2026);
  if (y > max + 2) return lang === "ro" ? "an necunoscut" : "date unknown";
  return String(Math.floor(Math.min(y, max)));
}
