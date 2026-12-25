// One bar per knot (its kinds as shares, largest knot first) and the same knots as a table, both lit with the
// outline on the map (core/knots.ts). The table is the accessible view: each knot's button flies to it and lights it
// while focused.
import { useEffect, useState } from 'react';
import { LocateFixed } from 'lucide-react';
import { dataUrl } from '@orizont3d/data/data';
import { hoverKnot, hoveredKnot, knotPanelShown, knotParts, onKnotHover, summaryUrl, type KnotSummary } from '../core/knots';
import type { Lang, Place } from '../core/types';

interface Props {
  place: Place;
  kinds: { key: string; label: Record<Lang, string>; color: string }[];
  source: string;
  lang: Lang;
  onFly?: (lonlat: [number, number]) => void;
}

const BARS = 12;
const T = {
  ro: { title: 'Noduri, numărate pe teren', how: (s: KnotSummary) => `${s.knots.length} noduri din ${s.places.toLocaleString('ro-RO')} de locuri cartate (HDBSCAN: minim ${s.params.min_cluster_size} locuri, ${s.params.min_samples} vecini, ${s.params.epsilon_m} m). Cele cu ~ nu rezistă când pragul se schimbă (${s.params.stability_sizes.join(' / ')}).`, caption: 'Nodurile de servicii, cel mai mare primul', name: 'Nod', places: 'Locuri', kinds: 'Tipuri', main: 'Cele mai multe', area: 'ha', density: 'locuri / ha', fly: 'Zboară la', bars: (n: number) => `Primele ${n} noduri, pe tipuri de servicii`, unstable: 'nestabil' },
  en: { title: 'Knots, counted on the ground', how: (s: KnotSummary) => `${s.knots.length} knots from ${s.places.toLocaleString('en-US')} mapped places (HDBSCAN: at least ${s.params.min_cluster_size} places, ${s.params.min_samples} neighbors, ${s.params.epsilon_m} m). Those marked ~ do not hold when the threshold changes (${s.params.stability_sizes.join(' / ')}).`, caption: 'Service knots, largest first', name: 'Knot', places: 'Places', kinds: 'Kinds', main: 'Most', area: 'ha', density: 'places / ha', fly: 'Fly to', bars: (n: number) => `The first ${n} knots, by kind of service`, unstable: 'not stable' },
};

export default function KnotPanel({ place, kinds, source, lang, onFly }: Props) {
  const [summary, setSummary] = useState<KnotSummary | null>(null);
  const [lit, setLit] = useState<number | null>(hoveredKnot());
  const url = place.sources[source]?.url;
  useEffect(() => {
    if (!url) return;
    let alive = true;
    void fetch(dataUrl(summaryUrl(url))).then((r) => (r.ok ? r.json() as Promise<KnotSummary> : null)).catch(() => null).then((s) => { if (alive) setSummary(s); });
    return () => { alive = false; };
  }, [url]);
  useEffect(() => onKnotHover(setLit), []);
  useEffect(() => { const release = knotPanelShown(); return () => { release(); hoverKnot(null); }; }, []);
  if (!summary?.knots.length) return null;
  const t = T[lang];
  const order = kinds.map((k) => k.key);
  const kindOf = Object.fromEntries(kinds.map((k) => [k.key, k]));
  const top = summary.knots.slice(0, BARS);
  const max = top[0].n;
  const fmt = (v: number | null) => (v === null ? '-' : v.toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US', { maximumFractionDigits: 1 }));
  const nameOf = (k: { name: string; stable: boolean }) => `${k.stable ? '' : '~ '}${k.name}`;
  const ROW = 18, W = 300, LABEL = 118;
  return (
    <>
      <span className="eyebrow">{t.title}</span>
      <p className="mono small muted">{t.how(summary)}</p>
      <figure className="chart">
        <figcaption><span className="eyebrow">{t.bars(top.length)}</span></figcaption>
        {/* The bars repeat the table below, which is the accessible view. */}
        <svg viewBox={`0 0 ${W} ${top.length * ROW}`} width="100%" aria-hidden="true">
          {top.map((k, i) => {
            const width = ((W - LABEL - 34) * k.n) / max;
            let x = LABEL;
            const on = lit === k.id;
            return (
              <g key={k.id} transform={`translate(0 ${i * ROW})`} onMouseEnter={() => hoverKnot(k.id)} onMouseLeave={() => hoverKnot(null)} style={{ cursor: 'pointer' }} opacity={lit === null || on ? 1 : 0.45}>
                <rect x={0} y={0} width={W} height={ROW} fill="transparent" />
                <text x={LABEL - 6} y={ROW - 5} textAnchor="end" fontSize={10} fill="currentColor" fontWeight={on ? 700 : 400}>{nameOf(k).slice(0, 20)}</text>
                {knotParts(k, order).map((p) => {
                  const w = width * p.share, at = x;
                  x += w;
                  return <rect key={p.group} x={at} y={3} width={w} height={ROW - 6} fill={kindOf[p.group]?.color ?? '#8a8f98'} />;
                })}
                <text x={LABEL + width + 4} y={ROW - 5} fontSize={10} fill="currentColor" className="mono">{k.n}</text>
              </g>
            );
          })}
        </svg>
      </figure>
      <div className="table-wrap" tabIndex={0} role="region" aria-label={t.caption} style={{ maxHeight: 260, overflowY: 'auto' }}>
        <table>
          <caption>{t.caption}</caption>
          <thead>
            <tr>
              <th scope="col">{t.name}</th><th scope="col">{t.places}</th><th scope="col">{t.kinds}</th><th scope="col">{t.main}</th><th scope="col">{t.area}</th><th scope="col">{t.density}</th>
            </tr>
          </thead>
          <tbody>
            {summary.knots.map((k) => (
              <tr key={k.id} onMouseEnter={() => hoverKnot(k.id)} onMouseLeave={() => hoverKnot(null)} style={lit === k.id ? { background: 'var(--surface-raised, rgba(127,127,127,0.18))' } : undefined}>
                <th scope="row">
                  {onFly ? (
                    <button type="button" className="text-button" onFocus={() => hoverKnot(k.id)} onBlur={() => hoverKnot(null)} onClick={() => onFly(k.centre)} aria-label={`${t.fly} ${k.name}${k.stable ? '' : ` (${t.unstable})`}`}>
                      <LocateFixed size={11} strokeWidth={1.5} aria-hidden="true" /> {nameOf(k)}
                    </button>
                  ) : nameOf(k)}
                </th>
                <td className="mono">{fmt(k.n)}</td>
                <td className="mono">{k.kinds} / {order.length}</td>
                <td>{kindOf[k.dominant]?.label[lang] ?? k.dominant}</td>
                <td className="mono">{fmt(k.area_ha)}</td>
                <td className="mono">{fmt(k.per_ha)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
