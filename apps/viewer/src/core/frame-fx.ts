// The step fx keys drawn only on the clip's frame, the overlay or the panels, never by the map's layers
// (map/step-plan.ts FRAME_FX leaves them out of the map's keys; map/step-plan.test.ts checks on the sources that no
// file of map/, three/ or modules/ reads them). Kept out of map/ so the map code names none of them.
export const FRAME_ONLY_FX: readonly string[] = ['clipMap', 'frameNote', 'sunWarmth', 'legendNone', 'lensFlare', 'cultureSky', 'windGL', 'trailList',
  'distortedPixels', 'projectionMorph', 'projectionExplorer', 'minorLabels', 'photoIdsTall', 'circleScaleFor', 'trackZoomFor', 'enterMarker',
  'liveSnapshot', 'stereoPlane', 'northDiagram', 'convergenceField', 'areaSquares', 'clujSlide', 'photosAt', 'rideFilm', 'isoLabels',
  'noiseAgreement', 'chart2', 'stepLegendAfter', 'infoAfter', 'chartOnly', 'nightVeil', 'greenWaterfall', 'skySparkle',
  'lineAfterLanding', 'legendOut', 'illustrativeLabel', 'liveLayers'];
