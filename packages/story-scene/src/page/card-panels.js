// SPDX-License-Identifier: Apache-2.0
// The step's panels the page draws itself, in the step's card: the ones that need the page's own controls (a picture's
// text, a film's player, a question). Every other panel of the Video is drawn into the card, or over the map, by the scene
// with the Video's code (scene/story-overlay.ts); the ones over the map are said here in words for a screen reader. From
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
  const said = (s) => (s == null ? null : s ? h("p", { class: "visually-hidden" }, s) : box("none"));
  const dek = (s) => (s ? h("p", { class: "ex-panel-dek" }, s) : null);
  const json = new Map();
  const load = (src) => { if (!json.has(src)) json.set(src, fetch(src).then((r) => (r.ok ? r.json() : null)).catch(() => null)); return json.get(src); };

  const R = {
    unitDots(v) { const y = v.note?.year ? fill(`{${v.note.year}}`) : "", s = fill(v.note?.text); return s == null || y == null ? null : said(y ? `${y}: ${s}` : s); },
    districtPack(v) { const s = fill(v.note); return s == null ? null : said(s); },
    petitionPack() {
      const ro = lang === "ro", sig = ro ? "semnături" : "signatures", pet = ro ? "petiții de mediu" : "environment petitions";
      const SUB = [["trees", ro ? "Copaci și păduri" : "Trees and forests"], ["water", ro ? "Lacuri și maluri" : "Lakes and riverbanks"], ["waste", ro ? "Deșeuri" : "Waste"], ["other", ro ? "Altele" : "Other"]];
      return said(fill(`{petitions.env_n} ${pet}, {petitions.env_signatures} ${sig}. ${SUB.map(([id, l]) => `${l}: {petitions.env_${id}_n}, {petitions.env_${id}_signatures} ${sig}`).join(". ")}.`));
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
}
