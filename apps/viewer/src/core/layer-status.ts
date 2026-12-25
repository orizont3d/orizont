// What a layer is, said in its own switch: Official / Modeled / Drawn. A layer that declares a status against its
// own `simulation` (official or drawn, yet a model) gets no label and is listed as a conflict.
import type { Lang } from './types';
import type { OdModule } from './module';

export type LayerStatus = NonNullable<OdModule['status']>;

export const STATUS_LABEL: Record<Lang, Record<LayerStatus, string>> = {
  en: { official: 'Official', modeled: 'Modeled', drawn: 'Drawn' },
  ro: { official: 'Oficial', modeled: 'Modelat', drawn: 'Desenat' },
};

/** The flag of the link that shows the labels (`?f=statut-strat`), outside the public build only. */
export const STATUS_FLAG = 'statut-strat';

type Meta = Pick<OdModule, 'status' | 'simulation'>;

/** The layer's status, or null when its metadata does not say (or says two things). */
export function layerStatus(mod: Meta): LayerStatus | null {
  if (mod.status) return mod.simulation && mod.status !== 'modeled' ? null : mod.status;
  return mod.simulation ? 'modeled' : null;
}

/** The layers without a label, with why: nothing declared, or a status against the layer's own `simulation`. */
export function unlabeled(mods: readonly (Meta & { id: string })[]): { id: string; why: 'undeclared' | 'conflict' }[] {
  return mods.filter((m) => layerStatus(m) === null).map((m) => ({ id: m.id, why: m.status ? 'conflict' as const : 'undeclared' as const }));
}
