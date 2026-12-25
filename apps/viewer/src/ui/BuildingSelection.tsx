// The chosen building's card with its actions in a row under the name, each with its text. The actions are only
// those this build has: "Profile from here" (the terrain profile, its point A at the building), "Copy link" (this
// view, centered on the building, through the license gate as Share's link) and, outside the public build, "What can
// be seen" (the isovist from the building).
import './building-actions.css';
import { useEffect, useRef, useState } from 'react';
import { Eye, Link2, Mountain } from 'lucide-react';
import type { Map as MLMap } from 'maplibre-gl';
import type { Dispatch, SetStateAction } from 'react';
import type { Lang, Place } from '../core/types';
import type { OdModule } from '../core/module';
import { formatCamera } from '../core/url-state';
import { gateShareLink } from '../core/licence/outputs';
import { outputProfileOf } from '@orizont3d/core/licence/output-gate';
import { PROFILE } from '../core/profile';
import { BuildingCard } from './BuildingCard';
import type { ChosenBuilding } from '../core/building-card';

const T = {
  en: { actions: (n: string) => `Actions for ${n}`, profile: 'Profile from here', profileTitle: 'Terrain profile from this building: click a second point', seen: 'What can be seen', seenTitle: 'What can be seen from this building, among the others', link: 'Copy link', linkTitle: 'Copy a link to this view, centered on this building', copied: 'Link copied', failed: 'Could not copy the link', unnamed: 'Building' },
  ro: { actions: (n: string) => `Acțiuni pentru ${n}`, profile: 'Profil de aici', profileTitle: 'Profilul terenului de la această clădire: dă clic pe al doilea punct', seen: 'Ce se vede', seenTitle: 'Ce se vede de la această clădire, printre celelalte', link: 'Copiază linkul', linkTitle: 'Copiază un link spre această vedere, centrată pe clădire', copied: 'Link copiat', failed: 'Linkul nu s-a putut copia', unnamed: 'Clădire' },
};

/** The link of this view with its center on the building (the zoom at least 17, the bearing and the tilt kept). */
function linkCenteredOn(href: string, map: Pick<MLMap, 'getZoom' | 'getBearing' | 'getPitch'>, at: [number, number]): string {
  const u = new URL(href);
  u.searchParams.set('cam', formatCamera({ lng: at[0], lat: at[1], zoom: Math.max(17, map.getZoom()), bearing: map.getBearing(), pitch: map.getPitch() }));
  return u.toString().replace(/%2C/g, ',');
}

interface Props {
  chosen: NonNullable<ChosenBuilding>;
  setChosen: Dispatch<SetStateAction<ChosenBuilding>>;
  map: MLMap;
  lang: Lang;
  /** The terrain profile, its first point given. */
  onProfile: (at: [number, number]) => void;
  /** The isovist from a point; absent in the public build (the tool is not in it). */
  onSeen?: (at: [number, number]) => void;
  /** C10b: the layers on the map and the place, for the license gate of the copied link (as Share's link). */
  mods: (OdModule | undefined)[];
  place: Place;
}

export function BuildingSelection({ chosen, setChosen, map, lang, onProfile, onSeen, mods, place }: Props) {
  const t = T[lang];
  const b = chosen.list[chosen.i];
  const name = String(b.props.name || t.unnamed);
  const [said, setSaid] = useState('');
  const sayTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(sayTimer.current), []);
  const say = (s: string) => { setSaid(s); window.clearTimeout(sayTimer.current); sayTimer.current = window.setTimeout(() => setSaid(''), 2500); };
  const close = () => setChosen(null);
  const copy = () => {
    // the one license gate, as Share's "Copy link": a layer on a withheld source leaves the link
    const url = gateShareLink(linkCenteredOn(window.location.href, map, b.at), mods, place, outputProfileOf(PROFILE)).href;
    const done = navigator.clipboard?.writeText(url);
    if (!done) { say(t.failed); return; }
    done.then(() => say(t.copied), () => say(t.failed));
  };
  return (
    <BuildingCard props={b.props} at={b.at} index={chosen.i} count={chosen.list.length} lang={lang}
      onPrev={() => setChosen((c) => c && { ...c, i: (c.i - 1 + c.list.length) % c.list.length })} onNext={() => setChosen((c) => c && { ...c, i: (c.i + 1) % c.list.length })}
      onClose={close}
      actions={
        <div className="bld-actions" role="group" aria-label={t.actions(name)}>
          <button type="button" className="bld-act" title={t.profileTitle} onClick={() => { close(); onProfile(b.at); }}><Mountain size={16} strokeWidth={1.5} aria-hidden="true" /><span>{t.profile}</span></button>
          {onSeen && <button type="button" className="bld-act" title={t.seenTitle} onClick={() => { close(); onSeen(b.at); }}><Eye size={16} strokeWidth={1.5} aria-hidden="true" /><span>{t.seen}</span></button>}
          <button type="button" className="bld-act" title={t.linkTitle} onClick={copy}><Link2 size={16} strokeWidth={1.5} aria-hidden="true" /><span>{t.link}</span></button>
          <span className="bld-act-said" role="status" aria-live="polite">{said}</span>
        </div>
      } />
  );
}
