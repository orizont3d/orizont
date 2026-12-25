// Cluster rings: one image per mix of kinds, named by the mix so the map asks for it by name and it is drawn once.
// The name carries the colours and the shares in twentieths: od-donut:<bg>:<hex>=<q>...
export const DONUT_PREFIX = 'od-donut:';
const STEPS = 20;

/** A colour as plain hex for the image name: #rgb, #rrggbb or rgb()/rgba() (the alpha is left out: the ring draws
 *  its disc nearly opaque so the count stays readable). Unknown forms fall back to black. */
export function nameHex(c: string): string {
  const s = c.trim().toLowerCase();
  if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/.test(s)) return s.slice(1);
  if (/^#[0-9a-f]{8}$/.test(s)) return s.slice(1, 7);
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(s);
  if (m) return m.slice(1, 4).map((v) => Math.min(255, Number(v)).toString(16).padStart(2, '0')).join('');
  return '000000';
}
const hex = nameHex;

/** The MapLibre expression naming a cluster's ring: each kind's share of the cluster, rounded to 5%. */
export function donutImageExpr(bg: string, kinds: { field: string; color: string }[]): unknown[] {
  const total = ['max', 1, ['+', ...kinds.map((k) => ['coalesce', ['get', k.field], 0])]];
  return ['concat', DONUT_PREFIX, hex(bg), ...kinds.flatMap((k) => [':', hex(k.color), '=', ['to-string', ['round', ['*', STEPS, ['/', ['coalesce', ['get', k.field], 0], total]]]]])];
}

export interface Donut { bg: string; parts: { color: string; share: number }[] }

/** The ring an image name stands for (null = not a ring name, or a broken one). */
export function parseDonut(id: string): Donut | null {
  if (!id.startsWith(DONUT_PREFIX)) return null;
  const [bg, ...rest] = id.slice(DONUT_PREFIX.length).split(':');
  if (!/^[0-9a-f]{3,8}$/.test(bg)) return null;
  const parts: Donut['parts'] = [];
  for (const r of rest) {
    const m = /^([0-9a-f]{3,8})=(\d+)$/.exec(r);
    if (!m) return null;
    const q = Number(m[2]);
    if (q > 0) parts.push({ color: `#${m[1]}`, share: q / STEPS });
  }
  return { bg: `#${bg}`, parts };
}

/** The arcs of the ring, clockwise from 12 o'clock, in radians; shares are renormalised so rounding never leaves a gap. */
export function donutArcs(d: Donut): { color: string; from: number; to: number }[] {
  const sum = d.parts.reduce((a, p) => a + p.share, 0);
  if (!sum) return [];
  let at = -Math.PI / 2;
  return d.parts.map((p) => {
    const from = at;
    at += (2 * Math.PI * p.share) / sum;
    return { color: p.color, from, to: at };
  });
}
