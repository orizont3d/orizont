// The card is a thin sheet (a slight arch, a soft shadow on the table), its face a canvas drawn from
// core/menu-page.ts: a double rule, the basil leaf, the day's dish, the city's other dishes each with its photo, a dot
// leader and its honest limit line, then the footer. MeshBasicMaterial, so it needs no scene lights (the scene has
// none; side-dishes.ts brings its own); the paper's grain, shade and fold are painted into the face. Deterministic:
// the face is a pure function of the clip clock `t` (alphas from menuState) and of which photos / fonts have loaded;
// it redraws only when that key changes.
import * as THREE from 'three';
import { BASIL_BOX, BASIL_PATH, BASIL_STROKE } from '../core/basil';
import { MENU_COLORS as C, MENU_FONTS as F, MENU_PAGE, MENU_TIMING, MENU_TYPE as T, menuLayout, menuState, menuText, wrapText, type MenuLang, type MenuTiming } from '../core/menu-page';
import { SIDE_DISHES } from '../core/side-dishes';

export interface MenuCardOptions {
  /** Width of the card in the caller's units (default 1); the height follows the page (1024 x 1448). */
  width?: number;
  /** 'en' (default) or 'ro'. */
  lang?: MenuLang;
  /** Reveal timing on the clip clock (default MENU_TIMING: revealAt 0, dishesAt 1.2, stagger 0.45, fade 0.5). */
  timing?: Partial<MenuTiming>;
  /** Texture pixels per page pixel (default 1.5). */
  resolution?: number;
  /** How far the middle of the sheet arches above its edges, in widths (default 0.012). */
  arch?: number;
  /** Where the photos are served from (default import.meta.env.BASE_URL). */
  base?: string;
  /** Called when a font or a photo has loaded and the face was redrawn (the layer repaints the map). */
  onLoad?: () => void;
}
export interface MenuCard {
  /** Draws the state at clip time `t` (seconds); cheap when nothing changed. */
  update(t: number): void;
  dispose(): void;
  /** The card's face (a plane in the XY plane, facing +z, its center at the root's origin). */
  mesh: THREE.Mesh;
  /** Add-to-scene group holding the shadow, the back and the face: position / rotate / scale THIS one. */
  root: THREE.Group;
  /** The card's height in the caller's units. */
  height: number;
}

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** The paper, painted once: the card color, a faint shade toward the edges, soft grain and fibers (seeded, so the same every run). */
function paperLayer(w: number, h: number, k: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d')!; g.scale(k, k);
  g.fillStyle = C.paper; g.fillRect(0, 0, w, h);
  const sh = g.createRadialGradient(w / 2, h / 2, h * 0.28, w / 2, h / 2, h * 0.75);
  sh.addColorStop(0, 'rgba(120,90,50,0)'); sh.addColorStop(1, 'rgba(120,90,50,0.10)'); g.fillStyle = sh; g.fillRect(0, 0, w, h);
  const fold = g.createLinearGradient(w / 2 - 70, 0, w / 2 + 70, 0); // the faint shade of a card that was folded once and opened
  fold.addColorStop(0, 'rgba(90,60,30,0)'); fold.addColorStop(0.5, 'rgba(90,60,30,0.05)'); fold.addColorStop(1, 'rgba(90,60,30,0)');
  g.fillStyle = fold; g.fillRect(w / 2 - 70, 0, 140, h);
  const r = rng(2311);
  for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(110,85,50,0.045)' : 'rgba(255,255,255,0.10)'; g.fillRect(r() * w, r() * h, 1 + r() * 1.6, 1 + r() * 1.6); }
  g.lineWidth = 0.6;
  for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, a = r() * Math.PI, l = 6 + r() * 14; g.strokeStyle = 'rgba(120,95,60,0.07)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  return c;
}

function shadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d')!;
  g.shadowColor = 'rgba(30,20,10,0.55)'; g.shadowBlur = 26; g.fillStyle = '#000'; g.fillRect(52, 52, 152, 152);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function buildMenuCard(group: THREE.Group, opts: MenuCardOptions = {}): MenuCard {
  const W = opts.width ?? 1, H = (W * MENU_PAGE.h) / MENU_PAGE.w, lang = opts.lang ?? 'en', k = opts.resolution ?? 1.5;
  const timing: MenuTiming = { ...MENU_TIMING, ...opts.timing };
  if (opts.timing && opts.timing.revealAt !== undefined && opts.timing.dishesAt === undefined) timing.dishesAt = opts.timing.revealAt + (MENU_TIMING.dishesAt - MENU_TIMING.revealAt);
  const text = menuText(lang), L = menuLayout();
  const base = (opts.base ?? (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/').replace(/\/$/, '');

  const paper = paperLayer(MENU_PAGE.w, MENU_PAGE.h, k);
  const face = document.createElement('canvas'); face.width = paper.width; face.height = paper.height;
  const g = face.getContext('2d')!;
  const tex = new THREE.CanvasTexture(face); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true;
  const leaf = typeof Path2D !== 'undefined' ? new Path2D(BASIL_PATH) : null;

  const photos = SIDE_DISHES.map((d) => {
    const img = new Image(); const rec = { img, ok: false };
    img.onload = () => { rec.ok = true; dirty = true; opts.onLoad?.(); };
    img.src = `${base}/textures/${d.photo}`;
    return rec;
  });
  let dirty = true, lastKey = '', disposed = false;
  try {
    const fl = (spec: string, s = 'Aa') => document.fonts.load(spec, s);
    void Promise.all([fl('600 24px Fraunces'), fl('600 24px Fraunces', 'ĂÂÎȘȚăâîșț·àé'), fl("600 24px 'Cormorant Garamond'", 'ZONA'), fl("600 24px 'Cormorant Garamond'", 'ĂÂÎȘȚ'), fl("italic 400 20px 'EB Garamond'", 'Aa'), fl("italic 400 20px 'EB Garamond'", 'ăâîșțőű')])
      .then(() => { if (!disposed) { dirty = true; opts.onLoad?.(); } }).catch(() => { /* the serif fallback stays */ });
  } catch { /* no document.fonts */ }

  const caps = (s: string, px: number, x: number, y: number, align: CanvasTextAlign, color: string, spacing = 3) => {
    g.save(); g.font = `600 ${px}px ${F.caps}`; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = color;
    (g as unknown as { letterSpacing: string }).letterSpacing = `${spacing}px`; g.fillText(s.toUpperCase(), x + (align === 'center' ? spacing / 2 : 0), y); g.restore();
  };
  const ital = (px: number) => `italic 400 ${px}px ${F.italic}`;
  const basil = (x: number, y: number, size: number, color: string) => {
    if (!leaf) return;
    const s = size / BASIL_BOX; g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = color; g.lineWidth = BASIL_STROKE * 1.2; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(leaf); g.restore();
  };
  const hr = (x0: number, x1: number, y: number, color: string, w = 1) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); };

  function draw(t: number) {
    const s = menuState(t, timing), M = L.content.x, R = L.content.x + L.content.w;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(paper, 0, 0);
    g.setTransform(k, 0, 0, k, 0, 0);
    // the double rule
    g.strokeStyle = C.accent; g.lineWidth = 3; g.strokeRect(L.outer.x, L.outer.y, L.outer.w, L.outer.h);
    g.strokeStyle = C.ink; g.lineWidth = 1; g.strokeRect(L.inner.x, L.inner.y, L.inner.w, L.inner.h);
    // header
    basil(L.mark.x, L.mark.y, L.mark.w, C.accent);
    g.fillStyle = C.ink; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `600 ${T.header}px ${F.title}`; g.fillText(text.header, MENU_PAGE.w / 2, L.header.y + 40);
    hr(M + 180, R - 180, L.header.y + 62, C.rule, 1.5);
    // the day's dish
    g.save(); g.globalAlpha = s.day;
    caps(text.dayLabel, T.label, MENU_PAGE.w / 2, L.dayLabel.y + 22, 'center', C.accent, 4);
    g.fillStyle = C.accent; g.font = `600 ${T.title}px ${F.title}`; g.textAlign = 'center'; g.fillText(text.dayTitle, MENU_PAGE.w / 2, L.dayTitle.y + 62);
    g.font = ital(T.lead); g.fillStyle = C.soft;
    wrapText(text.dayLine, L.dayLine.w, T.lead, (x) => g.measureText(x).width).slice(0, L.dayLineMaxLines).forEach((ln, i) => g.fillText(ln, MENU_PAGE.w / 2, L.dayLine.y + 22 + i * 32));
    hr(M + 300, R - 300, L.day.y + L.day.h - 12, C.rule, 1.5);
    g.restore();
    // two recipes, one name: two short columns under the day's dish
    g.save(); g.globalAlpha = s.day;
    caps(text.recipes.label, T.label, MENU_PAGE.w / 2, L.recipesLabel.y + 20, 'center', C.accent, 4);
    g.strokeStyle = C.rule; g.lineWidth = 1.5; g.beginPath(); g.moveTo(MENU_PAGE.w / 2, L.recipeCols[0].head.y); g.lineTo(MENU_PAGE.w / 2, L.recipeCols[0].list.y + 2 * T.recipeLead - 8); g.stroke();
    text.recipes.cols.forEach((col, i) => {
      const cr = L.recipeCols[i]; g.textAlign = 'left';
      g.fillStyle = C.ink; g.font = `600 ${T.recipeHead}px ${F.title}`; g.fillText(col.head, cr.head.x + (i ? 14 : 0), cr.head.y + 22);
      g.fillStyle = C.soft; g.font = ital(T.recipe);
      wrapText(col.list, cr.list.w - 14, T.recipe, (x) => g.measureText(x).width).slice(0, L.recipeListMaxLines).forEach((ln, j) => g.fillText(ln, cr.list.x + (i ? 14 : 0), cr.list.y + 18 + j * T.recipeLead));
    });
    g.font = ital(T.footer - 2); g.fillStyle = C.soft; g.textAlign = 'center'; g.fillText(text.recipes.note, MENU_PAGE.w / 2, L.recipesNote.y + 16);
    g.restore();
    // the other dishes' head: small capitals between two short rules
    g.save(); g.globalAlpha = s.day;
    g.font = `600 ${T.label + 2}px ${F.caps}`; (g as unknown as { letterSpacing: string }).letterSpacing = '4px';
    const lw = g.measureText(text.sidesLabel.toUpperCase()).width; (g as unknown as { letterSpacing: string }).letterSpacing = '0px';
    caps(text.sidesLabel, T.label + 2, MENU_PAGE.w / 2, L.sidesHead.y + 28, 'center', C.ink, 4);
    hr(M, MENU_PAGE.w / 2 - lw / 2 - 22, L.sidesHead.y + 20, C.rule, 1.5); hr(MENU_PAGE.w / 2 + lw / 2 + 22, R, L.sidesHead.y + 20, C.rule, 1.5);
    g.restore();
    // the dishes
    L.rows.forEach((row, i) => {
      const a = s.rows[i]; if (a <= 0.002) return;
      const d = SIDE_DISHES[i], ph = photos[i], dy = (1 - a) * 8;
      g.save(); g.globalAlpha = a; g.translate(0, dy);
      const { cx, cy, r } = row.photo;
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
      if (ph.ok && ph.img.naturalWidth) { const n = Math.min(ph.img.naturalWidth, ph.img.naturalHeight), sx = (ph.img.naturalWidth - n) / 2, sy = (ph.img.naturalHeight - n) / 2; g.drawImage(ph.img, sx, sy, n, n, cx - r, cy - r, 2 * r, 2 * r); }
      else { g.fillStyle = C.rule; g.fillRect(cx - r, cy - r, 2 * r, 2 * r); }
      g.restore();
      g.strokeStyle = C.ink; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = C.rule; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, r + 5, 0, Math.PI * 2); g.stroke();
      // name, leader, Hungarian name
      const base0 = row.name.y + 26, hu = d.hu && d.hu !== d.ro ? d.hu : null;
      let px: number = T.dish; g.font = `600 ${px}px ${F.title}`;
      while (g.measureText(d.ro).width > row.name.w && px > 18) { px -= 1; g.font = `600 ${px}px ${F.title}`; }
      g.fillStyle = C.ink; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(d.ro, row.name.x, base0);
      const x0 = row.name.x + g.measureText(d.ro).width + 12;
      let x1 = row.limit.x + row.limit.w;
      if (hu) { g.font = ital(T.hu); const hw = Math.min(g.measureText(hu).width, row.hu.w); g.fillStyle = C.soft; g.textAlign = 'right'; g.fillText(hu, row.limit.x + row.limit.w, base0); x1 = row.limit.x + row.limit.w - hw - 12; }
      g.fillStyle = C.rule; for (let x = x0; x < x1; x += 9) { g.beginPath(); g.arc(x, base0 - 5, 1.5, 0, Math.PI * 2); g.fill(); }
      g.font = ital(T.limit); g.fillStyle = C.soft; g.textAlign = 'left';
      wrapText(text.limit[d.id], row.limit.w, T.limit, (x) => g.measureText(x).width).slice(0, row.limitMaxLines).forEach((ln, j) => g.fillText(ln, row.limit.x, row.limit.y + 16 + j * T.limitLead));
      g.restore();
    });
    // footer
    hr(M + 120, R - 120, L.footerRule, C.rule, 1.5);
    g.font = ital(T.footer + 2); g.fillStyle = C.soft; g.textAlign = 'center'; g.fillText(text.footer, MENU_PAGE.w / 2, L.footer.y + 24);
    tex.needsUpdate = true;
  }

  // geometry: a sheet arched slightly (the middle above its edges, across its width)
  const geo = new THREE.PlaneGeometry(W, H, 32, 4), arch = (opts.arch ?? 0.012) * W, pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const u = (2 * pos.getX(i)) / W; pos.setZ(i, arch * (1 - u * u)); }
  geo.computeVertexNormals();
  const root = new THREE.Group(); root.name = 'menu-card'; root.visible = false; group.add(root);
  const faceMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, side: THREE.FrontSide, depthWrite: true });
  const backMat = new THREE.MeshBasicMaterial({ color: '#EDE3CC', transparent: true, toneMapped: false, side: THREE.BackSide });
  const mesh = new THREE.Mesh(geo, faceMat); mesh.position.z = 0.0015 * W; mesh.renderOrder = 2; mesh.name = 'menu-card-face';
  const back = new THREE.Mesh(geo, backMat); back.position.z = 0.0015 * W; back.renderOrder = 2;
  const stex = shadowTexture(), sgeo = new THREE.PlaneGeometry(W * 1.6, H * 1.6);
  const smat = new THREE.MeshBasicMaterial({ map: stex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const shadow = new THREE.Mesh(sgeo, smat); shadow.position.set(0.012 * W, -0.014 * W, 0.0004 * W); shadow.renderOrder = 1;
  root.add(shadow, back, mesh);

  return {
    mesh, root, height: H,
    update(t: number) {
      const s = menuState(t, timing), on = s.card > 0.001;
      root.visible = on; if (!on) return;
      faceMat.opacity = s.card; backMat.opacity = s.card; smat.opacity = 0.32 * s.card;
      const q = (a: number) => Math.round(a * 40);
      const key = `${q(s.day)}|${s.rows.map(q).join(',')}|${photos.map((p) => (p.ok ? 1 : 0)).join('')}`;
      if (dirty || key !== lastKey) { draw(t); dirty = false; lastKey = key; }
    },
    dispose() {
      disposed = true; group.remove(root);
      [geo, sgeo, tex, stex, faceMat, backMat, smat].forEach((o) => o.dispose());
      photos.forEach((p) => { p.img.onload = null; });
    },
  };
}
