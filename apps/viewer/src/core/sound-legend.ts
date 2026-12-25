// ONE legend for the
// whole clip, always in the same place (bottom left, above the credits), changed with the layer, with a fade. What a
// step's legend says comes from its fx.soundLegend { kind, mark? }; the sweep's marker comes from the sound frame.
// Pure: ui/sound-legend-draw.ts draws it on the frame, the app's layer panel shows the same words (SOUND_LEGEND_TEXT).
import type { Lang } from './types';
import type { Story } from './stories';
import { VOLUME_STOPS } from './noise-volume';

export type SoundLegendKind = 'estimate' | 'cloud' | 'quiet' | 'split' | 'agree' | 'official' | 'grid' | 'roofs';
export interface SoundLegendFrame { kind: SoundLegendKind; alpha: number; mark?: number | null; /** The agreement's categories on the map so far (the rest dimmed in the legend). */ shown?: number }

/** How long a legend takes to come in or go (s). */
export const LEGEND_FADE = 0.4;

const kindOf = (st: Story['steps'][number] | undefined): { kind: SoundLegendKind; mark?: number } | null => {
  const l = (st?.fx as { soundLegend?: { kind?: SoundLegendKind; mark?: number } } | undefined)?.soundLegend;
  return l?.kind ? { kind: l.kind, mark: l.mark } : null;
};

/** The legend at clip second `t`: the step's own, faded in over LEGEND_FADE when it differs from the step before
 *  and out over the last LEGEND_FADE when the next differs (the same legend on two steps stays, no blink). */
export function soundLegendAt(s: Pick<Story, 'steps'>, t: number, reduced = false): SoundLegendFrame | null {
  let start = 0;
  for (let i = 0; i < s.steps.length; i++) {
    const st = s.steps[i];
    if (t < start + st.duration || i === s.steps.length - 1) {
      const me = kindOf(st);
      if (!me) return null;
      const u = Math.max(0, t - start), prev = kindOf(s.steps[i - 1]), next = kindOf(s.steps[i + 1]);
      const fadeIn = prev?.kind === me.kind || reduced ? 1 : Math.min(1, u / LEGEND_FADE);
      const fadeOut = next?.kind === me.kind || reduced ? 1 : Math.min(1, Math.max(0, (st.duration - u) / LEGEND_FADE));
      return { kind: me.kind, alpha: Math.min(fadeIn, fadeOut), mark: me.mark ?? null };
    }
    start += st.duration;
  }
  return null;
}

/** The legends' words, in both languages (the clip and the app's layer panel say the same). */
export const SOUND_LEGEND_TEXT = {
  en: {
    estimate: 'Estimated by road class (dB)', rail: 'Railway: same scale, counted apart',
    cloud: 'Cloud: color and height from the estimate (dB)', cloud2: 'shapes decorative · illustrative night profile',
    quiet: 'Streets below 53 dB (estimate)',
    ours: 'Our estimate', official: 'Official model, night (Ln)', splitNote: 'Different indicators: compare by color band, not dB by dB',
    officialDay: 'Official model, 24-hour indicator (Lzsn)', officialDayTag: 'Official model (Lzsn, 24 h)',
    agree: 'Is it quiet? Two maps, by category', agreeVs: 'vs official Lzsn, 24 h',
    grid: 'Power lines (OpenStreetMap)', kindLine: 'line', kindCable: 'cable', kindMinor: 'minor line', pulses: 'Pulses: direction, illustrative', roofs: 'Large or flat roofs (0.05 ha or more, or flat)',
  },
  ro: {
    estimate: 'Estimat după clasa drumului (dB)', rail: 'Calea ferată: aceeași scară, numărată separat',
    cloud: 'Norul: culoarea și înălțimea din estimare (dB)', cloud2: 'forme decorative · profil de noapte ilustrativ',
    quiet: 'Străzi sub 53 dB (estimare)',
    ours: 'Estimarea noastră', official: 'Model oficial, noapte (Ln)', splitNote: 'Indicatori diferiți: se compară pe benzi de culoare, nu dB cu dB',
    officialDay: 'Model oficial, indicator pe 24 de ore (Lzsn)', officialDayTag: 'Model oficial (Lzsn, 24 h)',
    agree: 'E liniște? Două hărți, pe categorii', agreeVs: 'față de oficial Lzsn, 24 h',
    grid: 'Linii electrice (OpenStreetMap)', kindLine: 'linie', kindCable: 'cablu', kindMinor: 'linie minoră', pulses: 'Pulsuri: direcție, ilustrativ', roofs: 'Acoperișuri mari sau plate (0,05 ha sau mai mult, sau plate)',
  },
} satisfies Record<Lang, Record<string, string>>;

/** The estimate's ramp (the streets and the cloud share it) and the two thresholds the story names. */
export const ESTIMATE_RAMP = VOLUME_STOPS;
export const ESTIMATE_MARKS = [53, 70];
/** The official bands (modules/zgomot-oficial): 5 dB each from 50. */
export const OFFICIAL_RAMP: [number, string][] = [[50, '#e8f3c6'], [55, '#c9d94a'], [60, '#f2b134'], [65, '#f26b3a'], [70, '#e5484d'], [75, '#b4186b'], [80, '#5e0b45']];
/** The estimate in the same 5 dB bands as the isophones (the streets, the fog and the wave
 *  share them), under 50 dB a green of its own. */
export const ESTIMATE_BANDS: [number, string][] = [[45, '#4bd1a0'], ...OFFICIAL_RAMP.slice(0, 6)];
/** The band's colour for a level. */
export function bandColour(db: number): string {
  let c = ESTIMATE_BANDS[0][1];
  for (const [d, col] of ESTIMATE_BANDS) if (db >= d) c = col;
  return c;
}
