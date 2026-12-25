// Under a legend (the map's and the sheet's), what a layer drawn from a global set is: its step, the source with
// licence and level, "modeled" where it is a model, and the exact credit (data/_global/manifest.json). Nothing for a
// place with its own data, so the legend there is as before.
import type { OdModule } from '../core/module';
import type { Lang, Place } from '../core/types';
import { cascadeNotes } from '../core/layer-cascade/global-sources';
import { text } from '../i18n';

export function CascadeNote({ mod, place, lang }: { mod: OdModule; place: Place; lang: Lang }) {
  const notes = cascadeNotes([...mod.requires, ...(mod.optional ?? [])], place, lang);
  if (!notes.length) return null;
  return (
    <ul className="cascade-note small" aria-label={text(lang, 'layerPanel.cascadeSources')}>
      {notes.map((n) => (
        <li key={n.credit} data-treapta={n.modeled ? 'modeled' : 'global'}>
          <strong>{n.line}</strong>
          <span className="cascade-credit">{text(lang, 'layerPanel.cascadeSource')}: {n.credit}</span>
        </li>
      ))}
    </ul>
  );
}
