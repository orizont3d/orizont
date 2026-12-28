// The elements a step may show, each drawn by one piece of code for both ways to follow a story: the Video draws them
// on its frame, Story draws the same ones where the reading keeps them. `home` is that place:
//   map    at its place on the map (it belongs to the ground, or to the light over it);
//   card   docked in the step's reading card, in the order of this list;
//   text   the card's own words, as text (their moment from the same functions);
//   legend the page's legend, at the map's top right;
//   place  in the step's card too, but as the page's own element: it needs its controls (a picture's or a film's text and
//          player, a question's buttons);
//   page   the page's own controls or credits: the element is one of the approved exceptions, named by `exception`.
// `type` is the element's kind in the story format; `fields` the story's fields that ask for it (scope.name).
export type ElementHome = 'map' | 'card' | 'place' | 'text' | 'legend' | 'page';
export type ElementType = 'text' | 'chart' | 'media' | 'legend' | 'layer' | 'ride' | 'label' | 'callout' | 'panel' | 'camera' | 'clock' | 'effect';
export interface StepElementSpec { type: ElementType; home: ElementHome; fields: readonly string[]; exception?: 'title' | 'sources' | 'scale' | 'brand' | 'north' | 'legendCard' | 'key' }

const map = (type: ElementType, ...fields: string[]): StepElementSpec => ({ type, home: 'map', fields });
const card = (type: ElementType, ...fields: string[]): StepElementSpec => ({ type, home: 'card', fields });
const place = (type: ElementType, ...fields: string[]): StepElementSpec => ({ type, home: 'place', fields });
const text = (...fields: string[]): StepElementSpec => ({ type: 'text', home: 'text', fields });
const legend = (...fields: string[]): StepElementSpec => ({ type: 'legend', home: 'legend', fields });
const page = (type: ElementType, exception: StepElementSpec['exception'], ...fields: string[]): StepElementSpec => ({ type, home: 'page', exception, fields });

export const STEP_ELEMENTS = {
  // the light and the ground
  veil: map('effect', 'step.veil'),
  nightVeil: map('effect'),
  sunWarmth: map('effect', 'fx.sunWarmth'),
  artGlobe: map('effect', 'clip.intro'),
  sheet: map('panel', 'clip.furniture', 'clip.penFinale', 'clip.annotations'),
  mapLabels: map('label', 'clip.zoneMap', 'fx.labels', 'fx.isoLabels', 'fx.minorLabels', 'clip.minorLabelsTall', 'fx.trailZone'),
  ride: map('ride', 'step.follow', 'fx.rideReveal', 'fx.rideLine', 'fx.rideSpeed', 'fx.rideFilm'),
  circuit: map('label', 'fx.circuit'),
  pointTo: map('callout', 'fx.pointTo'),
  photoBubbles: map('media', 'fx.photoIds', 'fx.photoIdsTall', 'fx.photosAt', 'fx.castel'),
  lensFlare: map('effect', 'fx.lensFlare'),
  splitLine: map('effect'),
  projectionMorph: map('effect', 'fx.projectionMorph'),
  convergenceField: map('effect', 'fx.convergenceField'),
  stereoPlane: map('effect', 'fx.stereoPlane'),
  splitScreen: map('effect', 'fx.trafficScenario'),
  leaderLabels: map('callout', 'fx.leaderLabels', 'fx.sectionBlock'),
  hazardMarks: map('effect', 'fx.quakePulses', 'fx.quakeHistory', 'fx.waveFronts', 'fx.feltSparks'),
  legendMarks: map('label', 'fx.cityLabels'),
  motionKit: map('callout', 'fx.motion'),
  mapNotes: map('callout', 'step.mapNotes'),
  decisionNotes: map('callout', 'fx.decisionNotes'),
  inside: map('panel', 'fx.stepInside'),
  mapPopup: map('panel'),
  walk: map('panel', 'fx.walkTour'),
  cursor: map('effect'),
  yearLabel: map('label', 'fx.reveal'),
  // laid over the whole map: their dots and circles leave their places on it
  districtPack: map('chart', 'step.districtPack'),
  petitionPack: map('chart', 'step.petitionPack'),
  unitDots: map('chart', 'step.unitDots'),
  // the walking minutes, on the box over the Video's meter bar (its own element: the bar is the page's)
  walkScale: map('panel', 'fx.walkScale'),
  // the whole frame's: the drawn titles, the end card on the terrain's outline, the opening and the ending (the map's
  // side of them in ui/clip-overlay/clip-end-view.ts)
  endTitles: map('panel', 'clip.endTitles'),
  silhouette: map('panel', 'story.card'),
  opening: map('effect', 'clip.opening'),
  ending: map('panel', 'clip.ending', 'clip.ringThumbs', 'story.flyOutLabels'),
  // the card's words
  chapter: text('step.chapter', 'step.chapterTitle', 'clip.chapterLabel', 'clip.chapterOnFirst'),
  line: text('step.short', 'step.overlay', 'step.subtitle'),
  info: text('step.info', 'fx.infoAfter'),
  frameNote: text('fx.frameNote'),
  // the card's panels, in reading order
  hook: card('text'),
  credit: card('text'),
  bigWords: card('text', 'step.heroFigure'),
  picture: place('media', 'step.image', 'step.veduta'),
  miniGlobe: card('panel', 'fx.miniGlobe'),
  miniMap: card('panel', 'step.miniMap'),
  overviewMap: card('panel', 'clip.zoneMap', 'fx.trailZone'),
  trailList: card('panel', 'fx.trailList'),
  elevation: card('chart', 'step.elevation'),
  chart: card('chart', 'step.chart', 'fx.chartBox', 'fx.chart2'),
  number: card('text', 'story.card'),
  compare: card('panel', 'story.card'),
  fact: card('text', 'story.card'),
  layersPanel: card('panel'),
  year: card('clock', 'clip.yearCounter'),
  hour: card('clock'),
  cartouche: card('panel', 'story.cartouche'),
  stamp: card('text', 'clip.everyStep'),
  conclusion: card('text', 'story.card'),
  label: card('text', 'step.label'),
  featureCard: card('panel', 'step.featureCard'),
  people: card('panel', 'step.people'),
  timecode: card('clock', 'clip.timecode', 'fx.timecode'),
  illustrative: card('text', 'step.follow'),
  satelliteYear: card('clock'),
  scaleCounter: card('panel', 'fx.scaleCounter'),
  scaleTiles: card('text', 'fx.scaleCounter'),
  scaleObjects: card('text', 'fx.scaleCounter'),
  zoomRail: card('panel', 'fx.scaleCounter'),
  sectionNotes: card('text', 'fx.sectionBlock'),
  sectionProfile: card('chart', 'fx.sectionBlock'),
  rankPanel: card('chart', 'fx.rankPanel'),
  walkClock: card('clock', 'step.walkClock'),
  figure: card('text', 'step.figure'),
  register: card('panel', 'step.register'),
  photoCard: card('media', 'step.photoCard'),
  historyCard: card('panel', 'step.historyCard'),
  kitCard: card('panel', 'step.kitCard'),
  heartCard: card('panel', 'step.heartCard'),
  areaSquares: card('panel', 'fx.areaSquares'),
  northDiagram: card('panel', 'fx.northDiagram'),
  clujSlide: card('panel', 'fx.clujSlide'),
  projectionExplorer: card('panel', 'fx.projectionExplorer'),
  waterfall: card('chart', 'fx.greenWaterfall'),
  pitches: card('panel', 'fx.pitches'),
  ask: place('panel', 'step.ask', 'fx.askMap'),
  quiz: place('panel', 'step.quiz', 'fx.quizMap'),
  timewalk: card('panel', 'fx.reveal'),
  epochBar: card('panel', 'step.epochBar'),
  weather: card('panel', 'clip.weather', 'fx.weatherDance'),
  // the page's legend
  specLegend: legend('fx.legend'),
  tourLegend: legend('clip.furniture'),
  stepLegend: legend('fx.stepLegend', 'fx.stepLegendAfter'),
  soundLegend: legend('fx.soundLegend'),
  layerLegend: legend('step.modules'),
  // the approved exceptions: the page has its own
  title: page('text', 'title', 'story.card', 'story.objective', 'story.challenge'),
  sources: page('text', 'sources', 'step.credits'),
  brand: page('text', 'brand'),
  scaleBar: page('panel', 'scale', 'fx.scaleBar'),
  north: page('panel', 'north', 'clip.north', 'step.compass'),
  legendCard: page('legend', 'legendCard', 'fx.clipMap'),
  key: page('legend', 'key', 'step.key'),
} as const satisfies Record<string, StepElementSpec>;
export type ElementId = keyof typeof STEP_ELEMENTS;
export const ELEMENT_IDS = Object.keys(STEP_ELEMENTS) as ElementId[];
export const homeOf = (id: ElementId): ElementHome => STEP_ELEMENTS[id].home;
/** The fields whose element the scene draws on the page (its cards' panels and words), by their own names: the page
 *  writes none of them a second time. */
export const SCENE_FIELDS: string[] = [...new Set(ELEMENT_IDS.filter((id) => ['card', 'text'].includes(homeOf(id)) && id !== 'line').flatMap((id) => (STEP_ELEMENTS[id].fields as readonly string[]).filter((f) => /^(step|fx)\./.test(f)).map((f) => f.slice(f.indexOf('.') + 1))))];
