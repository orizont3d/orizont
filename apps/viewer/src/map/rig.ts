// Camera rig: the camera follows a target with damping, frame by frame, through jumpTo. Used for the slow
// drift during a story step today and for the scroll mode, where the target is set by the scroll
// position. The user's hand always wins: any pointer, wheel or key on the map stops the rig.
import type { Map as MLMap } from 'maplibre-gl';
import type { Camera } from '../core/types';
import { to2d } from '../core/lite-camera';
import { liteOn } from '../core/lite-mode';

const STOP_EVENTS = ['mousedown', 'touchstart', 'wheel'] as const;

export class CameraRig {
  private raf = 0;
  private last = 0;
  private target?: Camera;
  private damping = 4;
  private driftRate = 0;
  private m: MLMap;

  constructor(m: MLMap) {
    this.m = m;
    for (const e of STOP_EVENTS) m.getCanvas().addEventListener(e, this.stop, { passive: true });
    m.getContainer().addEventListener('keydown', this.stop);
  }

  /** Glide towards `cam`; `damping` per second (4 = settles in about a second). */
  follow(cam: Camera, damping = 4) {
    // On the flat map the target is the camera's flat view (the glide itself never asks for a tilt).
    this.target = liteOn() ? to2d(cam, cam) : cam;
    this.damping = damping;
    this.start();
  }

  /** Turn slowly around the current centre, in degrees per second: one long linear MapLibre animation, so the map
   *  counts as moving the whole time (no idle, no recount of the list on every frame) and renders smoothly. */
  drift(degreesPerSecond: number) {
    // A map that stays north up has nothing to turn.
    if (liteOn()) return;
    this.driftRate = degreesPerSecond;
    const minutes = 10;
    this.m.rotateTo(this.m.getBearing() + degreesPerSecond * 60 * minutes, { duration: minutes * 60 * 1000, easing: (t) => t, essential: false });
  }

  stop = () => {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.target = undefined;
    if (this.driftRate) { this.driftRate = 0; this.m.stop(); }
  };

  get active() { return this.raf !== 0 || this.driftRate !== 0; }

  dispose() {
    this.stop();
    for (const e of STOP_EVENTS) this.m.getCanvas().removeEventListener(e, this.stop);
    this.m.getContainer().removeEventListener('keydown', this.stop);
  }

  private start() {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const m = this.m;
    if (this.target) {
      const k = 1 - Math.exp(-this.damping * dt);
      const c = m.getCenter();
      const t = this.target;
      const dBearing = ((t.bearing - m.getBearing() + 540) % 360) - 180;
      const next = {
        center: [c.lng + (t.lng - c.lng) * k, c.lat + (t.lat - c.lat) * k] as [number, number],
        zoom: m.getZoom() + (t.zoom - m.getZoom()) * k,
        bearing: m.getBearing() + dBearing * k,
        pitch: m.getPitch() + (t.pitch - m.getPitch()) * k,
      };
      m.jumpTo(next);
      const settled = Math.abs(t.lng - next.center[0]) < 1e-6 && Math.abs(t.lat - next.center[1]) < 1e-6
        && Math.abs(t.zoom - next.zoom) < 1e-3 && Math.abs(dBearing) < 0.01 && Math.abs(t.pitch - next.pitch) < 0.01;
      if (settled) { m.jumpTo({ center: [t.lng, t.lat], zoom: t.zoom, bearing: t.bearing, pitch: t.pitch }); this.target = undefined; }
    }
    if (this.target) this.raf = requestAnimationFrame(this.tick);
    else this.raf = 0;
  };
}
