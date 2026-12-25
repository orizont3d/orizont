// The same 3D terrain and hillshade as `relief`, at its real scale (exaggeration 1), so no "relief xN" has
// to be said on the frame (CART-13 asks it only above 1).
import type { OdModule } from '../../apps/viewer/src/core/module.ts';
import relief from '../relief/index.ts';

const reliefReal: OdModule = { ...relief, id: 'relief-real', terrain: 1, title: { ro: 'Relief, la scară reală', en: 'Relief, at real scale' } };

export default reliefReal;
