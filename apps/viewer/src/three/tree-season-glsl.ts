// - leafDrop (uLeaf): each leaf card (a quad of 4 vertices in vendor/ez-tree generateLeaf, so gl_VertexID / 4) has a
//   hash of its own and of its tree's place; the cards whose hash is above uLeaf are cut, the branches stay.
// - bloom (uBloom): a share of the cards turns white to light pink (cherry / apple blossom), each fading in over a
//   short range of the uniform so the crown fills progressively, not in one switch.
// - fresh (uFresh): towards the fresh spring green of species.ts LIGHT_LEAF.
// - autumn (uAutumn): each card towards one of yellow, rust or red, earlier or later by its hash.
import * as THREE from 'three';
import { SNOW_COVER_GLSL } from '../core/snow-cover';
import { LIGHT_LEAF } from './trees/species';
import { SEASON_NEUTRAL, type TreeSeasonState } from '../core/tree-season-dance';

/** The season's palette (sRGB): blossom white and pink, autumn yellow, rust and red, the snow. */
export const SEASON_COLORS = { blossomWhite: '#fbf6f2', blossomPink: '#f2bfd0', yellow: '#e3b23c', rust: '#b8612a', red: '#b5352a', snow: '#f4f7fb' };

const lin = (hex: string) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };

export const seasonUniforms = () => ({ uLeaf: { value: 1 }, uBloom: { value: 0 }, uFresh: { value: 0 }, uAutumn: { value: 0 }, uSnow: { value: 0 } });

/** The state written into a set's uniforms (null = neutral, the trees of every other day). */
export function writeSeason(u: { uLeaf: { value: number }; uBloom: { value: number }; uFresh: { value: number }; uAutumn: { value: number }; uSnow: { value: number } }, s: TreeSeasonState | null) {
  const v = s ?? SEASON_NEUTRAL;
  u.uLeaf.value = v.leaf; u.uBloom.value = v.bloom; u.uFresh.value = v.fresh; u.uAutumn.value = v.autumn; u.uSnow.value = v.snow;
}

/** Vertex (after begin_vertex, `ph` = the tree's place phase): the card's hash and the up component of the normal. */
export const SEASON_VERT = /* glsl */ `
      vLeafH = fract(sin(floor(float(gl_VertexID) / 4.0) * 12.9898 + fract(ph * 0.37) * 78.233) * 43758.5453);
      #ifdef USE_INSTANCING
        vUp = normalize(mat3(instanceMatrix) * objectNormal).z;
      #else
        vUp = objectNormal.z;
      #endif`;

export const SEASON_FRAG_HEAD = `uniform float uLeaf;\nuniform float uBloom;\nuniform float uFresh;\nuniform float uAutumn;\nuniform float uSnow;\nvarying float vLeafH;\nvarying float vUp;\n${SNOW_COVER_GLSL}\n`;

/** Leaves (after color_fragment): the drop, then fresh green, autumn, blossom. */
export const SEASON_LEAF = /* glsl */ `
      if (vLeafH >= uLeaf) discard;
      {
        float h2 = fract(vLeafH * 7.31), h3 = fract(vLeafH * 13.71), h4 = fract(vLeafH * 3.17);
        float shade = 0.86 + 0.24 * h4;
        diffuseColor.rgb = mix(diffuseColor.rgb, ${lin(LIGHT_LEAF)} * shade, 0.75 * uFresh);
        vec3 aut = h3 < 0.45 ? ${lin(SEASON_COLORS.yellow)} : (h3 < 0.75 ? ${lin(SEASON_COLORS.rust)} : ${lin(SEASON_COLORS.red)});
        diffuseColor.rgb = mix(diffuseColor.rgb, aut * shade, clamp(uAutumn * 1.6 - h2 * 0.6, 0.0, 1.0));
        float bl = clamp((uBloom * 0.7 - h4) * 12.0, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(${lin(SEASON_COLORS.blossomWhite)}, ${lin(SEASON_COLORS.blossomPink)}, h3), bl);
      }`;

/** Bark (after its streaks): the snow on the up-facing parts of the branches. */
export const SEASON_BARK = /* glsl */ `
      diffuseColor.rgb = mix(diffuseColor.rgb, ${lin(SEASON_COLORS.snow)}, 0.92 * snowCover(vec3(0.0, vUp, 0.0), uSnow * 5.0));`;
