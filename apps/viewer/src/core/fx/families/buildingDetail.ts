import { n, b, sel, type FxFamily } from '../params';

export const family: FxFamily = { id: 'buildingDetail', label: 'Building detail: parapets, cornice, palette, rooftop objects (needs fx.realFacade)', params: [
    b('fx.buildingDetail.enabled', 'on'), sel('fx.buildingDetail.parapet', 'parapets (tagged flat roofs / every flat-drawn roof, decorative)', ['off', 'tagged', 'flat']),
    n('fx.buildingDetail.parapetHeight', 'parapet height m', 0.3, 1.8, 0.05), n('fx.buildingDetail.parapetWidth', 'parapet thickness m', 0.15, 0.8, 0.05),
    n('fx.buildingDetail.cornice', 'cornice ledge m out (0 = none; decorative)', 0, 0.8, 0.05), n('fx.buildingDetail.corniceHeight', 'cornice height m', 0.15, 1, 0.05),
    sel('fx.buildingDetail.palette', 'wall colours (tagged only / tagged then decorative plasters)', ['off', 'real', 'decorative']),
    n('fx.buildingDetail.clutter', 'rooftop objects density (decorative)', 0, 1, 0.05), n('fx.buildingDetail.near', 'geometry on the nearest N buildings', 0, 6000, 100), n('fx.buildingDetail.minZoom', 'geometry from zoom', 13, 18, 0.5),
  ] };
