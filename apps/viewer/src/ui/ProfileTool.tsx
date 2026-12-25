// The profile tool: two clicks on the map, or the view's centre taken as A then B from the keyboard, draw a line; the
// panel shows the ground's section along it (from the map's own terrain), its length, lowest and highest points, climb
// and descent. Loaded only when opened.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Map as MLMap, MapMouseEvent } from 'maplibre-gl';
import type { Lang } from '../core/types';
import { profileCsv, profileRows, profileStats, sampleLine, unitsAlong, type Unit } from '../core/profile-line';
import { polygonsOf } from '../core/tiles';
import { putGeoJson } from '../map/geojson-source';
import { useDialog } from './use-dialog';
import { CloseButton } from './CloseButton';
import { WithheldNote } from './WithheldNote';
import { PROFILE } from '../core/profile';
import { licenceOutputsOn } from '../core/licence/outputs-flag';
import { licenseGate, outputProfileOf, type OutputSource } from '@orizont3d/core/licence/output-gate';

import { catalogPair } from '../i18n';
interface Props { map: MLMap; lang: Lang; color: string; onClose: () => void; /** The geology source while that layer is on: the section is coloured by the unit at the surface. */ geology?: string; /** A story step's line: the two ends drawn at once. */ initial?: [number, number][]; /** C10b: the sources of the section (the place's terrain, and its geology while that layer is on), for the license gate of the files. */ sources: OutputSource[] }

const T = catalogPair('profileTool');

const SRC = 'profile-line', LINE = 'fx:profile-line', ENDS = 'fx:profile-ends';

export function ProfileTool({ map, lang, color, onClose, geology, initial, sources }: Props) {
  const t = T[lang];
  const close = useRef<HTMLButtonElement>(null);
  useDialog(close, onClose);
  const [pts, setPts] = useState<[number, number][]>(initial ?? []);
  useEffect(() => { if (initial) setPts(initial); }, [initial]);
  const add = (p: [number, number]) => setPts((cur) => (cur.length >= 2 ? [p] : [...cur, p]));
  // Clicks on the map pick the ends while the tool is open.
  useEffect(() => {
    const click = (e: MapMouseEvent) => add([e.lngLat.lng, e.lngLat.lat]);
    map.on('click', click);
    return () => { map.off('click', click); };
  }, [map]);
  // The line and its ends on the map; gone with the tool.
  useEffect(() => {
    putGeoJson(map, SRC, { type: 'FeatureCollection', features: [
      ...(pts.length === 2 ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: pts } }] : []),
      ...pts.map((p, i) => ({ type: 'Feature' as const, properties: { label: i ? 'B' : 'A' }, geometry: { type: 'Point' as const, coordinates: p } })),
    ] });
    if (!map.getLayer(LINE)) map.addLayer({ id: LINE, type: 'line', source: SRC, filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': color, 'line-width': 3, 'line-dasharray': [2, 1] } });
    if (!map.getLayer(ENDS)) map.addLayer({ id: ENDS, type: 'circle', source: SRC, filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 6, 'circle-color': color, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 } });
  }, [map, pts, color]);
  useEffect(() => () => { for (const id of [ENDS, LINE]) if (map.getLayer(id)) map.removeLayer(id); if (map.getSource(SRC)) map.removeSource(SRC); }, [map]);

  const section = useMemo(() => {
    if (pts.length < 2 || !map.getTerrain()) return null;
    const line = sampleLine(pts[0], pts[1]);
    // The map's heights include its terrain exaggeration: divided back out, the section is in true metres.
    const ex = map.getTerrain()?.exaggeration || 1;
    const heights = line.map((p) => { const h = map.queryTerrainElevation(p); return h === null ? null : h / ex; });
    // The geological unit at the surface under each sample, from the tiles in view.
    const units: Unit[] = geology && map.getSource(geology)
      ? map.querySourceFeatures(geology, { sourceLayer: 'geology' }).map((f) => ({ polys: polygonsOf(f.geometry), props: f.properties as Record<string, unknown> }))
      : [];
    const along = units.length ? unitsAlong(line, units) : null;
    return { heights, stats: profileStats(line, heights), units: along, rows: profileRows(line, heights, along) };
  }, [pts, map, geology]);
  const svgRef = useRef<SVGSVGElement>(null);
  // C10b: the one license gate over the section's sources, for the CSV (data) and the SVG (image). A public path: it acts
  // on the answer only with ?f=licente-iesiri (core/licence/outputs-flag.ts); without the flag the files go as before.
  const [act] = useState(() => licenceOutputsOn());
  const csvGate = licenseGate(sources, outputProfileOf(PROFILE), 'data'), svgGate = licenseGate(sources, outputProfileOf(PROFILE), 'image');
  const csvHeld = act && !csvGate.ok, svgHeld = act && !svgGate.ok;
  const noteId = 'profile-tool-withheld';
  const save = (name: string, text: string, type: string) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const centre = (): [number, number] => [map.getCenter().lng, map.getCenter().lat];
  const m = (v: number | null) => (v === null ? '-' : `${Math.round(v)} m`);
  const W = 320, H = 90;
  let path = '';
  if (section?.stats.min !== null && section) {
    const { min, max } = section.stats as { min: number; max: number };
    let open = false;
    section.heights.forEach((h, i) => {
      if (h === null) { open = false; return; }
      path += `${open ? 'L' : 'M'}${((i / (section.heights.length - 1)) * W).toFixed(1)} ${(H - 4 - ((h - min) / Math.max(1, max - min)) * (H - 10)).toFixed(1)}`;
      open = true;
    });
  }
  return (
    <section className="panel ride-panel profile-tool" role="dialog" aria-label={t.title}>
      <header className="ride-head"><strong>{t.title}</strong><CloseButton ref={close} label={t.close} onClose={onClose} className="icon-button" /></header>
      <p className="small">{t.hint}</p>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="chip" onClick={() => setPts([centre()])}>{t.a}</button>
        <button type="button" className="chip" disabled={pts.length < 1} onClick={() => setPts((cur) => [cur[0], centre()])}>{t.b}</button>
        <button type="button" className="chip" disabled={!pts.length} onClick={() => setPts([])}>{t.again}</button>
      </div>
      {pts.length === 2 && !map.getTerrain() && <p className="small muted">{t.noTerrain}</p>}
      {section && (
        <>
          <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${t.chart}: ${t.low} ${m(section.stats.min)}, ${t.high} ${m(section.stats.max)}, ${t.length} ${m(section.stats.length)}`}>
            {section.units && section.stats.min !== null && section.heights.map((h, i) => {
              const u = section.units?.[i];
              if (h === null || !u) return null;
              const { min, max } = section.stats as { min: number; max: number };
              const x = (i / (section.heights.length - 1)) * W, y = H - 4 - ((h - min) / Math.max(1, max - min)) * (H - 10);
              return <rect key={i} x={x} y={y} width={W / (section.heights.length - 1) + 0.5} height={H - y} fill={String(u.color)} opacity={0.85} />;
            })}
            <path d={path} fill="none" stroke={color} strokeWidth="2" />
            <text x="2" y={H - 2} className="chart-text muted">A</text><text x={W - 10} y={H - 2} className="chart-text muted">B</text>
          </svg>
          {section.units && (
            <div className="small">
              <span className="muted">{t.geo}</span>
              <ul style={{ margin: 0, paddingLeft: 16 }}>
                {[...new Map(section.units.filter(Boolean).map((u) => [String(u!.unit), u!])).values()].map((u) => (
                  <li key={String(u.unit)}><span style={{ display: 'inline-block', width: 10, height: 10, background: String(u.color), marginRight: 6 }} aria-hidden="true" />{String(u.unit)} {u.label ? `(${String(u.label)})` : ''}</li>
                ))}
              </ul>
            </div>
          )}
          {/* The accessible twin of the chart: the section every 100 m, as a table and as files. */}
          <details className="small">
            <summary>{t.table}</summary>
            <div className="row" style={{ gap: 8, margin: '6px 0' }}>
              <button type="button" className="chip" disabled={csvHeld} aria-describedby={csvHeld ? noteId : undefined} onClick={() => { if (!csvHeld) save('profil.csv', profileCsv(section.rows), 'text/csv'); }}>{t.csv}</button>
              <button type="button" className="chip" disabled={svgHeld} aria-describedby={svgHeld ? noteId : undefined} onClick={() => { if (!svgHeld) save('profil.svg', svgRef.current?.outerHTML ?? '', 'image/svg+xml'); }}>{t.svg}</button>
            </div>
            {act && <WithheldNote id={noteId} lang={lang} result={{ withheld: [...csvGate.withheld, ...svgGate.withheld] }} />}
            <table className="mono small"><thead><tr><th scope="col">{t.km}</th><th scope="col">{t.height}</th>{section.units && <th scope="col">{t.unit}</th>}</tr></thead>
              <tbody>{section.rows.map((r) => <tr key={r.km}><td>{r.km.toFixed(2)}</td><td>{r.m ?? '-'}</td>{section.units && <td>{r.unit ?? '-'}</td>}</tr>)}</tbody></table>
          </details>
          <dl className="mono small" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', margin: 0 }}>
            {([[t.length, `${(section.stats.length / 1000).toFixed(2)} km`], [t.low, m(section.stats.min)], [t.high, m(section.stats.max)], [t.climb, m(section.stats.climb)], [t.descent, m(section.stats.descent)]] as const)
              .map(([k, v]) => <div key={k}><dt className="muted">{k}</dt><dd style={{ margin: 0 }}>{v}</dd></div>)}
          </dl>
        </>
      )}
    </section>
  );
}
