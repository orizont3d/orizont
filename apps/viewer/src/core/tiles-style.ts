// A 3D Tiles style (Cesium 3D Tiles Styling Specification, `color.conditions`) evaluated for point tiles. Adapted from
// 3dtilesrenderer-styling-plugin (MIT; third-party code: see THIRD_PARTY.md): the same order (the first condition that holds gives the
// color, `true` the default), the same `${prop}` / `${feature['prop']}` substitution, the same color forms (color('#rrggbb'),
// rgb(), rgba(), #rrggbb). What differs: his plugin colors GLB meshes through EXT_structural_metadata and evaluates with
// `Function`; ours reads the per-point properties of .pnts batch tables, and the conditions are parsed by a small
// evaluator of its own (comparisons, && and ||, numbers, strings, true / false; no code is run), so it works under a strict
// content security policy. Point clouds have millions of points but few distinct property values: the style is evaluated
// once per combination (styleTable) and the shader looks the color up. Pure.

export interface TilesStyle { color?: { conditions?: [string, string][] }; meta?: Record<string, unknown> }
type Props = Record<string, number | string | null | undefined>;

const OPS = ['===', '!==', '==', '!=', '<=', '>=', '<', '>'] as const;

function value(token: string, props: Props): number | string | boolean | null {
  const t = token.trim();
  const p = /^\$\{(?:feature\['([^']+)'\]|([A-Za-z_][A-Za-z0-9_]*))\}$/.exec(t);
  if (p) { const v = props[p[1] ?? p[2]]; return v === undefined ? null : v; }
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  const q = /^'([^']*)'$|^"([^"]*)"$/.exec(t);
  if (q) return q[1] ?? q[2];
  throw new Error(`style: cannot read "${t}"`);
}

function compare(expr: string, props: Props): boolean {
  for (const op of OPS) {
    const i = expr.indexOf(op);
    if (i < 0) continue;
    // a two-char operator must not be read inside a three-char one (=== before ==)
    const a = value(expr.slice(0, i), props), b = value(expr.slice(i + op.length), props);
    // null numeric values count as 0 in comparisons (as in his plugin)
    const x = a === null ? 0 : a, y = b === null ? 0 : b;
    switch (op) {
      case '===': case '==': return x === y;
      case '!==': case '!=': return x !== y;
      case '<=': return x <= y;
      case '>=': return x >= y;
      case '<': return x < y;
      case '>': return x > y;
    }
  }
  const v = value(expr, props);
  return v === true || (typeof v === 'number' && v !== 0);
}

/** A condition (comparisons joined by && and ||, && binding tighter) against a feature's properties. */
export function evaluateCondition(expression: string, props: Props): boolean {
  const e = expression.trim().replace(/^"(.*)"$/, '$1');
  if (e === 'true') return true;
  if (e === 'false') return false;
  return e.split('||').some((or) => or.split('&&').every((and) => compare(and.trim(), props)));
}

/** A style color expression to #rrggbb; null when it is not one of the forms read. */
export function parseColor(expression: string): string | null {
  const e = expression.trim();
  const hex = /color\s*\(\s*['"]#([0-9a-fA-F]{6})['"]\s*(?:,\s*[0-9.]+\s*)?\)/.exec(e) ?? /^#([0-9a-fA-F]{6})$/.exec(e);
  if (hex) return `#${hex[1].toLowerCase()}`;
  const rgb = /^rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*[0-9.]+\s*)?\)$/.exec(e);
  if (rgb) return `#${[rgb[1], rgb[2], rgb[3]].map((v) => Math.min(255, Number(v)).toString(16).padStart(2, '0')).join('')}`;
  return null;
}

/** The color of one feature: the first condition that holds; white when none does (his plugin's default). */
export function styleColor(style: TilesStyle, props: Props): string {
  for (const [cond, col] of style.color?.conditions ?? []) if (evaluateCondition(cond, props)) return parseColor(col) ?? '#ffffff';
  return '#ffffff';
}

/** The style evaluated for every combination of two small integer properties (rows of `a`, columns of `b`): the table
 *  the point shader reads (index = a x b.length + b's index). */
export function styleTable(style: TilesStyle, a: { name: string; values: number[] }, b: { name: string; values: number[] }): string[] {
  const out: string[] = [];
  for (const va of a.values) for (const vb of b.values) out.push(styleColor(style, { [a.name]: va, [b.name]: vb }));
  return out;
}
