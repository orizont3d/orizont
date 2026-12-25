// SPDX-License-Identifier: Apache-2.0
// The drawings the video draws on its sheet, in the step's card. Drawn here from the same stroke files the video reads
// (data/<place>/z30/strokes-NN.geojson, frame units: x 0..1 across the frame's width, y 0..height / width), in the
// video's own look: the cream paper, the dark ink and its second ink, the washes laid over the ink, the hand lettering
// of its words (Caveat). Static: the pen does not move here (nothing to wait for, nothing for reduced motion to stop).
// A group step shows each day's drawing with its label and its note.
//
// Two layouts, by `?desene=`: `rand` (default) the days of a group side by side under the text;
// `lista` each drawing at the card's width, one under the other.
const NS = "http://www.w3.org/2000/svg";
/** The video's colors (core/end-title.ts ET_COLORS, ET_DARK) and its inks per kind of line (end-title-draw.ts KIND_INK:
 *  ink, opacity, weight). */
export const INK = { paper: "#fbf6ea", ink: "#2b2420", ink2: "#4a3f35", faint: "#8a8178", ground: "#fbf8f1", night: "#efe9dc" };
const KIND = {
  construction: [INK.ink2, 0.25, 0.7], ruler: [INK.ink2, 0.9, 1], outline: [INK.ink, 1, 1], detail: [INK.ink2, 0.85, 1], hatch: [INK.ink2, 0.6, 0.8], dot: [INK.ink, 1, 1],
};
const ORDER = { construction: 0, ruler: 1, outline: 2, detail: 3, hatch: 4, dot: 5 };
/** The width of the viewBox: the frame's x 0..1 times this (the strokes keep their pixel width on screen). */
const VB = 1000;

const el = (tag, attrs = {}, ...kids) => {
  const e = tag.startsWith("svg:") ? document.createElementNS(NS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) e.setAttribute(k, v === true ? "" : String(v));
  e.append(...kids.flat().filter((k) => k != null && k !== false));
  return e;
};
const num = (x) => Math.round(x * VB * 10) / 10;

/** The SVG of one stroke file: the lines grouped by kind and width (one path each), and the washes. `alt` names it for
 *  a screen reader. Pure on the parsed file (no layout read). */
export function drawingSvg(fc, alt) {
  const fh = Array.isArray(fc?.frame) && fc.frame[0] > 0 ? fc.frame[1] / fc.frame[0] : 0.5625;
  const feats = Array.isArray(fc?.features) ? fc.features : [];
  const washes = feats.filter((f) => f.properties?.k === "wash" && f.geometry?.type === "Polygon");
  const lines = feats.filter((f) => f.properties?.k !== "wash" && f.geometry?.type === "LineString")
    .sort((a, b) => (ORDER[a.properties.k ?? "outline"] ?? 9) - (ORDER[b.properties.k ?? "outline"] ?? 9) || (a.properties.o ?? 0) - (b.properties.o ?? 0));
  // a night plate: a near-black wash under it, the pen in light ink on it, the washes first
  const lum = (c) => { const n = parseInt(c.slice(1), 16); return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; };
  const dark = washes.some((f) => /^#[0-9a-f]{6}$/i.test(f.properties.c ?? "") && (f.properties.a ?? 0) >= 0.9 && lum(f.properties.c) < 0.12);
  const svg = el("svg:svg", { viewBox: `0 0 ${VB} ${num(fh)}`, role: "img", "aria-label": alt || null, class: "ex-drawing-svg", preserveAspectRatio: "xMidYMid meet" });
  if (alt) svg.append(el("svg:title", {}, alt));
  const washG = el("svg:g", { class: "ex-drawing-washes" });
  for (const f of washes) {
    const rings = f.geometry.coordinates.filter((r) => r.length >= 3);
    if (!rings.length) continue;
    const d = rings.map((r) => `M${r.map((p) => `${num(p[0])} ${num(p[1])}`).join("L")}Z`).join("");
    const color = /^#[0-9a-f]{6}$/i.test(f.properties.c ?? "") ? f.properties.c : INK.faint;
    const a = Math.max(0.15, Math.min(0.8, f.properties.a ?? 0.5));
    washG.append(el("svg:path", { d, fill: color, "fill-opacity": (dark && a >= 0.9 ? 1 : a * 0.55).toFixed(3), "fill-rule": "evenodd", stroke: color, "stroke-opacity": (a * 0.35).toFixed(3), "stroke-width": 0.8, "vector-effect": "non-scaling-stroke" }));
  }
  const by = new Map();
  for (const f of lines) {
    const k = KIND[f.properties.k] ? f.properties.k : "outline", w = Math.round((f.properties.w ?? 1) * 10) / 10;
    const key = `${k} ${w}`;
    if (!by.has(key)) by.set(key, { k, w, d: [] });
    const p = f.geometry.coordinates;
    if (p.length >= 2) by.get(key).d.push(`M${p.map((q) => `${num(q[0])} ${num(q[1])}`).join("L")}`);
  }
  const lineG = el("svg:g", { fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" });
  for (const { k, w, d } of by.values()) {
    const [c, a, wk] = KIND[k];
    // the video's 1.5 px x width x weight at 1080p, kept on screen at the card's scale (never under half a pixel)
    lineG.append(el("svg:path", { d: d.join(""), stroke: dark ? INK.night : c, "stroke-opacity": a, "stroke-width": Math.max(0.5, 0.9 * w * wk).toFixed(2), "vector-effect": "non-scaling-stroke" }));
  }
  if (dark) svg.append(washG, lineG); else { washG.setAttribute("style", "mix-blend-mode: multiply"); svg.append(lineG, washG); }
  return svg;
}

/** How many of a drawing's words the video shows by the scene's tier (end-title-draw.ts LABELS_BY_TIER: at most 3 text
 *  zones a scene, the first being the drawing's main words); a day of a group page shows 3. */
const LABELS_BY_TIER = { short: 1, medium: 2, big: 5, still: 3, page: 3 };
/** The video's Romanian thousands ("1.234" read "1 234"). */
const roThousands = (t) => { let x = t; for (let i = 0; i < 4; i++) x = x.replace(/(\d)\.(\d{3})(?!\d)/g, "$1\u00a0$2"); return x; };

/** The drawing's own words (a place, an axis, a key), in the hand lettering, placed over the drawing where the video
 *  writes them, as HTML (so their size is a screen size: never under 12 px; hidden on a drawing too small for them,
 *  where the caption under it says what it is). Decorative for a screen reader: the drawing's name and the card's text
 *  carry the meaning. */
export function drawingWords(fc, lang = "en", most = 3) {
  const fh = Array.isArray(fc?.frame) && fc.frame[0] > 0 ? fc.frame[1] / fc.frame[0] : 0.5625;
  const labels = (Array.isArray(fc?.labels) ? fc.labels : []).slice(0, most);
  if (!labels.length) return null;
  const box = el("div", { class: "ex-drawing-words", "aria-hidden": "true" });
  for (const l of labels) {
    const text = lang === "ro" ? roThousands(l.ro ?? l.en ?? "") : l.en ?? "";
    if (!text) continue;
    const shift = l.align === "right" ? "-100%" : l.align === "center" ? "-50%" : "0";
    box.append(el("span", { style: `left:${(l.x * 100).toFixed(2)}%;top:${((l.y / fh) * 100).toFixed(2)}%;transform:translate(${shift},-75%);font-size:max(12px, ${((l.size ?? 0.0115) * 125).toFixed(3)}cqw)` }, text));
  }
  return box;
}

/** The drawings of each step of a story (its `x-endTitle`): one for a day's step, the days of a group with their
 *  label and note. [] for a story without them. */
export function stepDrawings(raw, lang = "en") {
  const t = (x) => (typeof x === "string" ? x : x?.[lang] ?? x?.en ?? "");
  return (raw?.steps ?? []).map((st, i) => {
    const et = st?.["x-endTitle"];
    if (!et) return null;
    const days = Array.isArray(et.group?.days) ? et.group.days.filter((d) => typeof d.strokes === "string") : [];
    if (days.length) return { i, items: days.map((d) => ({ src: d.strokes, label: t(d.label), note: t(d.title), alt: `${t(d.label)}: ${t(d.title)}`, most: LABELS_BY_TIER.page })) };
    if (typeof et.drawing?.strokes === "string") return { i, items: [{ src: et.drawing.strokes, label: "", note: "", alt: t(et.alt), most: LABELS_BY_TIER[et.tier] ?? 3 }] };
    return null;
  }).filter(Boolean);
}

/** Puts the drawings in the cards (`#step-N .play-card-inner`), each fetched when its card comes near. */
export function dayDrawings(raw, lang) {
  const steps = stepDrawings(raw, lang);
  if (!steps.length) return;
  const layout = new URLSearchParams(location.search).get("desene") === "lista" ? "lista" : "rand";
  const files = new Map();
  const load = (src) => { if (!files.has(src)) files.set(src, fetch(src).then((r) => (r.ok ? r.json() : null)).catch(() => null)); return files.get(src); };
  const fill = async (fig, it) => {
    const fc = await load(it.src);
    const slot = fig.querySelector(".ex-drawing-art");
    if (!fc) { slot.replaceChildren(el("p", { class: "ex-drawing-missing" }, lang === "ro" ? "Desenul nu s-a putut încărca." : "The drawing could not be loaded.")); return; }
    slot.replaceChildren(drawingSvg(fc, it.alt), drawingWords(fc, lang, it.most) ?? "");
    slot.removeAttribute("aria-busy");
  };
  const io = typeof IntersectionObserver === "function" ? new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); for (const [fig, it] of e.target.__drawings ?? []) fill(fig, it); }
  }, { rootMargin: "150% 0px" }) : null;
  for (const s of steps) {
    const card = document.querySelector(`#step-${s.i + 1} .play-card-inner`);
    if (!card) continue;
    const box = el("div", { class: `ex-drawings ex-drawings-${layout}${s.items.length > 1 ? " is-group" : ""}`, role: s.items.length > 1 ? "list" : null });
    const pairs = s.items.map((it) => {
      const fig = el("figure", { class: "ex-drawing", role: s.items.length > 1 ? "listitem" : null },
        el("div", { class: "ex-drawing-art", "aria-busy": "true" }),
        it.label || it.note ? el("figcaption", {}, it.label ? el("span", { class: "ex-drawing-label" }, it.label) : null, it.note ? el("span", { class: "ex-drawing-note" }, it.note) : null) : null);
      box.append(fig);
      return [fig, it];
    });
    card.append(box);
    if (io) { card.__drawings = pairs; io.observe(card); } else for (const [fig, it] of pairs) fill(fig, it);
  }
}
