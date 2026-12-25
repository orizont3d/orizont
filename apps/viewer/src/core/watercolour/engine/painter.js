// The four passes of the painting, each on its own transparent layer: 0 ink pen drawing: outlines, crowns as
// scribbles, the lot boundary 1 value grisaille: shadows and tonal weight, before any colour 2 colour watercolour
// washes, with pooled edges and granulation 3 detail crop rows, highlights, small marks, stray blots at the edge A
// layer is painted, then faded into the paper with the scene's fade field; elements that live in the faded border
// (single trees, blots) are drawn after the fade, at full strength. Orizont: the lot's outline (dashed ink, the
// warm band inside it) only with `lot.outline`, the title block only with `lot.cartouche` (the clip has its own
// cards).
import { rngFor, range, pick } from './prng.js';
import { wash, deform, tracePath, blob, fillBlob, inkLine, dryBrush, inkEdges, inkDashes } from './brush.js';
import { offsetLine, mainAngle, bbox, centroid, resample } from './geo.js';
import { ROAD_WIDTH } from './scene.js';

export const PASSES = ['ink', 'value', 'colour', 'detail'];

const INK = '#3a2e25';
const GREY = '#5f5850';
const PAL = {
  farmland: ['#dbbd7a', '#e6cf8c', '#cfae6a', '#b7b871', '#c6c079', '#a9b56f', '#d8b778', '#bfa868', '#9fae6c', '#e0c483'],
  meadow: ['#a9b97d', '#9caf74', '#b6c085', '#94a874', '#c3bf80', '#aab783'],
  farmyard: ['#cbbca0'],
  settled: ['#cdbfa6'],
  wetland: ['#9fb09a'],
  wood: ['#87956a'],
  scrub: ['#a3ab7c'],
  water: '#86a3ae',
  waterEdge: '#3d5c6a',
  crown: ['#8fa465', '#9caf6c', '#7f9a5c', '#a8b878', '#869d60', '#b0bd7c', '#93a868', '#a3ab6a'],
  crownShade: ['#55703f', '#5e7845', '#4d6639', '#62703f'],
  roof: ['#b5765c', '#a8674f', '#9d958c', '#a39fb0', '#b98a6c', '#8f8a86'],
};

const isArea = (f) => !f.line;

export function paintPass(pass, ctx, scene, env) {
  ctx.save();
  ctx.clearRect(0, 0, scene.W, scene.H);
  [paintInk, paintValue, paintColour, paintDetail][pass](ctx, scene, env);
  ctx.restore();
}

// --- fade field -----------------------------------------------------------------------------

export function makeFadeMask(scene, env, div = 4) {
  const w = Math.ceil(scene.W / div), h = Math.ceil(scene.H / div);
  const c = env.createCanvas(w, h);
  const x = c.getContext('2d');
  const img = x.createImageData(w, h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const mx = ((i + 0.5) * div - scene.W / 2) / scene.s;
      const my = (scene.H / 2 - (j + 0.5) * div) / scene.s;
      const k = (j * w + i) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 0;
      img.data[k + 3] = Math.round(scene.edge(mx, my) * 255);
    }
  }
  x.putImageData(img, 0, 0);
  return c;
}

function applyFade(ctx, scene, env) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(env.fadeMask, 0, 0, scene.W, scene.H);
  ctx.restore();
}

// Pigment pools at the edge of a wet wash: thin out the inside of a layer, keep its rim.
function poolEdges(layer, scene, env, strength, blurU) {
  if (!env.supportsFilter) return;
  const b = env.createCanvas(scene.W, scene.H);
  const bx = b.getContext('2d');
  bx.filter = `blur(${Math.max(1, blurU * scene.u)}px)`;
  bx.drawImage(layer, 0, 0);
  const lx = layer.getContext('2d');
  lx.save();
  lx.globalCompositeOperation = 'destination-out';
  lx.globalAlpha = strength;
  lx.drawImage(b, 0, 0);
  lx.restore();
}

function granulate(ctx, scene, env, alpha) {
  if (!env.granule) return;
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = alpha;
  ctx.fillStyle = ctx.createPattern(env.granule, 'repeat');
  ctx.fillRect(0, 0, scene.W, scene.H);
  ctx.restore();
}

function liftRoads(ctx, scene, kinds, extra = 1) {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#000';
  for (const f of scene.features) {
    if (!kinds.includes(f.kind)) continue;
    ctx.lineWidth = ROAD_WIDTH[f.kind] * scene.s * extra;
    tracePath(ctx, f.px, false);
    ctx.stroke();
  }
  ctx.restore();
}

const crownPx = (scene, t) => {
  const [x, y] = scene.px([t.x, t.y]);
  return [x, y, t.r * scene.s];
};

const lobesPx = (scene, t) => {
  const [x, y] = scene.px([t.x, t.y]);
  return t.lobes.map((l) => ({ x: x + l.dx * scene.s, y: y - l.dy * scene.s, r: l.r * scene.s }));
};

// A crown like a small cloud: 6-10 scallops, each its own size, a little lopsided. Fixed number of random draws.
function crownRing(scene, t, grow = 1, dx = 0, dy = 0, squash = 1) {
  const rng = rngFor(scene.seed, t.id, 'crown');
  const bumps = 6 + Math.floor(rng() * 5), turn = rng() * Math.PI * 2, lop = rng() * 6;
  const sizes = Array.from({ length: 10 }, () => 0.75 + 0.5 * rng());
  const [x, y] = scene.px([t.x, t.y]);
  const R = t.r * scene.s * grow;
  const steps = bumps * 6, out = [];
  for (let k = 0; k < steps; k++) {
    const f = k / steps, a = turn + f * Math.PI * 2, b = Math.floor(f * bumps), local = f * bumps - b;
    const r = R * (0.78 + 0.22 * Math.sin(local * Math.PI) * sizes[b]) * (1 + 0.12 * Math.cos(a - lop));
    out.push([x + dx + Math.cos(a) * r, y + dy + Math.sin(a) * r * squash]);
  }
  return out;
}

const crowdFade = (t) => 1 - 0.9 * Math.max(0, Math.min(1, (t.crowd - 0.25) / 0.45));

// buildings are drawn whole or not at all: a roof cut by the ragged edge looks broken
function keptBuildings(scene) {
  return scene.features.filter((f) => {
    if (f.kind !== 'building') return false;
    const c = centroid(f.pts);
    return scene.edge(c[0], c[1]) > 0.35;
  });
}

// --- 0 ink ----------------------------------------------------------------------------------

function paintInk(ctx, scene, env) {
  const { u, seed } = scene;
  ctx.strokeStyle = INK;
  for (const f of scene.features) {
    const rng = rngFor(seed, f.id, 'ink');
    const sd = rng() * 1e5 | 0;
    switch (f.kind) {
      case 'farmland': case 'meadow': case 'farmyard': case 'wetland': case 'settled':
        inkEdges(ctx, f.px, rng, u, { width: 0.95, gap: 0.05, alpha: 0.74, seed: sd, overshoot: 2.8 });
        break;
      case 'water':
        inkLine(ctx, f.px, rng, u, { width: 1.1, closed: true, gap: 0.03, alpha: 0.85, step: 3.5, seed: sd });
        break;
      case 'river': {
        const hw = 3.2 * scene.s;
        inkLine(ctx, offsetLine(f.px, hw), rng, u, { width: 0.8, gap: 0.06, alpha: 0.72, seed: sd });
        inkLine(ctx, offsetLine(f.px, -hw), rng, u, { width: 0.8, gap: 0.06, alpha: 0.72, seed: sd + 1 });
        break;
      }
      case 'road-major': case 'road-minor': case 'track': {
        const hw = (ROAD_WIDTH[f.kind] / 2) * scene.s;
        const a = f.kind === 'track' ? 0.62 : 0.8;
        const w = f.kind === 'track' ? 0.65 : 0.8;
        inkLine(ctx, offsetLine(f.px, hw), rng, u, { width: w, gap: 0.05, alpha: a, seed: sd });
        inkLine(ctx, offsetLine(f.px, -hw), rng, u, { width: w, gap: 0.05, alpha: a, seed: sd + 1 });
        break;
      }
      case 'path':
        inkLine(ctx, f.px, rng, u, { width: 0.5, gap: 0.45, alpha: 0.5, step: 3, seed: sd });
        break;
    }
  }
  applyFade(ctx, scene, env);
  ctx.strokeStyle = INK;
  for (const f of keptBuildings(scene)) {
    const rng = rngFor(seed, f.id, 'ink');
    const sd = rng() * 1e5 | 0;
    inkEdges(ctx, f.px, rng, u, { width: 1.0, gap: 0.0, alpha: 0.92, step: 2.5, wobble: 0.3, seed: sd, overshoot: 1.6, tol: 0.8 });
    ridge(ctx, f, scene, rng, 0.7, INK, 0.6);
  }
  if (scene.lot.outline) lotBoundary(ctx, scene);
  // crowns: an open scalloped loop and a few leaf ticks on the shade side; fading out where trees crowd
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const t of scene.trees) {
    const k = crowdFade(t);
    if (k < 0.12) continue;
    const rng = rngFor(seed, t.id, 'scribble');
    const ring = crownRing(scene, t);
    const gap = Math.floor(ring.length * (0.08 + 0.12 * rng()));
    const start = Math.floor(rng() * ring.length);
    const open = Array.from({ length: ring.length - gap }, (_, i) => ring[(start + i) % ring.length]);
    ctx.globalAlpha = 0.72 * k;
    ctx.lineWidth = 0.7 * u;
    tracePath(ctx, open, false);
    ctx.stroke();
    const [x, y, r] = crownPx(scene, t);
    if (r >= 9 * u) {
      ctx.lineWidth = 0.5 * u;
      for (let q = 0; q < 3; q++) {
        const a = Math.PI * (0.05 + 0.4 * rng()), r0 = r * (0.3 + 0.35 * rng()), len = r * 0.35;
        const cx = x + Math.cos(a) * r0, cy = y + Math.sin(a) * r0;
        ctx.beginPath();
        ctx.moveTo(cx - len / 2, cy);
        ctx.quadraticCurveTo(cx, cy - len * 0.35, cx + len / 2, cy);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
  if (scene.lot.cartouche) cartouche(ctx, scene);
}

function ridge(ctx, f, scene, rng, width, color, alpha) {
  const pts = f.px;
  if (pts.length < 4) return;
  const ang = mainAngle(pts);
  const [cx, cy] = centroid(pts);
  const [x0, y0, x1, y1] = bbox(pts);
  const half = Math.hypot(x1 - x0, y1 - y0) / 2;
  // ridge along the long axis, kept inside the footprint by clipping
  ctx.save();
  tracePath(ctx, pts);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = width * scene.u;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(ang) * half * 0.8, cy - Math.sin(ang) * half * 0.8);
  ctx.lineTo(cx + Math.cos(ang) * half * 0.8, cy + Math.sin(ang) * half * 0.8);
  ctx.stroke();
  ctx.restore();
}

function lotBoundary(ctx, scene) {
  const { u, seed } = scene;
  const rng = rngFor(seed, 'boundary', 'ink');
  ctx.strokeStyle = INK;
  inkDashes(ctx, scene.boundaryPx, rng, u, { dash: 10, gap: 5, width: 1.9, alpha: 0.88 });
  const [cx, cy] = centroid(scene.boundaryPx);
  const inner = scene.boundaryPx.map(([x, y]) => {
    const d = Math.hypot(x - cx, y - cy) || 1;
    return [x - ((x - cx) / d) * 4.5 * u, y - ((y - cy) / d) * 4.5 * u];
  });
  inkLine(ctx, inner, rng, u, { width: 0.6, closed: true, gap: 0.02, alpha: 0.6, step: 4, wobble: 0.4, seed: 78 });
  ctx.fillStyle = INK;
  for (const [x, y] of scene.boundaryPx) {
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(x, y, 2.6 * u, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// north arrow, scale bar and title, drawn with the same pen
function cartouche(ctx, scene) {
  const { u, W, H, s, seed } = scene;
  const rng = rngFor(seed, 'cartouche');
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  const x = W - 190 * u, y = H - 150 * u;
  // north arrow
  inkLine(ctx, [[x, y + 46 * u], [x, y - 10 * u]], rng, u, { width: 0.9, gap: 0, alpha: 0.85, seed: 3 });
  ctx.beginPath();
  ctx.moveTo(x, y - 18 * u); ctx.lineTo(x - 6 * u, y - 2 * u); ctx.lineTo(x, y - 6 * u); ctx.lineTo(x + 6 * u, y - 2 * u);
  ctx.closePath();
  ctx.globalAlpha = 0.85;
  ctx.fill();
  ctx.font = `italic ${15 * u}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = 'center';
  ctx.fillText('N', x, y - 26 * u);
  // scale bar: 100 m
  const len = 100 * s;
  const sx = x - len / 2, sy = y + 78 * u;
  inkLine(ctx, [[sx, sy], [sx + len, sy]], rng, u, { width: 0.9, gap: 0, alpha: 0.85, seed: 4 });
  for (let i = 0; i <= 4; i++) {
    const tx = sx + (len * i) / 4;
    inkLine(ctx, [[tx, sy - (i % 2 ? 3 : 6) * u], [tx, sy + 2 * u]], rng, u, { width: 0.7, gap: 0, alpha: 0.8, step: 2, seed: 5 + i });
  }
  ctx.font = `italic ${12 * u}px Georgia, 'Times New Roman', serif`;
  ctx.fillText('0', sx, sy + 18 * u);
  ctx.fillText('100 m', sx + len, sy + 18 * u);
  // title
  ctx.textAlign = 'left';
  ctx.font = `italic ${30 * u}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(scene.lot.title, 70 * u, H - 92 * u);
  ctx.font = `${13 * u}px Georgia, 'Times New Roman', serif`;
  ctx.globalAlpha = 0.7;
  if (scene.lot.subtitle) ctx.fillText(scene.lot.subtitle, 72 * u, H - 66 * u);
  ctx.restore();
}

// --- 1 value --------------------------------------------------------------------------------

function paintValue(ctx, scene, env) {
  const { u, seed, s } = scene;
  for (const f of scene.features) {
    if (!isArea(f)) continue;
    const rng = rngFor(seed, f.id, 'value');
    if (['farmland', 'meadow', 'farmyard', 'settled', 'wetland'].includes(f.kind)) {
      wash(ctx, f.px, GREY, rng, u, { layers: 3, alpha: range(rng, 0.012, 0.06), spread: 0.02, maxDisp: 3, edge: 0.08 });
    } else if (f.kind === 'wood' || f.kind === 'scrub') {
      wash(ctx, f.px, GREY, rng, u, { layers: 3, alpha: f.kind === 'wood' ? 0.035 : 0.02, spread: 0.03, maxDisp: 5 });
    } else if (f.kind === 'water') {
      wash(ctx, f.px, '#46545c', rng, u, { layers: 3, alpha: 0.04, spread: 0.02, maxDisp: 3, edge: 0.32, edgeColor: '#36434a' });
    }
  }
  liftRoads(ctx, scene, ['road-major', 'road-minor', 'track']);
  applyFade(ctx, scene, env);
  for (const f of keptBuildings(scene)) {
    const rng = rngFor(seed, f.id, 'value');
    const off = 2.4 * s;
    ctx.fillStyle = '#4f5660';
    ctx.globalAlpha = 0.3;
    tracePath(ctx, f.px.map(([x, y]) => [x + off, y + off * 0.8]));
    ctx.fill();
    shadeHalf(ctx, f, rng, 0.24);
  }
  for (const t of scene.trees) {
    const rng = rngFor(seed, t.id, 'value');
    const r = crownPx(scene, t)[2];
    // one shared cast shadow per clump
    ctx.fillStyle = '#525d68';
    ctx.globalAlpha = t.kind === 'wood' ? 0.1 : 0.18;
    tracePath(ctx, crownRing(scene, t, 1.02, r * 0.62, r * 0.55, 0.8));
    ctx.fill();
    ctx.fillStyle = GREY;
    ctx.globalAlpha = 0.09;
    for (const l of lobesPx(scene, t)) fillBlob(ctx, blob(l.x + l.r * 0.3, l.y + l.r * 0.3, l.r * 0.75, rng, 14, 0.14));
  }
  ctx.globalAlpha = 1;
}

function shadeHalf(ctx, f, rng, alpha) {
  const pts = f.px;
  if (pts.length < 3) return;
  const ang = mainAngle(pts);
  const [cx, cy] = centroid(pts);
  // keep the half of the roof facing away from a top-left light
  let nx = -Math.sin(ang), ny = Math.cos(ang);
  if (nx + ny < 0) { nx = -nx; ny = -ny; }
  const big = 1e4;
  ctx.save();
  tracePath(ctx, pts);
  ctx.clip();
  ctx.beginPath();
  const dx = Math.cos(ang) * big, dy = Math.sin(ang) * big;
  ctx.moveTo(cx - dx, cy - dy);
  ctx.lineTo(cx + dx, cy + dy);
  ctx.lineTo(cx + dx + nx * big, cy + dy + ny * big);
  ctx.lineTo(cx - dx + nx * big, cy - dy + ny * big);
  ctx.closePath();
  ctx.fillStyle = GREY;
  ctx.globalAlpha = alpha;
  ctx.fill();
  ctx.restore();
}

// --- 2 colour -------------------------------------------------------------------------------

function paintColour(ctx, scene, env) {
  const { u, seed, s, W, H } = scene;
  // one loose underpainting over the whole sheet holds the different washes together
  const rngU = rngFor(seed, 'under');
  for (let i = 0; i < 30; i++) {
    const x = range(rngU, 0, W), y = range(rngU, 0, H), r = range(rngU, 80, 240) * u;
    ctx.fillStyle = pick(rngU, ['#dccb9e', '#c9c897', '#d8bf92', '#c3c79e']);
    for (let k = 0; k < 3; k++) {
      ctx.globalAlpha = 0.045;
      fillBlob(ctx, blob(x + range(rngU, -8, 8) * u, y + range(rngU, -8, 8) * u, r * range(rngU, 0.85, 1.1), rngU, 18, 0.22));
    }
  }
  ctx.globalAlpha = 1;

  // ground washes on their own sheet, so their rims can pool
  const ground = env.createCanvas(W, H);
  const gx = ground.getContext('2d');
  for (const f of scene.features) {
    const pal = PAL[f.kind];
    if (!isArea(f) || !Array.isArray(pal) || f.kind === 'wood' || f.kind === 'scrub') continue;
    const rng = rngFor(seed, f.id, 'colour');
    wash(gx, f.px, pick(rng, pal), rng, u, { layers: 5, alpha: 0.16, spread: 0.012, maxDisp: 2.5, edge: 0.18 });
  }
  for (const f of scene.features) {
    if (f.kind !== 'wood' && f.kind !== 'scrub') continue;
    const rng = rngFor(seed, f.id, 'colour');
    wash(gx, f.px, PAL[f.kind][0], rng, u, { layers: 6, alpha: 0.17, spread: 0.03, maxDisp: 6, edge: 0.2 });
  }
  poolEdges(ground, scene, env, 0.5, 3.5);
  granulate(gx, scene, env, 0.28);
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(ground, 0, 0);
  ctx.restore();

  // water: layered blue-grey glazes, dark pooled banks, lighter middle
  const water = env.createCanvas(W, H);
  const wx = water.getContext('2d');
  for (const f of scene.features) {
    const rng = rngFor(seed, f.id, 'colour');
    if (f.kind === 'water') {
      wash(wx, f.px, PAL.water, rng, u, { layers: 8, alpha: 0.14, spread: 0.015, maxDisp: 2.5, edge: 0.55, edgeColor: PAL.waterEdge });
    } else if (f.kind === 'river') {
      wx.strokeStyle = PAL.water;
      wx.lineCap = 'round';
      wx.lineJoin = 'round';
      wx.globalAlpha = 0.62;
      wx.lineWidth = 6.4 * s;
      tracePath(wx, f.px, false);
      wx.stroke();
      // darker wet banks
      wx.strokeStyle = PAL.waterEdge;
      wx.globalAlpha = 0.4;
      wx.lineWidth = 1.3 * u;
      for (const side of [-1, 1]) { tracePath(wx, offsetLine(f.px, side * 2.9 * s), false); wx.stroke(); }
      wx.globalAlpha = 1;
    }
  }
  poolEdges(water, scene, env, 0.6, 5);
  // lighter middle: lift some pigment from the centre of each pond and along the stream
  wx.save();
  wx.globalCompositeOperation = 'destination-out';
  if (env.supportsFilter) wx.filter = `blur(${4 * u}px)`;
  for (const f of scene.features) {
    const rng = rngFor(seed, f.id, 'lift');
    if (f.kind === 'water' && f.area > 80) {
      const [cx, cy] = centroid(f.px);
      wx.globalAlpha = 0.35;
      wx.fillStyle = '#000';
      tracePath(wx, deform(f.px.map(([x, y]) => [cx + (x - cx) * 0.55, cy + (y - cy) * 0.55]), 1, 0.03, rng, 2 * u));
      wx.fill();
    } else if (f.kind === 'river') {
      wx.globalAlpha = 0.3;
      wx.strokeStyle = '#000';
      wx.lineWidth = 2.2 * s;
      tracePath(wx, f.px, false);
      wx.stroke();
    }
  }
  wx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(water, 0, 0);
  ctx.restore();

  // the lot: a faint warm band just inside the boundary
  if (scene.lot.outline) {
  ctx.save();
  tracePath(ctx, scene.boundaryPx);
  ctx.clip();
  ctx.strokeStyle = '#c4865f';
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 14 * u;
  tracePath(ctx, deform(scene.boundaryPx, 2, 0.004, rngFor(seed, 'band'), 3 * u));
  ctx.stroke();
  ctx.restore();
  }

  // roads stay paper; farm tracks get a pale earth wash
  liftRoads(ctx, scene, ['road-major', 'road-minor', 'track']);
  for (const f of scene.features) {
    if (f.kind !== 'track') continue;
    const rng = rngFor(seed, f.id, 'earth');
    dryBrush(ctx, f.px, rng, u, { width: ROAD_WIDTH.track * s * 0.6 / u, bristles: 3, alpha: 0.22, color: '#c9b48e' });
  }

  granulate(ctx, scene, env, 0.14);
  applyFade(ctx, scene, env);
  poolEdges(ctx.canvas, scene, env, 0.22, 5);

  // roofs: whole, clean, one colour each
  ctx.globalCompositeOperation = 'multiply';
  for (const f of keptBuildings(scene)) {
    const rng = rngFor(seed, f.id, 'roof');
    ctx.fillStyle = pick(rng, PAL.roof);
    ctx.globalAlpha = 0.78;
    tracePath(ctx, f.px);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // crowns: a light body and a darker shadow side, every tree its own green
  ctx.globalCompositeOperation = 'multiply';
  for (const t of scene.trees) {
    const rng = rngFor(seed, t.id, 'colour');
    const c1 = pick(rng, PAL.crown), c2 = pick(rng, PAL.crown), shade = pick(rng, PAL.crownShade);
    // lobes from the back (top-left) to the front, each lit top-left and shaded bottom-right
    ctx.fillStyle = c1;
    ctx.globalAlpha = t.kind === 'wood' ? 0.48 : 0.56;
    tracePath(ctx, crownRing(scene, t));
    ctx.fill();
    const L = lobesPx(scene, t).sort((a, b) => (a.x + a.y) - (b.x + b.y));
    for (const l of L) {
      ctx.fillStyle = c2;
      ctx.globalAlpha = 0.2;
      fillBlob(ctx, blob(l.x, l.y, l.r, rng, 20, 0.16));
      ctx.fillStyle = shade;
      ctx.globalAlpha = 0.28;
      fillBlob(ctx, blob(l.x + l.r * 0.32, l.y + l.r * 0.34, l.r * 0.58, rng, 14, 0.2));
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

// --- 3 detail -------------------------------------------------------------------------------

function paintDetail(ctx, scene, env) {
  const { u, seed, s, W, H } = scene;
  for (const f of scene.features) {
    const rng = rngFor(seed, f.id, 'detail');
    if (f.kind === 'farmland' && (f.area > 8000 || rng() < 0.75)) cropRows(ctx, f, scene, rng);
    else if (f.kind === 'meadow' && f.area > 4000 && rng() < 0.4) cropRows(ctx, f, scene, rng, 0.6);
    else if (f.kind === 'meadow' || f.kind === 'farmland') speckle(ctx, f, scene, rng, '#7f8a5c', 0.0009);
    else if (f.kind === 'water' && f.area > 150) glints(ctx, f, scene, rng);
    else if (f.kind === 'wetland') speckle(ctx, f, scene, rng, '#5f7360', 0.003);
  }
  // fine dark accents along the banks
  ctx.strokeStyle = '#3f5a66';
  for (const f of scene.features) {
    if (f.kind !== 'water') continue;
    const rng = rngFor(seed, f.id, 'bank');
    inkLine(ctx, f.px, rng, u, { width: 1.3, closed: true, gap: 0.35, alpha: 0.28, step: 4, wobble: 0.5, seed: 91 });
  }
  applyFade(ctx, scene, env);

  // stray wash blots and drips where the painting dissolves
  const rngB = rngFor(seed, 'blots');
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0, n = 0; i < 400 && n < 34; i++) {
    const x = range(rngB, 0, W), y = range(rngB, 0, H);
    const mx = (x - W / 2) / s, my = (H / 2 - y) / s;
    const m = scene.fade(mx, my);
    if (m < 0.1 || scene.edge(mx, my) > 0.3) continue;
    n++;
    const r = range(rngB, 3, 11) * u;
    ctx.fillStyle = pick(rngB, ['#b9b77e', '#c9b27a', '#9fae80', '#8ba4ad', '#c4a57a']);
    ctx.globalAlpha = range(rngB, 0.12, 0.26);
    fillBlob(ctx, blob(x, y, r, rngB, 12, 0.3));
  }
  // crown highlights: paper showing through on the lit side
  for (const t of scene.trees) {
    const rng = rngFor(seed, t.id, 'detail');
    const [x, y, r] = crownPx(scene, t);
    const L = lobesPx(scene, t);
    const lit = L.reduce((m, l) => (l.x + l.y < m.x + m.y ? l : m), L[0]);
    ctx.fillStyle = pick(rng, ['#dfe2a6', '#e8e4b0', '#d4dc9c']);
    ctx.globalAlpha = t.kind === 'wood' ? 0.32 : 0.45;
    fillBlob(ctx, blob(lit.x - lit.r * 0.3, lit.y - lit.r * 0.32, lit.r * 0.48, rng, 12, 0.2));
    // leaf clumps: a few small darker dabs on the shadow side
    const clumps = r > 5 * u ? 3 : 1;
    ctx.fillStyle = pick(rng, PAL.crownShade);
    for (let k = 0; k < clumps; k++) {
      ctx.globalAlpha = 0.22;
      fillBlob(ctx, blob(x + r * range(rng, -0.1, 0.5), y + r * range(rng, 0, 0.5), r * range(rng, 0.18, 0.3), rng, 10, 0.2));
    }
    if (rng() < 0.5) {
      ctx.fillStyle = '#3e4a33';
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.arc(x + r * range(rng, 0.1, 0.5), y + r * range(rng, 0.3, 0.6), Math.max(0.6, 0.7 * u), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function cropRows(ctx, f, scene, rng, strength = 1) {
  const { u, s } = scene;
  const ang = mainAngle(f.px) + (rng() < 0.2 ? Math.PI / 2 : 0);
  const spacing = range(rng, 1.8, 5) * s;
  const skip = range(rng, 0, 0.35);
  if (spacing < 1.6 * u) return;
  const [x0, y0, x1, y1] = bbox(f.px);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2;
  const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
  const pal = PAL.farmland;
  ctx.save();
  tracePath(ctx, deform(f.px, 1, 0.01, rng, 1.5 * u));
  ctx.clip();
  ctx.strokeStyle = pick(rng, ['#8f7f4f', '#7f7a49', '#8a7550', '#6f7a4c']);
  ctx.lineCap = 'round';
  for (let o = -R; o <= R; o += spacing) {
    if (rng() < skip) continue;
    const a = [cx + nx * o - dx * R, cy + ny * o - dy * R], b = [cx + nx * o + dx * R, cy + ny * o + dy * R];
    const seg = resample([a, b], 9 * u);
    for (let i = 1; i < seg.length; i++) {
      if (rng() < 0.1) continue;
      ctx.globalAlpha = range(rng, 0.2, 0.38) * strength;
      ctx.lineWidth = range(rng, 0.6, 1.1) * u;
      ctx.beginPath();
      ctx.moveTo(seg[i - 1][0] + (rng() - 0.5) * 0.6 * u, seg[i - 1][1]);
      ctx.lineTo(seg[i][0], seg[i][1] + (rng() - 0.5) * 0.6 * u);
      ctx.stroke();
    }
  }
  ctx.restore();
  void pal;
}

function speckle(ctx, f, scene, rng, color, density) {
  const { u } = scene;
  const [x0, y0, x1, y1] = bbox(f.px);
  const n = Math.min(900, Math.round((x1 - x0) * (y1 - y0) * density / (u * u)));
  ctx.save();
  tracePath(ctx, f.px);
  ctx.clip();
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = range(rng, 0.12, 0.3);
    ctx.beginPath();
    ctx.ellipse(range(rng, x0, x1), range(rng, y0, y1), range(rng, 0.6, 1.6) * u, range(rng, 0.4, 1) * u, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function glints(ctx, f, scene, rng) {
  const { u } = scene;
  const [x0, y0, x1, y1] = bbox(f.px);
  ctx.save();
  tracePath(ctx, f.px);
  ctx.clip();
  ctx.strokeStyle = '#f2eee4';
  ctx.lineCap = 'round';
  const n = 2 + Math.floor(rng() * 4);
  for (let i = 0; i < n; i++) {
    const y = range(rng, y0 + (y1 - y0) * 0.25, y1 - (y1 - y0) * 0.25);
    const x = range(rng, x0 + (x1 - x0) * 0.2, x1 - (x1 - x0) * 0.4);
    const l = range(rng, 0.15, 0.4) * (x1 - x0);
    ctx.globalAlpha = range(rng, 0.25, 0.5);
    ctx.lineWidth = range(rng, 1, 2.2) * u;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + l / 2, y - 1.2 * u, x + l, y + 0.6 * u);
    ctx.stroke();
  }
  ctx.restore();
}
