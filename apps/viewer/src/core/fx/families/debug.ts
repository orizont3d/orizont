import { sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'debug', label: "How it's made views", params: [sel('fx.debug.view', '3D layers as', ['off', 'wireframe', 'normals', 'layers', 'depth', 'uv'])] };
