// The two fullscreen quad layers (UV lamp, lens drops) draw on the map's shared renderer, which outlives them: when a
// layer leaves the map its quad's geometry and material are freed there, and a layer added again draws as before
// (three.js makes them again on the next draw).
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { UV_LAMP } from '../core/uv-lamp';
import { UvLampLayer } from './uv-lamp-layer';
import { LensDropsLayer } from './lens-drops-layer';

const quadOf = (layer: object) => (layer as { quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> }).quad;

describe('the quad layers free their GPU objects when they leave the map', () => {
  for (const [name, make] of [['UV lamp', () => new UvLampLayer({ ...UV_LAMP, enabled: true })], ['lens drops', () => new LensDropsLayer(0.5, 1)]] as const) {
    it(`${name}: geometry and material disposed on remove, the layer usable again`, () => {
      const layer = make();
      const quad = quadOf(layer);
      const geo = vi.spyOn(quad.geometry, 'dispose'), mat = vi.spyOn(quad.material, 'dispose');
      // No GL context in the test: the layer was never added, so it has no map and no renderer to let go.
      layer.onRemove();
      expect(geo).toHaveBeenCalledTimes(1);
      expect(mat).toHaveBeenCalledTimes(1);
      // The same quad stays in the scene: added again, three.js uploads it again on its first draw.
      expect(quadOf(layer)).toBe(quad);
    });
  }
});
