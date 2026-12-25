import * as THREE from 'three';
import { Cloud as Puff, Clouds as PuffGroup } from '@pmndrs/vanilla';
import type { Cloud, Clouds } from '../core/clouds';

export interface CloudPuffs {
  group: PuffGroup;
  /** Mirrors `list` (local metres; `up` = the scene's up axis) into the pool, scaled from the look. */
  sync: (list: Cloud[], up: 'y' | 'z', look: Clouds, color: string) => void;
  /** Faces the puffs to `camera` at time `t` (seconds). */
  update: (camera: THREE.Camera, t: number) => void;
  dispose: () => void;
}

/** `material`: the puffs' material class on another renderer. */
export function cloudPuffs(texture: THREE.Texture, limit = 1600, castShadow = false, material?: new () => THREE.Material): CloudPuffs {
  const group = new PuffGroup({ texture, limit, frustumCulled: false, ...(material ? { material: material as never } : {}) });
  group.instance.frustumCulled = false;
  if (castShadow) {
    group.instance.castShadow = true;
    (group.cloudMaterial as THREE.Material & { alphaTest: number }).alphaTest = 0.3;
  }
  const pool = new Map<number, Puff>();
  return {
    group,
    sync(list, up, look, color) {
      const seen = new Set<number>();
      for (const c of list) {
        seen.add(c.seed);
        let puff = pool.get(c.seed);
        if (!puff) {
          puff = new Puff({ seed: c.seed * 1000, segments: Math.round(look.segments), concentrate: 'outside', volume: c.size * look.puff, smallestVolume: 0.3, growth: c.size * 0.03, speed: 0.15, fade: 0, opacity: c.opacity, color: new THREE.Color(color) });
          // The cloud's box: wide and shallow, in the scene's axes.
          puff.bounds.set(c.size * 0.5, up === 'z' ? c.size * 0.35 : c.size * 0.12, up === 'z' ? c.size * 0.12 : c.size * 0.35);
          puff.updateCloud();
          pool.set(c.seed, puff);
          group.add(puff);
        }
        puff.color.set(color);
        // The opacity follows the field (a disc cloud fades in and out at its chord's ends, core/disc-clouds.ts).
        if (Math.abs(puff.opacity - c.opacity) > 1e-3) { puff.opacity = c.opacity; for (const st of (puff as unknown as { cloudStateArray: { opacity: number }[] }).cloudStateArray) st.opacity = c.opacity; }
        if (up === 'z') puff.position.set(c.x, c.y, c.alt); else puff.position.set(c.x, c.alt, -c.y);
        puff.rotation.set(0, 0, 0);
        puff.updateMatrixWorld();
      }
      for (const [seed, puff] of pool) if (!seen.has(seed)) { group.remove(puff); pool.delete(seed); }
    },
    update: (camera, t) => group.update(camera, t, 0),
    dispose: () => { group.instance.geometry.dispose(); (group.cloudMaterial as THREE.Material).dispose(); texture.dispose(); },
  };
}
