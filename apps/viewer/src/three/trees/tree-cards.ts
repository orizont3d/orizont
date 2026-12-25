// The far trees as impostors. Each ez-tree variant is drawn once, by the layer's own renderer, into one atlas: a side
// view and a view from above, side by side in the variant's row. A far tree is then three quads (two crossed upright
// ones with the side view, one level one across the crown with the view from above): 6 triangles instead of ~2.300,
// and every far tree of a layer in one draw call. The pictures are the real variants (not a drawing), in the same
// light as the near trees; each card is shaded by the same hash of its place as the near tree's leaves.
import * as THREE from 'three';

/** The atlas: one row per variant, its side view in the left half, its view from above in the right half. */
export const CELL_PX = 256;
export interface AtlasCell { u: number; v: number; w: number; h: number }
/** Variant `i` of `n`'s rectangle in the atlas's uv (the left half the side view, the right half the top view). */
export const atlasCell = (i: number, n: number): AtlasCell => ({ u: 0, v: i / n, w: 1, h: 1 / n });
export const atlasSize = (n: number) => ({ width: CELL_PX * 2, height: CELL_PX * n });

/** The card: two upright quads crossed (x from -0.5 to 0.5, z from 0 to 1; uv in the left half) and one level quad at
 *  `crown` of the height (x, y from -0.5 to 0.5; uv in the right half). Scaled per tree by its instance matrix. */
export function cardGeometry(crown = 0.7): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const quad = (p: number[][], t: number[][]) => { const b = pos.length / 3; p.forEach((q) => pos.push(...q)); t.forEach((q) => uv.push(...q)); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  const side = [[0, 0], [0.5, 0], [0.5, 1], [0, 1]];
  quad([[-0.5, 0, 0], [0.5, 0, 0], [0.5, 0, 1], [-0.5, 0, 1]], side);
  quad([[0, -0.5, 0], [0, 0.5, 0], [0, 0.5, 1], [0, -0.5, 1]], side);
  quad([[-0.5, -0.5, crown], [0.5, -0.5, crown], [0.5, 0.5, crown], [-0.5, 0.5, crown]], [[0.5, 0], [1, 0], [1, 1], [0.5, 1]]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A variant's half-width (the larger of x and y) once grown to a height of 1: the card's width is twice this. */
export function halfWidth(bark: THREE.BufferGeometry, leaves: THREE.BufferGeometry): number {
  const b = new THREE.Box3();
  for (const g of [bark, leaves]) { if (!g.boundingBox) g.computeBoundingBox(); b.union(g.boundingBox!); }
  return Math.max(0.05, Math.abs(b.min.x), Math.abs(b.max.x), Math.abs(b.min.y), Math.abs(b.max.y));
}

/** The card's material: the atlas, cut at its alpha, each instance's rectangle from its `aCell` attribute; the shade
 *  through instanceColor. Linear in the target, so MeshBasicMaterial's own output conversion applies. */
export function cardMaterial(atlas: THREE.Texture): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ map: atlas, alphaTest: 0.5, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec4 aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = aCell.xy + uv * aCell.zw;\n#endif');
  };
  m.customProgramCacheKey = () => 'tree-card';
  return m;
}

/** Draws every variant's two views into `target` (one row each): an orthographic camera from the south for the side,
 *  from above for the top, the variant's own geometries with plain Lambert materials in the layer's light. Saves and
 *  restores nothing of MapLibre's: the caller runs it in prerender and resets the state after. */
export function bakeAtlas(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, variants: { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry; hw: number; leaf?: string; barkCol?: string }[], look: { bark: string; leaf: string }, leafMap: THREE.Texture | null, lights?: { sun: THREE.DirectionalLight; ambient: THREE.AmbientLight; hemi: THREE.HemisphereLight }, leafLift: { lift: number; fill: number } = { lift: 0, fill: 1 }) {
  const scene = new THREE.Scene();
  // The layer's own lights at the bake (the scene's sun when the layer follows it), else the fixed pair
  if (lights) scene.add(lights.sun.clone(), lights.ambient.clone(), lights.hemi.clone());
  else { const sun = new THREE.DirectionalLight('#ffffff', 1.0); sun.position.set(-0.4, -0.5, 1); scene.add(sun, new THREE.AmbientLight('#dfe6ff', 0.85)); }
  const barkMat = new THREE.MeshLambertMaterial({ color: look.bark });
  const leafMat = new THREE.MeshLambertMaterial({ color: look.leaf, side: THREE.DoubleSide, alphaTest: 0.5, map: leafMap });
  // the crown's occlusion (aAo) in the bake too, so a far card reads like the near tree
  // And the leaves' lift (the look's `lighten`, species.ts leafLight), as the near trees have it
  leafMat.onBeforeCompile = (sh) => {
    sh.uniforms.uLift = { value: leafLift.lift }; sh.uniforms.uFill = { value: leafLift.fill };
    sh.vertexShader = 'attribute float aAo;\nvarying float vAo;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vAo = aAo;');
    sh.fragmentShader = 'uniform float uLift;\nuniform float uFill;\nvarying float vAo;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vAo + (1.0 - vAo) * 0.8 * uLift;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.8 * uLift * uFill;');
  };
  leafMat.customProgramCacheKey = () => 'tree-card-bake-leaf-ao-lift';
  const cam = new THREE.OrthographicCamera(-1, 1, 1, 0, -10, 10);
  // with a render target three takes the scissor switch from the target itself, not from setScissorTest: without it
  // every cell's clear would wipe the whole atlas
  target.scissorTest = true;
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  variants.forEach((v, i) => {
    barkMat.color.set(v.barkCol ?? look.bark); leafMat.color.set(v.leaf ?? look.leaf);
    const bark = new THREE.Mesh(v.bark, barkMat), leaves = new THREE.Mesh(v.leaves, leafMat);
    scene.add(bark, leaves);
    for (const view of ['side', 'top'] as const) {
      const x = view === 'side' ? 0 : CELL_PX, y = i * CELL_PX;
      target.viewport.set(x, y, CELL_PX, CELL_PX); target.scissor.set(x, y, CELL_PX, CELL_PX);
      renderer.setRenderTarget(target);
      renderer.clear(true, true, false);
      if (view === 'side') { cam.left = -v.hw; cam.right = v.hw; cam.top = 1; cam.bottom = 0; cam.position.set(0, -5, 0); cam.up.set(0, 0, 1); }
      else { cam.left = -v.hw; cam.right = v.hw; cam.top = v.hw; cam.bottom = -v.hw; cam.position.set(0, 0, 5); cam.up.set(0, 1, 0); }
      cam.lookAt(0, 0, 0);
      cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      renderer.render(scene, cam);
    }
    scene.remove(bark, leaves);
  });
  target.scissorTest = false;
  target.viewport.set(0, 0, target.width, target.height); target.scissor.set(0, 0, target.width, target.height);
  renderer.setRenderTarget(null);
  barkMat.dispose(); leafMat.dispose();
}
