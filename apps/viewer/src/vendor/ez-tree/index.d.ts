// Types for the vendored ez-tree generator (the parts this app uses).
import type * as THREE from 'three';
export class TreeOptions { seed: number; type: string; bark: Record<string, unknown>; branch: Record<string, unknown>; leaves: Record<string, unknown>; copy(source: unknown): void }
export class Tree extends THREE.Group {
  options: TreeOptions;
  branchesMesh: THREE.Mesh;
  leavesMesh: THREE.Mesh;
  constructor(options?: TreeOptions);
  loadFromJson(json: unknown): void;
  generate(): void;
}
export const BarkType: Record<string, string>;
export const Billboard: Record<string, string>;
export const LeafType: Record<string, string>;
export const TreeType: Record<string, string>;
