// What a number IS. A station reading is an observation, the 1 km grid is a model fitted to stations, a warning
// is an official forecast statement; every weather row and card says which. Pure.
import type { Lang } from '@orizont3d/viewer/core/types';

export type WeatherKind = 'observation' | 'model' | 'official warning';

export const KIND_LABEL: Record<WeatherKind, Record<Lang, string>> = {
  observation: { ro: 'observație', en: 'observation' },
  model: { ro: 'model', en: 'model' },
  'official warning': { ro: 'avertizare oficială', en: 'official warning' },
};

export const KIND_SOURCE: Record<WeatherKind, Record<Lang, string>> = {
  observation: { ro: 'stație ANM, măsurat', en: 'ANM station, measured' },
  model: { ro: 'grila ANM de 1 km, model ajustat pe stații, nu măsurat în celulă', en: 'ANM 1 km grid, a model fitted to stations, not measured in the cell' },
  'official warning': { ro: 'ANM, avertizare în vigoare', en: 'ANM, warning in force' },
};

export const isKind = (v: unknown): v is WeatherKind => v === 'observation' || v === 'model' || v === 'official warning';

/** "observation" / "model" for a feature's `kind`; anything unknown is said as such, never guessed. */
export function kindLabel(kind: unknown, lang: Lang): string {
  return isKind(kind) ? KIND_LABEL[kind][lang] : lang === 'ro' ? 'sursa necunoscută' : 'unknown source';
}

/** The line under a number: "observation: ANM station, measured". */
export function provenance(kind: unknown, lang: Lang): string {
  return isKind(kind) ? `${KIND_LABEL[kind][lang]}: ${KIND_SOURCE[kind][lang]}` : kindLabel(kind, lang);
}

export const ATTRIBUTION = 'Weather: ANM, Meteo Romania Date deschise, CC BY 4.0';
