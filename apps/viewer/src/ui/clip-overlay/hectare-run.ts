import { type Step } from './step-at-time';
import { type Manifest } from '@orizont3d/data/manifest';
import { HECTARE_RISE, type HectareRiseLook } from '../../core/hectare-rise-look';
import { modules } from '../../core/modules';
import { epochHectares, groupEpochs, riseSchedule } from '../../core/hectare-rise';
import { type Story } from '../../core/stories';
import { type Lang } from '../../core/types';
import { densityScale, reliefScale, runScale } from '../../core/time-scale';
import { fxOf } from '../../core/fx';
import { resolveTheme } from '../../core/config';
import { DENSITY_RELIEF, type DensityReliefLook } from '../../core/density-relief';
import { boardScale, hexBoardLook } from '../../core/hex-board';


/** A step's run of rising hectares (its look over the defaults, its schedule on the manifest's built hectares by
 *  epoch, as the map times it: map/hectare-rise.ts), null where the step shows none. */
const hectareRuns = new WeakMap<Step, { manifest: Manifest | null; run: ReturnType<typeof makeRun> }>();
const makeRun = (own: Partial<HectareRiseLook>, manifest: Manifest | null) => {
  const grower = modules.crestere, look = { ...HECTARE_RISE, ...own };
  // The epochs as the look's groups (one wave a class), the counter showing the group's range.
  const g = groupEpochs(grower?.epochs?.values ?? [], epochHectares(manifest?.growth?.series?.find((x) => x.id === 'built_ha_by_epoch')), look.groups);
  return { look, epochs: g.epochs, note: grower?.epochs?.note, schedule: riseSchedule(look, g.epochs, g.ha) };
};
/** The scales line of a step `u` seconds in: the run's "1 s ≈ N years", the relief's "relief ×1.5". */
export function clipScale(f: { story: Story; manifest: Manifest | null }, step: Step | undefined, u: number, lang: Lang, reliefOnly = false): string | null {
  if (!step) return null;
  const run = hectareRun(step, f.manifest);
  const a = run && !reliefOnly ? runScale(run.schedule, run.look, u, lang) : null;
  const terrain = (step.modules ?? f.story.modules).map((id) => modules[id]?.terrain).find((x) => typeof x === 'number' && x > 0);
  const own = (step.fx as { terrain?: { exaggeration?: number } } | undefined)?.terrain?.exaggeration;
  const k = own ?? fxOf(resolveTheme(f.story.theme)).terrain.exaggeration;
  const b = terrain && k > 0 ? reliefScale(terrain * k, lang) : null;
  // The density relief's own scale (its height for the densest point's places per km²).
  const dr = (step.fx as { densityRelief?: Partial<DensityReliefLook> } | undefined)?.densityRelief;
  const c = dr?.enabled && !reliefOnly ? densityScale((f.manifest as { density?: { stats?: { max_per_km2?: number } } } | null)?.density?.stats?.max_per_km2, dr.height ?? DENSITY_RELIEF.height, lang) : null;
  // The hex board's own exaggeration (its prisms are not the map's 3D terrain).
  const d = (step.fx as { hexBoard?: { enabled?: boolean } } | undefined)?.hexBoard?.enabled ? boardScale(hexBoardLook(step.fx), lang) : null;
  return [a, b, c, d].filter(Boolean).join('  ') || null;
}
export function hectareRun(step: Step | undefined, manifest: Manifest | null) {
  const own = (step?.fx as { hectareRise?: Partial<HectareRiseLook> } | undefined)?.hectareRise;
  if (!step || !own?.enabled || !modules.crestere?.epochs) return null;
  const memo = hectareRuns.get(step);
  if (memo && memo.manifest === manifest) return memo.run;
  const run = makeRun(own, manifest);
  hectareRuns.set(step, { manifest, run });
  return run;
}
