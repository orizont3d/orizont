// The visitor opens a file of their own (v1 announced: GeoJSON, CSV with latitude / longitude, GPX; KML is read but
// not announced) and sees it over any place or story as their own layer. The file is read in this browser only
// (open-file.ts, the public core's reader in a Worker): nothing is uploaded. It lives in memory for the visit; "Keep
// on this device" writes its layer to this browser's IndexedDB (keep.ts) and "Delete" removes it; a kept layer comes
// back on the next visit. It is never part of a shared link; "Your data" can be added as the last step of the place's
// story (your-data-step.ts), played here only. Limits are said before a file is chosen (config.ts); every refusal is a
// sentence with the next step (role="alert"); a layer's features can be read as a list (the table, WCAG 1.1.1 /
// 1.3.1). The dialog follows the APG modal dialog (useDialog: focus to the close button, Tab stays inside, Escape
// closes and gives the focus back). 44 px targets.
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import { describe } from '@orizont3d/core/userdata/messages';
import type { Issue } from '@orizont3d/core/userdata/types';
import type { Story } from '../core/stories';
import type { Lang } from '../core/types';
import { config } from './config';
import { DataTable } from '../ui/DataTable';
import { useDialog } from '../ui/use-dialog';
import { closeFilePanel, filePanelOpen, subscribeFilePanel } from './file-panel-state';
import { zoomTo } from './map-layer';
import { ACCEPT, openFile } from './open-file';
import { keepKey, keepStore } from './keep';
import { addLayer, getLayers, patchLayer, removeLayer, setKept, subscribe, type UserLayer } from './registry';
import { styleable } from './style-auto';
import { useLayerSync, type SyncMap } from './sync';
import { tableSpec } from './table';
import { userLayersFor, withYourData, type PlaceBox } from './your-data-step';
import './userdata.css';

const n = (v: number, lang: Lang) => v.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US');
const LIMITS = config.limits;
const MB = Math.round(LIMITS.fileBytes / 1048576);

export const YOUR_FILE_TEXT = {
  en: {
    title: 'Your data', close: 'Close',
    lead: 'Open a file of your own and see it on the map, over any place or story.',
    stays: 'Files you open stay in your browser: nothing is uploaded. A layer is gone when you close or reload the page, unless you choose "Keep on this device"; "Delete" removes it from this device. The link to this view does not carry it.',
    formats: 'GeoJSON, CSV with latitude and longitude columns, or GPX, in WGS 84 longitude / latitude.',
    limits: `Up to ${MB} MB and ${n(LIMITS.features, 'en')} features per file.`,
    choose: 'Choose a file', loading: (f: string) => `Reading ${f}`,
    done: (k: number, d: number, name: string) => `${name}: ${n(k, 'en')} features on the map${d ? `, ${n(d, 'en')} left out` : ''}.`,
    failed: (f: string) => `${f} was not opened.`, busy: 'A file is still being read. Wait for it, then try again.',
    layers: 'Your layers', none: 'No layer yet.', features: 'Features', file: 'File', crs: 'Coordinates',
    unverified: 'Your data, not checked by us', zoom: 'Zoom to it', hide: 'Hide', show: 'Show', remove: 'Remove', removed: (x: string) => `${x} removed from the map.`,
    colorBy: 'Color by', single: 'One color', legend: 'Legend', list: 'The features as a list', notes: 'Notes',
    keep: 'Keep on this device', kept: 'Kept on this device, in this browser only.', del: 'Delete',
    keptDone: (x: string) => `${x} is kept on this device.`, deleted: (x: string) => `${x} deleted from this device.`,
    keepFailed: 'This browser did not keep the file (its storage is off or full). The layer stays on the map until you close the page.',
    restored: (k: number) => `${k === 1 ? 'One layer' : `${k} layers`} kept on this device ${k === 1 ? 'is' : 'are'} back on the map.`,
    story: 'In the story of this place', storyLead: 'Add your layers in this place as the last step, "Your data", and play the story. It plays here only; the link does not carry it.',
    storyNone: 'None of your layers is in this place yet.', storyPlay: 'Play the story with your data',
  },
  ro: {
    title: 'Datele tale', close: 'Închide',
    lead: 'Deschide un fișier al tău și vezi-l pe hartă, peste orice loc sau poveste.',
    stays: 'Fișierele pe care le deschizi rămân în browserul tău: nu se încarcă nimic. Un strat dispare când închizi sau reîncarci pagina, dacă nu alegi "Păstrează pe acest dispozitiv"; "Șterge" îl scoate de pe acest dispozitiv. Linkul acestei vederi nu îl conține.',
    formats: 'GeoJSON, CSV cu coloane de latitudine și longitudine, sau GPX, în WGS 84 longitudine / latitudine.',
    limits: `Până la ${MB} MB și ${n(LIMITS.features, 'ro')} de obiecte într-un fișier.`,
    choose: 'Alege un fișier', loading: (f: string) => `Se citește ${f}`,
    done: (k: number, d: number, name: string) => `${name}: ${n(k, 'ro')} obiecte pe hartă${d ? `, ${n(d, 'ro')} lăsate afară` : ''}.`,
    failed: (f: string) => `${f} nu a fost deschis.`, busy: 'Se citește încă un fișier. Așteaptă, apoi încearcă din nou.',
    layers: 'Straturile tale', none: 'Niciun strat încă.', features: 'Obiecte', file: 'Fișier', crs: 'Coordonate',
    unverified: 'Datele tale, neverificate de noi', zoom: 'Mergi la el', hide: 'Ascunde', show: 'Arată', remove: 'Scoate', removed: (x: string) => `${x} scos de pe hartă.`,
    colorBy: 'Culoare după', single: 'O singură culoare', legend: 'Legendă', list: 'Obiectele ca listă', notes: 'Note',
    keep: 'Păstrează pe acest dispozitiv', kept: 'Păstrat pe acest dispozitiv, doar în acest browser.', del: 'Șterge',
    keptDone: (x: string) => `${x} e păstrat pe acest dispozitiv.`, deleted: (x: string) => `${x} a fost șters de pe acest dispozitiv.`,
    keepFailed: 'Browserul nu a păstrat fișierul (spațiul de stocare e oprit sau plin). Stratul rămâne pe hartă până închizi pagina.',
    restored: (k: number) => `${k === 1 ? 'Un strat păstrat' : `${k} straturi păstrate`} pe acest dispozitiv ${k === 1 ? 'e din nou' : 'sunt din nou'} pe hartă.`,
    story: 'În povestea acestui loc', storyLead: 'Adaugă straturile tale din acest loc ca ultim pas, "Datele tale", și pornește povestea. Se vede doar aici; linkul nu o conține.',
    storyNone: 'Niciun strat al tău nu e încă în acest loc.', storyPlay: 'Pornește povestea cu datele tale',
  },
};

/** The place's story with "Your data" at its end: the place (its box) and how to play a story (MapOverlays). */
export interface StoryHook { place: PlaceBox; base: () => Story | null | undefined; fallback: { theme: string; modules: string[] }; play: (s: Story) => void }

interface Props { lang: Lang; map: SyncMap | null; reducedMotion?: boolean; story?: StoryHook }

let restoring: Promise<number> | null = null;
/** The layers kept on this device, back in the registry once per page (a kept one already listed is not added twice). */
export function restoreKept(): Promise<number> {
  return (restoring ??= keepStore().list().then((files) => {
    const have = new Set(getLayers().map((l) => l.kept));
    let k = 0;
    for (const f of files) if (!have.has(f.key)) { addLayer(f.parsed, f.source, f.key); k++; }
    return k;
  }).catch(() => 0));
}
/** Tests: forget that the kept layers were read. */
export const resetRestore = () => { restoring = null; };

/** Always mounted while the flag is on, so the layers stay on the map (and follow a style reload) with the dialog closed. */
export function YourFileHost({ lang, map, reducedMotion = false, story }: Props) {
  const layers = useSyncExternalStore(subscribe, getLayers, getLayers);
  const open = useSyncExternalStore(subscribeFilePanel, filePanelOpen, filePanelOpen);
  const [note, setNote] = useState('');
  useEffect(() => { let live = true; void restoreKept().then((k) => { if (live && k) setNote(YOUR_FILE_TEXT[lang].restored(k)); }); return () => { live = false; }; }, [lang]);
  useLayerSync(map, layers);
  return (
    <>
      {/* the layers that came back from this device are said once, politely, without opening anything */}
      <p className="ud-file" role="status" aria-live="polite">{note}</p>
      {open && <YourFileDialog lang={lang} map={map} reducedMotion={reducedMotion} story={story} />}
    </>
  );
}

export function YourFileDialog({ lang, map, reducedMotion = false, story }: Props) {
  const t = YOUR_FILE_TEXT[lang];
  const id = useId();
  const close = useRef<HTMLButtonElement>(null);
  useDialog(close, closeFilePanel);
  return (
    <div className="ud-dialog" role="dialog" aria-modal="true" aria-labelledby={`${id}-t`}>
      <div className="ud-dialog-card">
        <button ref={close} type="button" className="ud-btn ud-quiet ud-x" onClick={closeFilePanel} aria-label={t.close} title={t.close}><X size={18} strokeWidth={1.5} aria-hidden="true" /></button>
        <YourFilePanel lang={lang} map={map} reducedMotion={reducedMotion} story={story} titleId={`${id}-t`} />
      </div>
    </div>
  );
}

export function YourFilePanel({ lang, map, reducedMotion = false, story, titleId }: Props & { titleId?: string }) {
  const t = YOUR_FILE_TEXT[lang];
  const id = useId();
  const layers = useSyncExternalStore(subscribe, getLayers, getLayers);
  const input = useRef<HTMLInputElement>(null);
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [issues, setIssues] = useState<Issue[]>([]);
  const errors = issues.filter((i) => i.level === 'error');
  const notes = issues.filter((i) => i.level !== 'error');

  async function pick(file: File | undefined) {
    if (!file) return;
    if (running.current) { setStatus(t.busy); return; }
    running.current = true; setBusy(true); setIssues([]); setStatus(t.loading(file.name));
    try {
      const r = await openFile(file);
      if (!r.ok) { setIssues(r.issues); setStatus(t.failed(file.name)); return; }
      const l = addLayer(r.layer, r.source);
      setIssues(r.layer.issues);
      setStatus(t.done(r.layer.stats.kept, r.layer.stats.dropped, r.layer.name));
      if (map) zoomTo(map, l, reducedMotion);
    } finally {
      running.current = false; setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <section className="ud" aria-labelledby={titleId ?? `${id}-t`}>
      <h2 id={titleId ?? `${id}-t`}>{t.title}</h2>
      <p>{t.lead}</p>
      <p className="ud-lead">{t.stays}</p>
      <div className="ud-row">
        <p id={`${id}-f`} className="ud-hint">{t.formats} {t.limits}</p>
        {/* the visible button is the input's label: one control, its name said, the native chooser */}
        <input ref={input} id={`${id}-in`} className="ud-file" type="file" accept={ACCEPT} aria-describedby={`${id}-f${errors.length ? ` ${id}-err` : ''}`} disabled={busy} onChange={(e) => void pick(e.target.files?.[0])} />
        <label htmlFor={`${id}-in`} className="ud-btn" style={{ display: 'inline-flex', alignItems: 'center', justifySelf: 'start' }} aria-disabled={busy || undefined}>{t.choose}</label>
      </div>
      <p className="ud-status" role="status" aria-live="polite">{status}</p>
      {errors.length > 0 && <div id={`${id}-err`} className="ud-error" role="alert">{errors.map((e, i) => <p key={i}>{describe(e, lang)}</p>)}</div>}
      {notes.length > 0 && <ul className="ud-notes" aria-label={t.notes}>{notes.map((x, i) => <li key={i}>{describe(x, lang)}</li>)}</ul>}

      <h3>{t.layers}</h3>
      {layers.length === 0 ? <p className="ud-hint">{t.none}</p> : (
        <ul className="ud-layers">{layers.map((l) => <LayerItem key={l.id} layer={l} lang={lang} map={map} reducedMotion={reducedMotion} say={setStatus} />)}</ul>
      )}
      {story && <StoryPart lang={lang} story={story} />}
    </section>
  );
}

/** "Your data" as the last step of the place's story (your-data-step.ts): offered only when a layer is in the place. */
function StoryPart({ lang, story }: { lang: Lang; story: StoryHook }) {
  const t = YOUR_FILE_TEXT[lang];
  useSyncExternalStore(subscribe, getLayers, getLayers);
  const mine = userLayersFor(story.place);
  const go = () => { const s = withYourData(story.base(), story.place, mine, story.fallback); if (s) { closeFilePanel(); story.play(s); } };
  return (
    <>
      <h3>{t.story}</h3>
      {mine.length ? (
        <div className="ud-row">
          <p className="ud-hint">{t.storyLead}</p>
          <button type="button" className="ud-btn" style={{ justifySelf: 'start' }} onClick={go}>{t.storyPlay}</button>
        </div>
      ) : <p className="ud-hint">{t.storyNone}</p>}
    </>
  );
}

/** Keep on this device: the parsed layer goes to this browser's IndexedDB (keep.ts); nothing goes anywhere else. */
async function keepLayer(l: UserLayer): Promise<boolean> {
  const key = keepKey(l.source, l.parsed);
  try { await keepStore().put({ key, savedAt: new Date().toISOString(), parsed: l.parsed, source: l.source }); setKept(l.id, key); return true; } catch { return false; }
}
/** Delete: from this device (when kept) and from the map. */
async function deleteLayer(l: UserLayer): Promise<void> {
  if (l.kept) { try { await keepStore().remove(l.kept); } catch { /* the copy may already be gone (storage cleared) */ } }
  removeLayer(l.id);
}

function LayerItem({ layer: l, lang, map, reducedMotion, say }: { layer: UserLayer; lang: Lang; map: SyncMap | null; reducedMotion: boolean; say: (s: string) => void }) {
  const t = YOUR_FILE_TEXT[lang];
  const id = useId();
  const cols = styleable(l.parsed.fields);
  const [saving, setSaving] = useState(false);
  return (
    <li className="ud-layer">
      <h4>{l.parsed.name}</h4>
      <p className="ud-tag">{t.unverified}</p>
      <dl>
        <div><dt>{t.features}</dt><dd>{n(l.parsed.stats.kept, lang)}</dd></div>
        <div><dt>{t.file}</dt><dd>{l.source.origin.ref}</dd></div>
        <div><dt>{t.crs}</dt><dd>{`EPSG:${l.parsed.crs.epsg}`}</dd></div>
      </dl>
      <div className="ud-actions">
        <button type="button" className="ud-btn" aria-label={`${t.zoom}, ${l.parsed.name}`} onClick={() => map && zoomTo(map, l, reducedMotion)}>{t.zoom}</button>
        <button type="button" className="ud-btn" aria-pressed={!l.visible} aria-label={`${t.hide}, ${l.parsed.name}`} onClick={() => patchLayer(l.id, { visible: !l.visible })}>{t.hide}</button>
        {!l.kept && <button type="button" className="ud-btn" aria-label={`${t.keep}, ${l.parsed.name}`} disabled={saving} onClick={async () => { setSaving(true); const ok = await keepLayer(l); setSaving(false); say(ok ? t.keptDone(l.parsed.name) : t.keepFailed); }}>{t.keep}</button>}
        {l.kept
          ? <button type="button" className="ud-btn ud-quiet" aria-label={`${t.del}, ${l.parsed.name}`} onClick={async () => { await deleteLayer(l); say(t.deleted(l.parsed.name)); }}>{t.del}</button>
          : <button type="button" className="ud-btn ud-quiet" aria-label={`${t.remove}, ${l.parsed.name}`} onClick={() => { removeLayer(l.id); say(t.removed(l.parsed.name)); }}>{t.remove}</button>}
      </div>
      {l.kept && <p className="ud-hint">{t.kept}</p>}
      {cols.length > 0 && (
        <div className="ud-row">
          <label htmlFor={`${id}-by`}>{t.colorBy}</label>
          <select id={`${id}-by`} value={l.styleField ?? ''} onChange={(e) => patchLayer(l.id, { styleField: e.target.value || null })}>
            <option value="">{t.single}</option>
            {cols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
        </div>
      )}
      <ul className="ud-legend" aria-label={t.legend}>
        {l.style.legend.map((r, i) => <li key={i}><span className="ud-sw" style={{ background: r.color }} aria-hidden="true" />{r.label}<span className="ud-count">{n(r.count, lang)}</span></li>)}
      </ul>
      <details className="ud-table">
        <summary>{t.list}</summary>
        <DataTable spec={tableSpec(l)} lang={lang} fileName={l.parsed.name} />
      </details>
    </li>
  );
}
