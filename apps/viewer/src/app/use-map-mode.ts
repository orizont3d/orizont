import { useCallback, useEffect, useMemo, useState } from 'react';
import { inAppOf, isAndroid, type DeviceClass } from '../core/device-class';
import { liteAutoOn } from '../core/lite-auto-flag';
import { firstLink, isExportLink, readSignals, resolveMode, setLiteOn, slowAfterMeasure, storedMode, storeMode, storeSlow, type MapMode, type ModeDecision } from '../core/lite-mode';

/** The map's mode: the full 3D map or the light 2D one (core/lite-mode.ts). */
export function useMapMode() {
  // Never while an export is open: an export always draws the full map. The automatic switch on at launch
  // (core/lite-auto-flag.ts LITE_AUTO_DEFAULT), else only with `?f=lite-auto`; `?mode=2d` always works.
  const [liteSignals] = useState(() => readSignals(window));
  const [auto] = useState(() => liteAutoOn(firstLink()));
  const [mapMode, setMapMode] = useState<ModeDecision>(() => resolveMode({ search: firstLink(), stored: storedMode(), signals: liteSignals, auto }));
  const [exportHold, setExportHold] = useState(() => isExportLink(firstLink()));
  const lite = mapMode.mode === '2d' && !exportHold;
  // Set while rendering, before the map's effects run (they read it: map/lite-map.ts, the camera rig, the chain).
  setLiteOn(lite);
  const chooseMode = useCallback((mode: MapMode) => {
    storeMode(mode);
    // The link's own word gives way to the choice (it would win again on the next load).
    try {
      const u = new URL(window.location.href), others = u.searchParams.getAll('mode').filter((v) => v !== '2d' && v !== '3d');
      u.searchParams.delete('mode'); u.searchParams.delete('lite');
      for (const v of others) u.searchParams.append('mode', v);
      if (u.href !== window.location.href) window.history.replaceState(window.history.state, '', u.href);
    } catch { /* the address stays as it was */ }
    setMapMode({ mode, reason: mode === '2d' ? 'user' : null, source: 'user' });
  }, []);
  const onTierSettled = useCallback((tier: { tier: string; source: string; provisional: boolean }) => {
    setMapMode((d) => { if (!slowAfterMeasure(d, tier, !!liteSignals.mobile, auto)) return d; storeSlow(true); return { mode: '2d', reason: 'slow-frames', source: 'auto' }; });
  }, [liteSignals, auto]);
  return { liteSignals, mapMode, exportHold, setExportHold, lite, chooseMode, onTierSettled };
}

/** The device as the notices and the styles see it: an app's own browser, Android, the 2D mode and why. */
export function useDeviceClass(lite: boolean, reason: ModeDecision['reason']): DeviceClass {
  // An app's browser, or a device the map runs in 2D on: told once, `data-lite` on the page for the styles.
  const device = useMemo<DeviceClass>(() => ({ inApp: inAppOf(navigator.userAgent), android: isAndroid(navigator.userAgent), lite: lite ? reason ?? 'user' : null }), [lite, reason]);
  useEffect(() => { if (device.lite) document.documentElement.dataset.lite = device.lite; else delete document.documentElement.dataset.lite; }, [device.lite]);
  return device;
}

/** While an export is open the full map is drawn, whatever the mode. */
export function useExportHold(exportOpen: boolean, setExportHold: (hold: boolean) => void) {
  // An export opened from the 2D map draws the full one (the 2D comes back when it closes).
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setExportHold is a state setter, stable
  useEffect(() => setExportHold(exportOpen || isExportLink(firstLink())), [exportOpen]);
}
