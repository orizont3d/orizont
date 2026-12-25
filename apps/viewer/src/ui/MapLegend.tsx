// The legend on the map (element 14): the inspected layer's legend card (element 1) in the corner of the map, as
// the screen instrument that captures and presentations keep.
import type { OdModule } from '../core/module';
import { legendSource } from '../core/legend-card';
import type { Lang, Place, Theme } from '../core/types';
import { LegendCard } from './LegendCard';
import { CascadeNote } from './CascadeNote';
import { Swatch } from './Swatch';
import { swatchKind } from './swatch-kind';
import { layerStatus, STATUS_LABEL } from '../core/layer-status';
import { statusShown } from './LayerPanel';

interface Props { mod: OdModule; place: Place; theme: Theme; lang: Lang; variant?: string; extracted?: string | null }

export function MapLegend({ mod, place, theme, lang, variant, extracted }: Props) {
  const layers = mod.layers(theme, variant);
  const named = variant && mod.variants ? (mod.variants.find((v) => v.id === variant)?.label[lang] ?? mod.title[lang]) : mod.title[lang];
  // The layer's status after its name, as in its switch.
  const st = statusShown() ? layerStatus(mod) : null;
  const title = st ? `${named} · ${STATUS_LABEL[lang][st]}` : named;
  return (
    <LegendCard id="map-legend" className="map-legend panel" title={title} lang={lang} gradient={mod.gradient?.(theme) ?? undefined}
      source={legendSource(mod.credits(place).map((k) => place.credits[k]), extracted)}>
      <ul className="legend">
        {mod.legend(theme, variant, place).map((l) => <li key={l.color + l.label.en}><Swatch color={l.color} kind={swatchKind(l, layers)} />{l.label[lang]}</li>)}
      </ul>
      <CascadeNote mod={mod} place={place} lang={lang} />
    </LegendCard>
  );
}
