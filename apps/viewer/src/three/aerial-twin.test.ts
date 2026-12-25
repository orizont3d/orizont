// The GLSL of the aerial haze (three/aerial.ts AERIAL_GLSL) RUN, not just read: a small interpreter for the subset
// it is written in (float / vec3 / vec4, + - * /, comparisons,?:, swizzles.x.y.z.w, if-return, and the built-ins it
// calls), fed the same uniforms as the TS twins (core/volumes.ts aerialTint / aerialThrough), on five points round a
// low sun. The two must give the same number. No browser, no GPU: the shader text itself.
import { describe, expect, it } from 'vitest';
import { AERIAL_GLSL } from './aerial';
import { AERIAL, aerialThrough, aerialTint, type AerialTintUniforms, type V3 } from '../core/volumes';
import { sunLocal } from '../core/ink';

type Val = number | number[];
type Fn = { params: string[]; body: string };

// ---- the interpreter ------------------------------------------------------------------------------------------------
const tokenize = (src: string) => src.match(/\d+\.\d*(?:e[-+]?\d+)?|\.\d+|\d+(?:e[-+]?\d+)?|[A-Za-z_]\w*|<=|>=|==|!=|&&|\|\||[-+*/(),.?:<>=;{}!]/g) ?? [];
const map2 = (a: Val, b: Val, f: (x: number, y: number) => number): Val => {
  if (typeof a === 'number' && typeof b === 'number') return f(a, b);
  const n = Array.isArray(a) ? a.length : (b as number[]).length;
  return Array.from({ length: n }, (_, i) => f(Array.isArray(a) ? a[i] : a, Array.isArray(b) ? b[i] : b));
};
const map1 = (a: Val, f: (x: number) => number): Val => (Array.isArray(a) ? a.map(f) : f(a));
const num = (v: Val) => { if (typeof v !== 'number') throw new Error('a vector where a float is needed'); return v; };
const BUILTIN: Record<string, (...a: Val[]) => Val> = {
  float: (a) => a, vec3: (...a) => (a.length === 1 ? [num(a[0]), num(a[0]), num(a[0])] : a.flatMap((x) => (Array.isArray(x) ? x : [x])).slice(0, 3)),
  max: (a, b) => map2(a, b, Math.max), min: (a, b) => map2(a, b, Math.min), abs: (a) => map1(a, Math.abs), exp: (a) => map1(a, Math.exp),
  pow: (a, b) => map2(a, b, Math.pow), clamp: (a, lo, hi) => map2(map2(a, lo, Math.max), hi, Math.min),
  length: (a) => Math.hypot(...(a as number[])), dot: (a, b) => (a as number[]).reduce((s, v, i) => s + v * (b as number[])[i], 0),
  mix: (a, b, t) => map2(a, map2(map2(b, a, (x, y) => x - y), t, (x, y) => x * y), (x, y) => x + y),
};
const SW: Record<string, number> = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3 };

function functionsOf(src: string): Record<string, Fn> {
  const out: Record<string, Fn> = {};
  const clean = src.replace(/\/\/[^\n]*/g, '').replace(/\\`/g, '`');
  for (const m of clean.matchAll(/\b(?:float|vec3|vec4)\s+(\w+)\s*\(([^)]*)\)\s*\{/g)) {
    let depth = 1, i = m.index! + m[0].length;
    const start = i;
    while (depth) { if (clean[i] === '{') depth++; else if (clean[i] === '}') depth--; i++; }
    out[m[1]] = { params: m[2].split(',').map((p) => p.trim().split(/\s+/).pop()!).filter(Boolean), body: clean.slice(start, i - 1) };
  }
  return out;
}

class Run {
  private fns: Record<string, Fn>;
  private globals: Record<string, Val>;
  constructor(fns: Record<string, Fn>, globals: Record<string, Val>) { this.fns = fns; this.globals = globals; }
  call(name: string, args: Val[]): Val {
    if (BUILTIN[name]) return BUILTIN[name](...args);
    const f = this.fns[name];
    if (!f) throw new Error(`no function ${name}`);
    const scope: Record<string, Val> = { ...this.globals };
    f.params.forEach((p, i) => { scope[p] = args[i]; });
    // statements: `type a = e, b = e;`, `if (e) return e;`, `return e;`
    for (const st of f.body.split(';').map((x) => x.trim()).filter(Boolean)) {
      const ret = /^(?:if\s*\(([\s\S]*)\)\s*)?return\s+([\s\S]*)$/.exec(st);
      if (ret) {
        if (ret[1] !== undefined && !this.expr(this.ifCond(st), scope)) continue;
        return this.expr(ret[1] !== undefined ? this.ifBody(st) : ret[2], scope);
      }
      const decl = /^(?:float|vec3|vec4)\s+([\s\S]*)$/.exec(st);
      if (!decl) throw new Error(`statement not understood: ${st}`);
      for (const part of splitTop(decl[1], ',')) { const [n, ...e] = part.split('='); scope[n.trim()] = this.expr(e.join('='), scope); }
    }
    throw new Error(`${name} returned nothing`);
  }
  // `if (cond) return e` with nested parentheses in cond
  private ifCond(st: string) { const i = st.indexOf('('); let d = 0, j = i; do { if (st[j] === '(') d++; else if (st[j] === ')') d--; j++; } while (d); return st.slice(i + 1, j - 1); }
  private ifBody(st: string) { const i = st.indexOf('('); let d = 0, j = i; do { if (st[j] === '(') d++; else if (st[j] === ')') d--; j++; } while (d); return st.slice(j).replace(/^\s*return\s+/, ''); }
  expr(src: string, scope: Record<string, Val>): Val {
    const t = tokenize(src);
    let p = 0;
    const peek = () => t[p], next = () => t[p++];
    const ternary = (): Val => { const c = binary(0); if (peek() !== '?') return c; next(); const a = ternary(); next(); const b = ternary(); return num(c) ? a : b; };
    const PREC: Record<string, number> = { '||': 1, '&&': 2, '<': 3, '>': 3, '<=': 3, '>=': 3, '==': 3, '!=': 3, '+': 4, '-': 4, '*': 5, '/': 5 };
    const OPS: Record<string, (a: number, b: number) => number> = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b,
      '<': (a, b) => +(a < b), '>': (a, b) => +(a > b), '<=': (a, b) => +(a <= b), '>=': (a, b) => +(a >= b), '==': (a, b) => +(a === b), '!=': (a, b) => +(a !== b), '&&': (a, b) => +(!!a && !!b), '||': (a, b) => +(!!a || !!b) };
    const binary = (min: number): Val => {
      let l = unary();
      while (PREC[peek()] !== undefined && PREC[peek()] > min) { const op = next(); const r = binary(PREC[op]); l = map2(l, r, OPS[op]); }
      return l;
    };
    const unary = (): Val => (peek() === '-' ? (next(), map1(unary(), (x) => -x)) : postfix(primary()));
    const postfix = (v: Val): Val => {
      while (peek() === '.') { next(); const s = next(); const idx = [...s].map((ch) => SW[ch]); v = idx.length === 1 ? (v as number[])[idx[0]] : idx.map((i) => (v as number[])[i]); }
      return v;
    };
    const primary = (): Val => {
      const tok = next();
      if (tok === '(') { const v = ternary(); next(); return v; }
      if (/^[\d.]/.test(tok)) return parseFloat(tok);
      if (peek() === '(') {
        next(); const args: Val[] = [];
        while (peek() !== ')') { args.push(ternary()); if (peek() === ',') next(); }
        next(); return this.call(tok, args);
      }
      if (!(tok in scope)) throw new Error(`unknown name ${tok}`);
      return scope[tok];
    };
    const v = ternary();
    if (p !== t.length) throw new Error(`left over in "${src}": ${t.slice(p).join(' ')}`);
    return v;
  }
}
function splitTop(s: string, sep: string) { const out: string[] = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === sep && !d) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; }

// ---- the five points ------------------------------------------------------------------------------------------------
const sunAz = 232, sunAlt = 3;
const tint: AerialTintUniforms = { sun: sunLocal(sunAz, sunAlt) as V3, warm: [1, 0.86, 0.66], cool: [0.58, 0.65, 0.74], look: [0.7, 6, 0.45, 1] };
const look = { ...AERIAL, enabled: true, density: 0.14, height: 1500, strength: 1 };
const eye: V3 = [0, 0, 420], fog: V3 = [0.86, 0.88, 0.87], wall: V3 = [0.62, 0.55, 0.48];
const toward = (deg: number, dist: number, z: number): V3 => { const a = (deg * Math.PI) / 180; return [Math.sin(a) * dist, Math.cos(a) * dist, z]; };
const POINTS: [string, V3][] = [
  ['straight at the sun, 6 km', toward(sunAz, 6000, 20)],
  ['30 degrees off the sun, 3 km', toward(sunAz + 30, 3000, 60)],
  ['across the sun, 4 km', toward(sunAz + 90, 4000, 0)],
  ['away from the sun, 8 km', toward(sunAz + 180, 8000, 15)],
  ['near, under the camera', [5, -3, 0]],
];
const globals = (u: AerialTintUniforms): Record<string, Val> => ({
  uEye: [...eye], uFogColor: [...fog], uFogDensity: look.density / 1000, uFogHeight: Math.max(1, look.height), uFogStrength: look.strength,
  uFogSun: [...u.sun], uFogWarm: [...u.warm], uFogCool: [...u.cool], uFogSunLook: [...u.look],
});

describe('the aerial haze: the GLSL and its TS twins give the same number', () => {
  const fns = functionsOf(AERIAL_GLSL);
  it('the shader has the four functions, the tint shared by the fog colour and the realism haze', () => {
    expect(Object.keys(fns).sort()).toEqual(['aerial', 'aerialColor', 'aerialMix', 'aerialTint']);
    expect(fns.aerialColor.body).toContain('aerialTint(uFogColor, world)');
  });
  for (const [name, world] of POINTS) {
    it(`${name}: aerialTint and aerial(c, world)`, () => {
      const run = new Run(fns, globals(tint));
      const g = run.call('aerialTint', [[...fog], [...world]]) as number[], ts = aerialTint(fog, world, eye, tint);
      for (let k = 0; k < 3; k++) expect(g[k]).toBeCloseTo(ts[k], 12);
      const ga = run.call('aerial', [[...wall], [...world]]) as number[], ta = aerialThrough(wall, world, eye, look, fog, tint);
      for (let k = 0; k < 3; k++) expect(ga[k]).toBeCloseTo(ta[k], 12);
    });
  }
  it('the look off (strength 0): the fog colour itself, to the bit, at every point (the published themes)', () => {
    const off = { ...tint, look: [0, 6, 0.45, 1] as [number, number, number, number] };
    const run = new Run(fns, globals(off));
    for (const [, world] of POINTS) {
      expect(run.call('aerialTint', [[...fog], [...world]])).toEqual([...fog]);
      expect(aerialTint(fog, world, eye, off)).toEqual(fog);
    }
  });
  it('warmer toward the sun than away from it (red over blue), in both', () => {
    const run = new Run(fns, globals(tint));
    const at = run.call('aerialTint', [[...fog], POINTS[0][1]]) as number[], away = run.call('aerialTint', [[...fog], POINTS[3][1]]) as number[];
    expect(at[0] - at[2]).toBeGreaterThan(away[0] - away[2]);
  });
});
