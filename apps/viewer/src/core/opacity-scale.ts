/** An opacity value times k: a number, an expression, or a zoom curve (its outputs scaled, the curve kept on top). */
export function scaleOpacity(v: unknown, k: number): unknown {
  if (v === undefined || v === null) return k;
  if (typeof v === 'number') return v * k;
  if (Array.isArray(v) && (v[0] === 'interpolate' || v[0] === 'step') && JSON.stringify(v).includes('["zoom"]')) {
    const out = [...v], first = v[0] === 'interpolate' ? 4 : 2;
    for (let i = first; i < out.length; i += 2) out[i] = scaleOpacity(out[i], k);
    return out;
  }
  return ['*', k, v];
}
