import { b, type FxFamily } from '../params';

/** The buildings the estimated water reaches, in cyan, when it reaches them (map/flood-scene-hit.ts). */
export const family: FxFamily = { id: 'floodSceneHit', label: 'Buildings the estimated water reaches (cyan)', params: [b('fx.floodSceneHit.enabled', 'on')] };
