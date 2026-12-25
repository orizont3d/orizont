import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { type OdModule } from '../../core/module';
import { places } from '../../core/config';
import { vectorSource } from '../streets';
import { fxOf } from '../../core/fx';

// The latest props of a map, for the lazy layers (set in the component).
export const latestOf = new WeakMap<MLMap, { place: Place; time?: string; theme?: Theme; modules: OdModule[]; variant?: Record<string, string> }>();
export const latest = (m: MLMap) => latestOf.get(m) ?? { place: places[Object.keys(places)[0]], time: undefined, theme: undefined, modules: [] as OdModule[], variant: undefined };

/** The effects drawn on the basemap's roads (traffic, street lamps), if the theme asks for any. */
export function roadEffects(theme: Theme, m: MLMap) {
  const fx = theme.effects ?? [];
  // A story can switch the theme's traffic off or on (fx.traffic 'off' / 'on'; 'theme' as the theme says).
  const tm = fxOf(theme).traffic;
  const lm = fxOf(theme).roadLamps;
  const traffic = tm === 'on' || (tm !== 'off' && fx.includes('traffic')), lamps = lm === 'on' || (lm !== 'off' && fx.includes('lamps'));
  const source = traffic || lamps ? vectorSource(m) : undefined;
  return source ? { source, traffic, lamps } : undefined;
}
