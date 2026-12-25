// The sky from the ground (MapView): the Three.js sky over the real relief with a compass rose at the spot, the slow
// turn around it, and the quiet-and-stars cells that open it with a click.
import { useEffect, useRef, type RefObject as Ref } from 'react';
import type { Map as MLMap, MapMouseEvent } from 'maplibre-gl';
import type { GroundSky, Theme } from '../core/types';
import { compassRose } from '../three/compass-rose';
import type { CameraRig } from './rig';
import { onStyle } from './style-layers';
import { STARS_CREDIT } from '../core/star-credit';
import { fxOf } from '../core/fx';
import type { SkyLabelsLook } from '../core/sky-labels';

// Not fx:attr:*, which attributeFx (three-layers) prunes to the theme's effects.
const STARS_ATTR = 'fx:stars-attr';

// The sky from the ground: the camera may look up (MapLibre 6 allows up to 180 degrees; past 85 only in this mode),
// and a Three.js layer draws the real stars, the Moon, the planets and the figures above the real relief.
export function useGroundSky(map: Ref<MLMap | null>, latest: Ref<{ theme: Theme }>, groundSky: GroundSky | null | undefined, reducedMotion: boolean) {
  const skyLayer = useRef<{ setMoment: (w: Date, lng: number, lat: number, g: number | null) => void; setFigures: (on: boolean) => void; setLabels: (look: SkyLabelsLook | null) => void } | null>(null);
  // The names on the sky, when the theme's look has them and the bar's button has not turned them off.
  const labelLook = fxOf(latest.current.theme).skyLabels;
  const labelKey = groundSky && labelLook.enabled && groundSky.labels !== false ? JSON.stringify(labelLook) : '';
  const labelsNow = useRef<SkyLabelsLook | null>(null);
  labelsNow.current = labelKey ? labelLook : null;
  const skyKey = groundSky ? `${groundSky.lng.toFixed(4)},${groundSky.lat.toFixed(4)},${groundSky.when.getTime()},${groundSky.glow}` : '';
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!groundSky) {
      if (m.getLayer('three:ground-sky')) m.removeLayer('three:ground-sky');
      if (m.getLayer('fx:compass')) m.removeLayer('fx:compass');
      if (m.getSource('fx:compass')) m.removeSource('fx:compass');
      if (m.getLayer(STARS_ATTR)) m.removeLayer(STARS_ATTR);
      if (m.getSource(STARS_ATTR)) m.removeSource(STARS_ATTR);
      skyLayer.current = null;
      if (m.getPitch() > 85) m.easeTo({ pitch: 60, duration: reducedMotion ? 0 : 800 });
      m.setMaxPitch(85);
      return;
    }
    m.setMaxPitch(110);
    let gone = false;
    // A theme change reloads the style and drops custom layers: put the sky back after every style load.
    const ensure = () => {
      void import('../three/ground-sky-layer').then(({ GroundSkyLayer }) => {
        if (gone || !m.isStyleLoaded()) return;
        if (!m.getLayer('three:ground-sky')) {
          const layer = new GroundSkyLayer(latest.current.theme.ui?.['accent-secondary'] ?? '#39a9ff');
          m.addLayer(layer);
          skyLayer.current = layer;
        }
        skyLayer.current?.setMoment(groundSky.when, groundSky.lng, groundSky.lat, groundSky.glow);
        skyLayer.current?.setFigures(groundSky.figures);
        skyLayer.current?.setLabels(labelsNow.current);
        // The stars' credit in the map's attribution line while this sky is open (CC BY-SA asks for it).
        if (!m.getSource(STARS_ATTR)) {
          m.addSource(STARS_ATTR, { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: `<a href="${STARS_CREDIT.url}" target="_blank" rel="noopener">${STARS_CREDIT.text}, ${STARS_CREDIT.license}</a>` });
          m.addLayer({ id: STARS_ATTR, type: 'circle', source: STARS_ATTR, paint: { 'circle-opacity': 0, 'circle-radius': 0 } });
        }
        // A compass rose on the ground around the spot (the floor of this sky): 600 m across, north up.
        if (!m.getSource('fx:compass')) {
          const k = Math.cos((groundSky.lat * Math.PI) / 180);
          const dLat = 300 / 111320, dLng = 300 / (111320 * k);
          const { lng, lat } = groundSky;
          m.addSource('fx:compass', { type: 'image', url: compassRose(document.documentElement.lang === 'ro' ? 'ro' : 'en').toDataURL('image/png'),
            coordinates: [[lng - dLng, lat + dLat], [lng + dLng, lat + dLat], [lng + dLng, lat - dLat], [lng - dLng, lat - dLat]] });
          m.addLayer({ id: 'fx:compass', type: 'raster', source: 'fx:compass', paint: { 'raster-opacity': 0.9, 'raster-fade-duration': 0 } });
        }
      });
    };
    const undo = onStyle(m, ensure, true);
    return () => { gone = true; undo(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skyKey]);
  useEffect(() => { skyLayer.current?.setFigures(!!groundSky?.figures); }, [groundSky?.figures]);
  useEffect(() => { skyLayer.current?.setLabels(labelsNow.current); }, [labelKey]);
}

// The slow turn around the spot, to see the surroundings: it starts once the flight has landed; a click on the map
// stops it, the next one starts it again (the rig itself stops on any press, so the state is read before it).
export function useGroundSpin(map: Ref<MLMap | null>, rig: Ref<CameraRig | null>, latest: Ref<{ reducedMotion: boolean }>, groundSky: GroundSky | null | undefined, reducedMotion: boolean, onGroundClick: ((start: boolean) => void) | undefined) {
  const groundClick = useRef(onGroundClick);
  useEffect(() => { groundClick.current = onGroundClick; });
  const spinning = !!groundSky?.spin && !reducedMotion;
  useEffect(() => {
    const m = map.current;
    if (!m || !groundSky) return;
    if (!spinning) { rig.current?.stop(); return; }
    const start = () => rig.current?.drift(1.5);
    if (m.isMoving()) m.once('moveend', start); else start();
    return () => { m.off('moveend', start); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinning, !!groundSky]);
  useEffect(() => {
    const m = map.current;
    if (!m || !groundSky) return;
    let wasTurning = false;
    const down = () => { wasTurning = !!rig.current?.active; };
    const click = () => {
      const start = !wasTurning;
      if (start && !latest.current.reducedMotion) rig.current?.drift(1.5);
      groundClick.current?.(start);
    };
    const canvas = m.getCanvas();
    canvas.addEventListener('mousedown', down, { capture: true });
    canvas.addEventListener('touchstart', down, { capture: true, passive: true });
    m.on('click', click);
    return () => { canvas.removeEventListener('mousedown', down, { capture: true }); canvas.removeEventListener('touchstart', down, { capture: true }); m.off('click', click); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!groundSky]);
}

const CITY_LAYER = 'od:liniste-stele-oras';

// The quiet-and-stars cells are clickable: the spot goes to the app, which goes down there and opens its sky.
export function useSkySpots(map: Ref<MLMap | null>, latest: Ref<{ groundSkyOn: boolean }>, onSkySpot: ((lng: number, lat: number) => void) | undefined, onCell?: (id: string, lng: number, lat: number) => void) {
  const skySpot = useRef(onSkySpot);
  const cell = useRef(onCell);
  useEffect(() => { skySpot.current = onSkySpot; cell.current = onCell; });
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const layer = 'od:liniste-stele';
    const click = (e: MapMouseEvent) => {
      // A click on a cell selects it (the inspector then offers its sky); it does not fly down.
      if (m.getLayer(CITY_LAYER) && cell.current) {
        const f = m.queryRenderedFeatures(e.point, { layers: [CITY_LAYER] })[0];
        if (f?.properties?.id != null) { cell.current(String(f.properties.id), e.lngLat.lng, e.lngLat.lat); return; }
      }
      if (!m.getLayer(layer) || !skySpot.current || latest.current.groundSkyOn) return;
      if (m.queryRenderedFeatures(e.point, { layers: [layer] }).length) skySpot.current(e.lngLat.lng, e.lngLat.lat);
    };
    const move = (e: MapMouseEvent) => {
      const ls = [layer, CITY_LAYER].filter((l) => m.getLayer(l));
      if (!ls.length) return;
      m.getCanvas().style.cursor = m.queryRenderedFeatures(e.point, { layers: ls }).length ? 'pointer' : '';
    };
    m.on('click', click);
    m.on('mousemove', move);
    return () => { m.off('click', click); m.off('mousemove', move); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
