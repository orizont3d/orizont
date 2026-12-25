// ONE wind effect: fx.windFlow. Applied in core/fx.ts fxOf, over the theme's own fx only (the defaults never trigger
// it). What a look names under fx.windFlow itself always wins over the alias.
//
// The mapping (exact where the meaning is the same, documented where it is converted, dropped where it has none):
//   enabled -> enabled
//   count   -> maxParticles, clamped to [200, WIND_FLOW_MAX] (the family's own range)
//   size    -> width (px)
//   color   -> color (an empty string keeps windFlow's: the theme's neutral ink)
//   fade    -> trail: a per-frame persistence p at 60 frames per second keeps a trail of 1 / (60 x -ln p) seconds
//              (the e-folding time), clamped to the family's [0.05, 3]
//   speedUp -> dropped: windFlow's speed is the replay of real hours (secondsPerDay) and pixels per km/h (speed),
//              not a multiplier; a value is never invented for it.
import { WIND_FLOW_MAX, type WindFlowLook } from '../wind-flow';

export interface WindParticlesLook { enabled: boolean; count: number; speedUp: number; fade: number; size: number; color: string }

export const WIND_ALIAS_DROPPED = ['speedUp'] as const;
export const WIND_ALIAS_FPS = 60;

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** The fx.windFlow values an fx.windParticles object stands for (only the keys it names). */
export function windParticlesAsWindFlow(p: Partial<WindParticlesLook> | null | undefined): Partial<WindFlowLook> {
  const out: Partial<WindFlowLook> = {};
  if (!isObject(p)) return out;
  if (typeof p.enabled === 'boolean') out.enabled = p.enabled;
  if (finite(p.count)) out.maxParticles = Math.round(clamp(p.count, 200, WIND_FLOW_MAX));
  if (finite(p.size) && p.size > 0) out.width = p.size;
  if (typeof p.color === 'string' && p.color.trim()) out.color = p.color.trim();
  if (finite(p.fade) && p.fade > 0 && p.fade < 1) out.trail = clamp(1 / (WIND_ALIAS_FPS * -Math.log(p.fade)), 0.05, 3);
  return out;
}

/** The merged fx with the alias applied: `over` is the theme's (or step's) own fx. Without fx.windParticles in it the
 *  same object comes back, so every existing look is untouched. */
export function withWindAlias<T extends { windFlow: WindFlowLook }>(v: T, over: unknown): T {
  if (!isObject(over) || !isObject(over.windParticles)) return v;
  const mapped = windParticlesAsWindFlow(over.windParticles as Partial<WindParticlesLook>);
  const named = isObject(over.windFlow) ? over.windFlow : {};
  const add = Object.fromEntries(Object.entries(mapped).filter(([k]) => !(k in named)));
  if (!Object.keys(add).length) return v;
  return { ...v, windFlow: { ...v.windFlow, ...add } };
}
