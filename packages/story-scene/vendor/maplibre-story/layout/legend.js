// SPDX-License-Identifier: MIT
// SPDX-FileCopyrightText: Copyright (c) 2026 Alexa Cristina (MapTheClouds)
// "Layers and legend": the modules the current step shows, each with its title and its legend items
// (places/<place>/layers.json, from each module's own legend). Follows the step's layers (after the camera arrives).
const h = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) e.setAttribute(k, v === true ? "" : v); e.append(...kids.filter((k) => k != null && k !== false)); return e; };
const t = (x, lang) => (typeof x === "string" ? x : x?.[lang] ?? x?.en ?? "");

// the symbol of each kind: a line sample, a dot, a square; a key's shapes as the Video draws them (its drawSwatch)
const LINE_KINDS = new Set(["line", "dashed", "dotted", "cased"]);
const SHAPE_KIND = { dot: "point", circle: "point", rings: "point", ring: "ring", line: "line", dashed: "dashed", square: "fill", hatch: "fill", tone: "fill" };
const GEOMETRY = { line: "line", circle: "point", symbol: "point", fill: "fill", "fill-extrusion": "fill", heatmap: "fill" };
// a short line as the map draws it: its color, its width (1 to 6 px) and its dash (in line widths, as MapLibre's)
const lineSample = (c, kind, { width, dash } = {}) => {
  const w = Math.max(1.5, Math.min(6, width ?? (kind === "cased" ? 4 : 3)));
  const d = dash ?? (kind === "dashed" ? [2, 1.5] : kind === "dotted" ? [1, 1] : null);
  const bg = d && d.length >= 2 ? `repeating-linear-gradient(90deg, ${c} 0 ${(d[0] * w).toFixed(1)}px, transparent ${(d[0] * w).toFixed(1)}px ${((d[0] + d[1]) * w).toFixed(1)}px)` : c;
  return h("span", { class: `lg-sw lg-ln${kind === "cased" ? " lg-ln-cased" : ""}`, style: `height:${w}px;background:${bg}` });
};

export function buildLegend(container, map, player, story, place, lang, notes = () => [], scene = null) {
  // a text with the place's numbers in it ({flood-scene.smooth_m}); left out while a number is missing
  const filled = (x) => { if (!x || !x.includes("{")) return x; const o = scene?.fill?.(x); return o && !/\{[\w.-]+\}/.test(o) ? o : ""; };
  const body = h("div", { class: "lg-body" });
  const box = h("details", { class: "ex-legend", open: matchMedia("(min-width: 801px)").matches }, h("summary", {}, lang === "ro" ? "Straturi și legendă" : "Layers and legend"), body);
  container.append(box);
  // the symbol follows what the map draws: a line with a line sample (its color, width and dash), a point with a dot, an
  // area with a square. An entry says its kind (a module legend's `kind`, a step key's `shape`); else its layers'
  // geometry decides (layers.json: the MapLibre layer's type)
  const swatch = (it) => {
    const kind = kindOf(it), c = it.color ?? "#888";
    if (kind === "point" || kind === "ring") return h("span", { class: `lg-sw lg-pt lg-pt-${kind === "ring" ? "ring" : pointLook(it)}`, style: `--c:${c};--core:${pointColor(it) ?? c}` });
    if (LINE_KINDS.has(kind)) return lineSample(c, kind, lineOf(it));
    return h("span", { class: "lg-sw", style: `background:${c}` });
  };
  // a point's look, read from its layers on the map: a halo layer = a dot with its halo; a faint blurred layer = a field
  // (an area drawn with dots): an area mark; else a soft dot
  const num = (v, d) => (typeof v === "number" ? v : d);
  // a layer's paint, from the place's layers (layers.json: "<module>::<id>"), the same the map draws; no wait for the map
  const all = Object.values(place.layers ?? {}).flatMap((v) => (Array.isArray(v) ? v : [v]));
  const lay = (id) => (id ? all.find((l) => l?.id === id || String(l?.id ?? "").endsWith(`::${id}`)) ?? null : null);
  const paint = (id, p, d) => num(lay(id)?.paint?.[p], d);
  // the kind an entry is drawn with: its own (`kind`, or a key's `shape`), else what its named layers draw
  const kindOf = (it) => {
    const own = it.kind ?? (it.shape ? SHAPE_KIND[it.shape] ?? "fill" : undefined);
    if (own) return own;
    const geo = (it.layers ?? []).map((id) => GEOMETRY[lay(id)?.type]).find(Boolean);
    return geo ?? "fill";
  };
  // a line entry's width and dash, from its line layer as the map draws it (a number only; an expression keeps the default)
  const lineOf = (it) => {
    const l = (it.layers ?? []).map(lay).find((x) => x?.type === "line");
    const w = l?.paint?.["line-width"], d = l?.paint?.["line-dasharray"];
    return { width: typeof it.width === "number" ? it.width : typeof w === "number" ? w : null,
      dash: Array.isArray(it.dash) ? it.dash : Array.isArray(d) && d.every((x) => typeof x === "number") ? d : null };
  };
  const pointLook = (it) => {
    const ids = it.layers ?? [], main = ids[ids.length - 1];
    if (ids.some((id) => /-halo$/.test(id))) return "halo";
    if (main && paint(main, "circle-opacity", 1) <= 0.45 && paint(main, "circle-blur", 0) >= 0.9) return "field";
    return "soft";
  };
  const pointColor = (it) => { const ids = it.layers ?? [], main = ids[ids.length - 1]; const v = lay(main)?.paint?.["circle-color"]; return typeof v === "string" ? v : null; };
  // shaded relief drawn as the map draws it: from its shadow to its light (a flat square would not be the map's mark)
  const shade = (m, it) => {
    if ((it.kind ?? "fill") !== "fill") return null;
    const hs = (place.layers?.[m] ?? []).find((l) => l?.type === "hillshade");
    if (!hs) return null;
    const col = (v, d) => (typeof v === "string" ? v : Array.isArray(v) ? v.find((x) => typeof x === "string" && x.startsWith("#")) ?? d : d);
    const dark = col(hs.paint?.["hillshade-shadow-color"], "#000"), light = col(hs.paint?.["hillshade-highlight-color"], it.color);
    return h("span", { class: "lg-sw", style: `background:linear-gradient(135deg, ${light} 0%, ${light} 30%, ${dark} 100%)` });
  };
  const show = (i) => {
    // a drawn sheet over the whole map: the map's layers under it are not seen, so they are not listed (they showed
    // "Buildings in 3D" over a sheet with none)
    const dr = story.steps[i]["x-effects"]?.drawn;
    if (dr?.enabled && (dr.sheet ?? 1) >= 0.9) {
      body.replaceChildren(h("p", { class: "lg-note" }, lang === "ro" ? "La acest pas, o foaie desenată acoperă harta: straturile de sub ea nu se văd." : "On this step a drawn sheet covers the map: the layers under it are not seen."));
      return;
    }
    // a module the step keeps loaded but at opacity 0 is not seen: not listed
    const op = story.steps[i]["x-opacity"] ?? {};
    const mods = (story.steps[i]["x-modules"] ?? []).filter((m) => op[m] !== 0);
    // a step that draws the buildings in one color or with their facades does not color them by height: the height
    // classes are not listed, the note says how they are drawn
    const fx = story.steps[i]["x-effects"] ?? {};
    // a step without modules may still draw on the map through its effects
    const drawsOwn = Object.entries(fx).some(([k, v]) => !/^(clipMap|timecode|chartBox|frameNote|legendNone|legend|stepLegend|stepLegendAfter|soundLegend|scaleBar|lensFlare|grade|light|sky|fog|camera)$/.test(k) && v && (typeof v !== "object" || v.enabled !== false));
    // how the map draws the buildings on this step, its theme included (the scene knows it): the height classes
    // only where they are colored by height
    const bl = scene?.buildings?.(i) ?? { mode: fx.extrusion?.mode ?? "ramp", facades: !!fx.realFacade?.enabled, ink: false };
    const facades = bl.facades, mono = !facades && (bl.ink || bl.mode !== "ramp");
    const notByHeight = (m) => m === "cladiri-3d" && (mono || facades);
    const ownLook = facades
      ? (lang === "ro" ? "La acest pas clădirile sunt desenate cu fațadele lor, nu colorate după înălțime." : "On this step the buildings are drawn with their facades, not colored by height.")
      : bl.mode === "use" ? (lang === "ro" ? "La acest pas clădirile sunt colorate după folosință, nu după înălțime." : "On this step the buildings are colored by use, not by height.")
      : (lang === "ro" ? "La acest pas clădirile au o singură culoare, nu sunt colorate după înălțime." : "On this step the buildings are drawn in one color, not colored by height.");
    // the step's own key from the video (x-key: its title, its colors, its note) and its legend (fx.stepLegend), first:
    // the video named the step's colors there, the module's classes alone did not match the map
    const key = story.steps[i]["x-key"], sl = fx.stepLegend;
    // a key item drawn as the map draws what it names: its own `shape`, else the legend item it takes its color from
    // (`of: "legend:<module>:<n>"`: that item's kind and layers), else a square
    const keyItem = (it) => {
      const ref = /^legend:([\w-]+):(\d+)$/.exec(typeof it.of === "string" ? it.of : "");
      const named = ref ? place.legends?.[ref[1]]?.[Number(ref[2])] : null;
      const pt = it.shape === "dot" || it.ring || it.ground;
      const sw = pt ? h("span", { class: "lg-sw lg-pt lg-pt-soft", style: `--c:${it.ring ?? it.color};--core:${it.color}` })
        : swatch({ color: it.color, shape: it.shape, kind: it.shape ? undefined : named?.kind, layers: named?.layers, width: it.width, dash: it.dash });
      return h("li", {}, sw, filled(t(it.label, lang)));
    };
    const keyNote = (k) => filled(t(k.noteFor?.["16x9"] ?? k.note, lang));
    const own = [];
    // the Video's own legend of the step, as its rows (the scene's legend(i): their words, colors and symbols,
    // the Video's): a ride line, the roads, the marks
    const rows = typeof scene?.legend === "function" ? scene.legend(i) ?? [] : [];
    if (rows.length) own.push(h("section", { class: "lg-mod lg-key" },
      ...rows.filter((r) => r.kind === "title").slice(0, 1).map((r) => h("p", { class: "lg-head" }, r.label)),
      h("ul", { class: "lg-list" }, ...rows.filter((r) => r.kind !== "title" && r.label).map((r) => h("li", {},
        r.kind === "icons" ? h("span", { class: "lg-icons" }, ...(r.icons ?? []).slice(0, 3).map((src) => h("img", { src, alt: "", width: 14, height: 14 }))) : r.color ? swatch(r) : null, r.label)))));
    if (key && (key.items?.length || key.colors?.length)) own.push(h("section", { class: "lg-mod lg-key" },
      key.title ? h("p", { class: "lg-head" }, filled(t(key.title, lang))) : null,
      key.items?.length ? h("ul", { class: "lg-list" }, ...key.items.filter((it) => it.color && filled(t(it.label, lang))).map(keyItem)) : null,
      key.colors?.length ? h("div", { class: "lg-ramp" }, h("span", { class: "lg-ramp-bar", style: `background:linear-gradient(90deg, ${key.colors.join(", ")})` }),
        h("span", { class: "lg-ramp-ends" }, h("span", {}, filled(t(key.low, lang))), h("span", {}, filled(t(key.high, lang))))) : null,
      keyNote(key) ? h("p", { class: "lg-note" }, keyNote(key)) : null));
    // (`fx.stepLegendAfter`: the legend that takes its place later in the step, under it)
    for (const sl of [fx.stepLegend, fx.stepLegendAfter].filter(Boolean)) own.push(h("section", { class: "lg-mod lg-key" },
      sl.title ? h("p", { class: "lg-head" }, filled(t(sl.title, lang))) : null,
      // the module legends' labels filled with the place's numbers as every other label here; a label still missing a
      // number is left out until the numbers come
      h("ul", { class: "lg-list" }, ...(sl.modules ?? []).flatMap((m) => (place.legends?.[m] ?? []).filter((it) => it.color).slice(0, sl.max ?? 9).map((it) => [it, filled(t(it.label, lang))]).filter(([, l]) => l).map(([it, l]) => h("li", {}, swatch(it), l))),
        ...(sl.extra ?? []).filter((it) => it.label).map((it) => [it, filled(t(it.label, lang))]).filter(([, l]) => l).map(([it, l]) => h("li", {}, it.color ? swatch(it) : null, l)))));
    const snd = fx.soundLegend?.kind ? soundKey(fx.soundLegend, lang) : null;
    if (snd) own.push(snd);
    const shownBy = new Set([...(sl?.modules ?? []), ...(fx.stepLegendAfter?.modules ?? [])]);
    // the video showed no module legend on this step (fx.legendNone), or the step's key already names the colors
    // (the key and the same module twice): the module legends are left out, with their titles
    const explained = fx.legendNone === true || !!(key && key.items?.length) || !!snd || rows.length > 0;
    const head = (m) => h("p", { class: "lg-head" }, filled(t(place.titles?.[m], lang)) || m);
    // a layer's title with what it explains under it; none for a title with nothing under it
    // layers read on one scale (the same words and colors, as the streets' noise and its sea of sound) have it once,
    // under both titles
    const itemsOf = (m) => (place.legends?.[m] ?? []).filter((it) => it.color).map((it) => [it, filled(t(it.label, lang))]).filter(([, l]) => l);
    const scaleOf = (m) => (notByHeight(m) ? "" : JSON.stringify(itemsOf(m).map(([it, l]) => [it.color, l])));
    const listed = mods.filter((m) => !shownBy.has(m));
    const sameScale = (m) => { const k = scaleOf(m); return k && k !== "[]" ? listed.filter((n) => scaleOf(n) === k) : [m]; };
    const section = (m) => {
      if (explained) return null;
      const same = sameScale(m);
      if (same[0] !== m) return null;
      if (notByHeight(m)) return h("section", { class: "lg-mod" }, head(m), h("p", { class: "lg-note" }, ownLook));
      const items = itemsOf(m);
      return items.length ? h("section", { class: "lg-mod" }, ...same.map(head), h("ul", { class: "lg-list" }, ...items.map(([it, l]) => h("li", {}, shade(m, it) ?? swatch(it), l)))) : null;
    };
    const sections = listed.map(section).filter(Boolean);
    // a step whose layers have nothing to explain names them, so the box is not empty
    const names = own.length || sections.length ? [] : mods.map((m) => h("section", { class: "lg-mod" }, head(m)));
    body.replaceChildren(...own, ...(mods.length ? [...sections, ...names]
      : own.length ? [] : [h("p", { class: "lg-note" }, drawsOwn
        ? (lang === "ro" ? "Semnele de pe hartă la acest pas sunt desenate de povestea însăși; textul pasului le explică." : "The marks on the map at this step are drawn by the story itself; the step's text explains them.")
        : (lang === "ro" ? "Doar harta de bază la acest pas." : "Only the base map on this step."))]));
    // the step's scales (the relief's exaggeration), after what the box already says; the sources stay in the credits
    // at the foot of the page
    const line = scaleLine(i, saidOf());
    if (line) body.append(h("p", { class: "lg-note lg-scale" }, line));
  };
  // The relief's part is the map's own, as it draws it now (scene.relief, the words of the map's foot); the scene's
  // other scales after it. The line follows the terrain as a lift runs. A factor the box already writes is not written
  // again: one factor in the box.
  const FACTOR = /(relief|height|înălțime\w*)\s*[x×]\s*\d/i;
  const saidOf = () => [...body.children].filter((c) => !c.classList.contains("lg-scale")).map((c) => c.textContent).join(" ");
  const scaleLine = (i, said = "") => {
    const note = notes()[i]?.scale ?? "";
    const parts = typeof scene?.relief === "function" ? [scene.relief(), ...note.split(/\s{2,}/).filter((p) => p && !/^relief ×/.test(p))] : [note];
    const known = FACTOR.test(said);
    return parts.filter((p) => p && !(known && FACTOR.test(p))).join(" · ");
  };
  const follow = () => {
    const el = body.querySelector(".lg-scale"), now = scaleLine(player.index, saidOf());
    if (el ? el.textContent !== now : now) show(player.index);
  };
  map?.on?.("terrain", follow);
  // the step's layers as soon as the step is shown (by scroll, a dot or play), and again once they are on the map
  player.on("step", (e) => show(e.index));
  player.on("layers", (e) => show(e.index));
  show(player.index);
  box.refresh = () => show(player.index);
  return box;
}

const SOUND_TEXT = {
  en: { estimate: "Estimated by road class (dB)", rail: "Railway: same scale, counted apart", cloud: "Cloud: color and height from the estimate (dB)",
    cloud2: "shapes decorative · illustrative night profile", quiet: "Streets below 53 dB (estimate)",
    grid: "Power lines (OpenStreetMap)", kindLine: "line", kindCable: "cable", kindMinor: "minor line", pulses: "Pulses: direction, illustrative",
    roofs: "Large or flat roofs (0.05 ha or more, or flat)", mark: "Marked on the scale" },
  ro: { estimate: "Estimat după clasa drumului (dB)", rail: "Calea ferată: aceeași scară, numărată separat", cloud: "Norul: culoarea și înălțimea din estimare (dB)",
    cloud2: "forme decorative · profil de noapte ilustrativ", quiet: "Străzi sub 53 dB (estimare)",
    grid: "Linii electrice (OpenStreetMap)", kindLine: "linie", kindCable: "cablu", kindMinor: "linie minoră", pulses: "Pulsuri: direcție, ilustrativ",
    roofs: "Acoperișuri mari sau plate (0,05 ha sau mai mult, sau plate)", mark: "Marcat pe scară" },
};
const BAND_RAMP = [[50, "#e8f3c6"], [55, "#c9d94a"], [60, "#f2b134"], [65, "#f26b3a"], [70, "#e5484d"], [75, "#b4186b"]];
const ESTIMATE_BANDS = [[45, "#4bd1a0"], ...BAND_RAMP];
const ESTIMATE_RAMP = [[45, "#4bd1a0"], [55, "#c9d94a"], [62, "#f2b134"], [67, "#f26b3a"], [72, "#e5484d"], [80, "#b4186b"]];
const ramp = (stops, lo, hi, banded, title, mark, markWord) => {
  const at = (d) => `${(((d - lo) / (hi - lo)) * 100).toFixed(1)}%`;
  const css = banded ? stops.map(([d, c], i) => `${c} ${at(d)} ${at(stops[i + 1]?.[0] ?? hi)}`).join(", ") : stops.map(([d, c]) => `${c} ${at(d)}`).join(", ");
  return [h("p", { class: "lg-head" }, title),
    h("div", { class: "lg-ramp" }, h("span", { class: "lg-ramp-bar", style: `background:linear-gradient(90deg, ${css})` }),
      h("span", { class: "lg-ramp-ends" }, h("span", {}, `${lo} dB`), h("span", {}, `${hi} dB`))),
    mark != null ? h("p", { class: "lg-note" }, `${markWord}: ${mark} dB`) : null];
};
const line = (color, kind, label, px = 3) =>
  h("li", {}, h("span", { class: "lg-sw", style: `height:0;border-top:${px}px ${kind === "line" ? "solid" : kind};border-color:${color};background:none` }), label);
function soundKey({ kind, mark }, lang) {
  const w = SOUND_TEXT[lang] ?? SOUND_TEXT.en, sec = (...k) => h("section", { class: "lg-mod lg-key" }, ...k);
  if (kind === "estimate" || kind === "cloud")
    return sec(...ramp(kind === "cloud" ? ESTIMATE_RAMP : ESTIMATE_BANDS, 45, 80, kind !== "cloud", kind === "cloud" ? w.cloud : w.estimate, mark, w.mark),
      kind === "cloud" ? h("p", { class: "lg-note" }, w.cloud2) : h("ul", { class: "lg-list" }, line(ESTIMATE_RAMP[4][1], "line", w.rail)));
  if (kind === "quiet") return sec(h("ul", { class: "lg-list" }, line(ESTIMATE_RAMP[0][1], "line", w.quiet)));
  if (kind === "grid" || kind === "roofs")
    return sec(h("p", { class: "lg-head" }, w.grid),
      h("ul", { class: "lg-list" }, line("#ffd166", "line", w.kindLine, 4), line("#ffd166", "line", w.kindCable, 3), line("#ffd166", "line", w.kindMinor, 1),
        kind === "roofs" ? h("li", {}, h("span", { class: "lg-sw", style: "background:#dcb562" }), w.roofs) : null),
      h("p", { class: "lg-note" }, w.pulses));
  return null;
}
