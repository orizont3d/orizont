// Automatic quality on the map: the governor fed by the map's own render events, the level kept per map for the
// Three.js layers to read (bloom: the cheap Dual Kawase from level 1, none from level 3; rain, snow, clouds and height
// fog from 3), the pixel ratio set by level. An export draws at level 0: the exporter marks the map while it records.
import { useEffect, useRef } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import { Governor, pixelRatioAt, type QualityLook } from '../core/quality';
import { chooseTier, gpuNameOf, gpuParam, settleTier, TIER_FLOOR, type TierChoice } from '../core/gpu-tier';
import { GPU_TIER_ON, tierLevel } from '../core/gpu-tier-flag';

const levelOf = new WeakMap<MLMap, number>();
const exporting = new WeakSet<MLMap>();

const floorOf = new WeakMap<MLMap, number>();

/** Whether a layer that goes at `level` is left out now (never during an export). */
export const qualityLevel = (m: MLMap | undefined) => (!m || exporting.has(m) ? 0 : Math.max(levelOf.get(m) ?? 0, floorOf.get(m) ?? 0));
export const dropped = (m: MLMap | undefined, level: number) => !!m && !exporting.has(m) && Math.max(levelOf.get(m) ?? 0, floorOf.get(m) ?? 0) >= level;

/** A level the map never goes above, whatever the frame rate (the light mode, an app's browser); its pixel ratio
 *  set at once. 0 lifts it. An export still draws everything. */
export function qualityFloor(m: MLMap, level: number, device = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1) {
  if (level > 0) floorOf.set(m, level); else floorOf.delete(m);
  if (!exporting.has(m)) m.setPixelRatio(pixelRatioAt(Math.max(level, levelOf.get(m) ?? 0), device));
  m.triggerRepaint();
}

/** The exporter's marks: the export draws everything, at the ratio it sets itself. */
export function exportBegins(m: MLMap) { exporting.add(m); }
export function exportEnds(m: MLMap) { exporting.delete(m); }

export function useQuality(map: MLMap | null, look: QualityLook, onLevel?: (level: number, fps: number | null) => void) {
  useEffect(() => {
    if (!map || !look.auto) return;
    const device = window.devicePixelRatio || 1;
    const g = new Governor(look);
    // Wall-clock frame times: this measures the device, it never draws anything into a frame.
    const onRender = () => {
      if (exporting.has(map)) return;
      const level = g.frame(performance.now() / 1000);
      if (level === null) return;
      levelOf.set(map, level);
      map.setPixelRatio(pixelRatioAt(Math.max(level, floorOf.get(map) ?? 0), device));
      onLevel?.(level, g.fps);
      map.triggerRepaint();
    };
    map.on('render', onRender);
    return () => {
      map.off('render', onRender);
      // Off: everything back.
      if ((levelOf.get(map) ?? 0) > 0) { levelOf.set(map, 0); map.setPixelRatio(pixelRatioAt(floorOf.get(map) ?? 0, device)); map.triggerRepaint(); }
    };
  }, [map, look.auto, look.low, look.high, look.maxLevel, onLevel]);
}

// The GPU tier (core/gpu-tier.ts) as a floor under the level, from the first frame. `?gpu=low|mid|high` is read once
// at load (the app rewrites the link as Play moves). An unknown GPU starts at mid and is settled by ~2 s of frames
// while the map draws.
const GPU_PARAM = typeof window !== 'undefined' && window.location ? gpuParam(window.location.search) : null;

export const gpuTierOf = new WeakMap<MLMap, TierChoice & { gpu: string | null }>();

/** `onSettled`: told once when the frame measure has settled a GPU it could not name (the light 2D mode may follow
 *  on a phone, core/lite-mode.ts slowAfterMeasure). */
export function useGpuTier(map: MLMap | null, device: { lite: string | null; inApp: string | null }, onSettled?: (choice: TierChoice) => void, on: boolean = GPU_TIER_ON) {
  const settled = useRef(onSettled); settled.current = onSettled;
  useEffect(() => {
    // Off without `?f=gpu-tier` or `?gpu=` (core/gpu-tier-flag.ts): no floor, no measure, no console line
    if (!map || !on) return;
    const canvas = map.getCanvas();
    // the map canvas's own context (asking for the kind it already has returns it; nothing new is made)
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null;
    const gpu = gpuNameOf(gl);
    let choice = chooseTier({ param: GPU_PARAM, lite: device.lite, inApp: device.inApp, gpu });
    const apply = () => {
      gpuTierOf.set(map, { ...choice, gpu });
      (window as unknown as { __odGpu?: unknown }).__odGpu = { ...choice, gpu, floor: TIER_FLOOR[choice.tier] };
      qualityFloor(map, TIER_FLOOR[choice.tier]);
      console.info(`[gpu] tier ${choice.tier} (${choice.source}${choice.provisional ? ', measuring' : ''}): ${gpu ?? 'GPU name not given'}`);
    };
    apply();
    if (!choice.provisional) return () => { qualityFloor(map, 0); };
    // the measure: frames only while the map really draws; never during an export
    const g = new Governor({ auto: true, low: 0, high: Infinity, maxLevel: 0 });
    const onRender = () => {
      if (exporting.has(map)) return;
      g.frame(performance.now() / 1000);
      if (g.fps === null) return;
      map.off('render', onRender);
      choice = settleTier(choice, g.fps);
      apply();
      settled.current?.(choice);
    };
    map.on('render', onRender);
    return () => { map.off('render', onRender); qualityFloor(map, 0); };
  }, [map, device.lite, device.inApp, on]);
}

export const tierQualityLevel = (m: MLMap | undefined, on: boolean = GPU_TIER_ON): number => tierLevel(qualityLevel(m), on);
