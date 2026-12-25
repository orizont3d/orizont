import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { disposeScene } from './renderers';

describe('disposeScene', () => {
  const build = () => {
    const tex = new THREE.Texture();
    const geo = new THREE.BoxGeometry(), a = new THREE.MeshBasicMaterial({ map: tex }), b = new THREE.MeshBasicMaterial();
    const scene = new THREE.Scene();
    const group = new THREE.Group();
    group.add(new THREE.Mesh(geo, [a, b]));
    scene.add(group, new THREE.Mesh(new THREE.PlaneGeometry(), a));
    return { scene, tex, spies: [geo, a, b].map((x) => vi.spyOn(x, 'dispose')), texSpy: vi.spyOn(tex, 'dispose') };
  };

  it('frees geometries and every material, deep in the tree, but not the textures', () => {
    const { scene, spies, texSpy } = build();
    disposeScene(scene);
    for (const s of spies) expect(s).toHaveBeenCalled();
    expect(texSpy).not.toHaveBeenCalled();
  });

  it('with maps, the textures as well', () => {
    const { scene, texSpy } = build();
    disposeScene(scene, true);
    expect(texSpy).toHaveBeenCalled();
  });
});
