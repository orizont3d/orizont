
/** Path data for an asanoha tile grid: `cols` x `rows` hexagonal-triangle cells of `size` units, each cell's six
 *  spokes from its centre to the corners plus the hexagon outline. Deterministic. */
export function asanohaPath(cols: number, rows: number, size: number): string {
  const w = size * Math.sqrt(3), h = size * 1.5, out: string[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const cx = c * w + (r % 2 ? w / 2 : 0) + w / 2, cy = r * h + size;
    const pts = Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i + Math.PI / 6; return [cx + size * Math.cos(a), cy + size * Math.sin(a)] as const; });
    out.push(`M${pts.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join('L')}Z`);
    for (const p of pts) out.push(`M${cx.toFixed(2)} ${cy.toFixed(2)}L${p[0].toFixed(2)} ${p[1].toFixed(2)}`);
  }
  return out.join('');
}

/** A standalone SVG string with the motif as strokes in `colour` on `ground`, sized to the lattice. */
export function asanohaSvg(cols: number, rows: number, size: number, colour: string, ground: string, strokeWidth = size / 14): string {
  const w = (cols + 0.5) * size * Math.sqrt(3), h = (rows * 1.5 + 0.5) * size;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w.toFixed(2)} ${h.toFixed(2)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}" role="img" aria-label="Geometric pattern"><rect width="100%" height="100%" fill="${ground}"/><path d="${asanohaPath(cols, rows, size)}" fill="none" stroke="${colour}" stroke-width="${strokeWidth.toFixed(2)}" stroke-linejoin="round"/></svg>`;
}

export interface KumikoLook { enabled: boolean; /** Cell radius in px of the repeating tile. */ size: number; color: string; opacity: number }
export const KUMIKO: KumikoLook = { enabled: false, size: 28, color: '#1d2329', opacity: 0.12 };

/** The look from a theme's fx block (`fx.kumiko`, own defaults, off), kept in range. */
export function kumikoOf(fx: unknown): KumikoLook {
  const l = { ...KUMIKO, ...(((fx as { kumiko?: Partial<KumikoLook> } | undefined)?.kumiko) ?? {}) };
  l.size = Math.min(120, Math.max(8, Number(l.size) || KUMIKO.size));
  l.opacity = Math.min(1, Math.max(0, Number(l.opacity)));
  return l;
}
