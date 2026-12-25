// "Then and now": an old photo of the place seen from where the photographer stood. The ground points (the foot of a
// wall's corner, a kerb) are matched by clicking the photo, then the same spot on the map (or typed); from 4 the
// camera is solved, the map moves to that eye with the photo's field of view, and the photo lies over it with an
// opacity slider. The mean error in pixels is shown with the photo: a poor match says so.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Map as MLMap, MapMouseEvent } from 'maplibre-gl';
import type { Lang, OldPhoto } from '../core/types';
import { photoPose, type GroundPoint } from '../core/photo-pose';
import { toLngLat, toLocal } from '../core/drive';
import { DEFAULT_FOV } from '../core/plan';
import { dataUrl } from '@orizont3d/data/data';
import { useDialog } from './use-dialog';
import { CloseButton } from './CloseButton';

import { catalogPair } from '../i18n';
interface Props { map: MLMap; lang: Lang; photos: OldPhoto[]; onClose: () => void }

const T = catalogPair('photoThen');

export function PhotoThen({ map, lang, photos, onClose }: Props) {
  const t = T[lang];
  const close = useRef<HTMLButtonElement>(null);
  const [id, setId] = useState(photos[0]?.id);
  const photo = photos.find((p) => p.id === id) ?? photos[0];
  const [points, setPoints] = useState(photo?.points ?? []);
  const [pending, setPending] = useState<[number, number] | null>(null);
  const [eye, setEye] = useState(photo?.eye ?? 1.6);
  const [viewing, setViewing] = useState(false);
  const [opacity, setOpacity] = useState(0.7);
  const saved = useRef<{ cam: Parameters<MLMap['jumpTo']>[0]; maxPitch: number } | null>(null);
  useEffect(() => { setPoints(photo?.points ?? []); setEye(photo?.eye ?? 1.6); }, [photo?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const back = () => {
    const s = saved.current;
    if (s) { map.setVerticalFieldOfView(DEFAULT_FOV); map.jumpTo(s.cam); map.setMaxPitch(s.maxPitch); }
    saved.current = null;
    setViewing(false);
  };
  useDialog(close, () => { back(); onClose(); });
  useEffect(() => () => { const s = saved.current; if (s) { map.setVerticalFieldOfView(DEFAULT_FOV); map.jumpTo(s.cam); map.setMaxPitch(s.maxPitch); } }, [map]);

  // The second click of a pair lands on the map.
  useEffect(() => {
    if (!pending) return;
    const click = (e: MapMouseEvent) => { setPoints((p) => [...p, { px: pending, lnglat: [Number(e.lngLat.lng.toFixed(7)), Number(e.lngLat.lat.toFixed(7))] }]); setPending(null); };
    map.once('click', click);
    return () => { map.off('click', click); };
  }, [map, pending]);

  const origin = points[0]?.lnglat;
  const pose = useMemo(() => {
    if (!photo || !origin || points.length < 4) return null;
    const pts: GroundPoint[] = points.map((p) => ({ px: p.px, at: toLocal(origin, p.lnglat[0], p.lnglat[1]), h: p.h }));
    return photoPose(pts, photo.width, photo.height, { eye });
  }, [points, eye, photo, origin]);

  const view = () => {
    if (!pose || !origin) return;
    if (!saved.current) saved.current = { cam: { center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() }, maxPitch: map.getMaxPitch() };
    const at = toLngLat(origin, pose.position[0], pose.position[1]);
    const ground = map.getTerrain() ? map.queryTerrainElevation(at) ?? 0 : 0;
    map.setMaxPitch(Math.max(map.getMaxPitch(), Math.min(110, pose.pitch + 5)));
    map.setVerticalFieldOfView(pose.fov);
    map.jumpTo(map.calculateCameraOptionsFromCameraLngLatAltRotation(at, ground + pose.position[2], pose.bearing, pose.pitch, pose.roll));
    setViewing(true);
  };

  if (!photo) return null;
  const pickOnPhoto = (e: React.MouseEvent<HTMLImageElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setPending([Math.round(((e.clientX - r.left) / r.width) * photo.width), Math.round(((e.clientY - r.top) / r.height) * photo.height)]);
  };
  const url = dataUrl(photo.url);
  const credit = `${photo.credit}, ${photo.year}, ${photo.license}`;
  return (
    <>
      {viewing && createPortal(
        <div className="photo-then" aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 2 }}>
          <img src={url} alt="" style={{ position: 'absolute', height: '100%', left: '50%', transform: 'translateX(-50%)', opacity }} />
          <span className="mono small" style={{ position: 'absolute', left: 12, bottom: 12, background: 'rgba(0,0,0,.6)', color: '#fff', padding: '2px 6px' }}>
            {credit} · {t.error} {pose?.error.toFixed(1)} px
          </span>
        </div>,
        map.getContainer(),
      )}
      <section className="panel ride-panel profile-tool" role="dialog" aria-label={t.title}>
        <header className="ride-head"><strong>{t.title}</strong><CloseButton ref={close} label={t.close} onClose={() => { back(); onClose(); }} className="icon-button" /></header>
        {photos.length > 1 && (
          <label className="small">{t.pick} <select value={photo.id} onChange={(e) => setId(e.target.value)}>{photos.map((p) => <option key={p.id} value={p.id}>{p.title[lang]}</option>)}</select></label>
        )}
        <p className="small"><strong>{photo.title[lang]}</strong> · <a href={photo.source} target="_blank" rel="noreferrer">{credit}</a></p>
        <img src={url} alt={photo.title[lang]} onClick={pickOnPhoto} style={{ width: '100%', cursor: 'crosshair', display: 'block' }} />
        <p className="small" aria-live="polite">{pending ? `${t.waitMap} (${pending.join(', ')})` : t.how}</p>
        {pending && <button type="button" className="chip" onClick={() => { setPoints((p) => [...p, { px: pending, lnglat: [Number(map.getCenter().lng.toFixed(7)), Number(map.getCenter().lat.toFixed(7))] }]); setPending(null); }}>{t.centre}</button>}
        {points.length > 0 && (
          <ol aria-label={t.points} className="mono small" style={{ margin: 0, paddingLeft: 18 }}>
            {points.map((p, i) => (
              <li key={i}>{t.px} {p.px.join(', ')} · {p.lnglat[1].toFixed(6)}, {p.lnglat[0].toFixed(6)} <button type="button" className="chip" onClick={() => setPoints((ps) => ps.filter((_, j) => j !== i))}>{t.del}</button></li>
            ))}
          </ol>
        )}
        <label className="small">{t.eye} <input type="number" min={0} step={0.1} value={eye} style={{ width: 60 }} onChange={(e) => setEye(Math.max(0, Number(e.target.value)))} /></label>
        {points.length >= 4 && !pose && <p className="small">{t.none}</p>}
        {pose && (
          <>
            <p className="mono small">{t.error} {pose.error.toFixed(1)} px · {t.fov} {pose.fov.toFixed(1)}°</p>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {!viewing ? <button type="button" className="chip" onClick={view}>{t.view}</button> : <button type="button" className="chip" onClick={back}>{t.back}</button>}
              {viewing && <label className="small">{t.opacity} <input type="range" min={0} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} /></label>}
            </div>
          </>
        )}
        {points.length > 0 && <button type="button" className="chip" onClick={() => void navigator.clipboard?.writeText(JSON.stringify(points))}>{t.copy}</button>}
      </section>
    </>
  );
}
