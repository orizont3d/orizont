// What the link and the build ask for, read once when the app loads (the app rewrites the link as it runs).
import { places } from '../core/config';
import { debugParam } from '../core/debug-flags';
import { shownOnHome } from '../core/home-places';
import { PUBLIC_PLACES_IN_LIST, isListedCity } from '../core/place-tree';
import { PUBLIC } from '../core/public-build';
import { simpleUiOn } from '../core/ui-simple';
import { gpuLayerFlags } from '../three/gpu/layer-spec';
import { TOOLS_ON } from '../ui/incubator-tools';
import { editorFlagOn } from '@orizont3d/core/commands/shared';
import { flagsOf } from '@orizont3d/data/flagged-modules';
import { DRAPE_FLAG, drapeOn } from '../core/drape-flag';
import { SLOPE_BUILDINGS_FLAG, slopeBuildingsOn } from '../core/slope-buildings-flag';
import { PODURI_FLAG, poduriOn } from '../core/poduri-flag';
import { EXT_SEARCH_FLAG, extSearchOn } from '../core/cautare-extinsa-flag';
import { FIX_OSM_FLAG, fixOsmOn } from '../core/fix-osm-flag';
import { STORY_BLOCKS_FLAG, storyBlocksOn } from '../core/story-blocks-flag';
import { readGeneratorFlag } from '../core/generator-flag';
import { readSabloane30Flag } from '../core/sabloane-30-flag';
import { END_SERIAL_FLAG, endSerialOn } from '../core/end-prep-serial';
import { FLOW_FLAG, flowOn } from '../core/flow-flag';
import { EPOCI_FLAG, epociOn } from '../core/epoci-flag';
import { GOOGLE_SIGNIN_FLAG, googleSignInOn } from '../core/google-signin-flag';
import { GLOBE_SEA_FLAG, globeSeaOn } from '../core/globe-sea-flag';
import { GLOBE_F2_FLAG, globeF2On } from '../core/globe-f2-flag';
import { STORY_PAGE_FLAG, oldStoryOn } from '../core/story-page-flag';

/** ?fxdebug=1, read once at load: the app rewrites the link as Play moves, which would drop it. Never in the public
 *  build (core/debug-flags.ts). */
export const FXDEBUG = debugParam('fxdebug') === '1';
/** `?f=editor-harta`: the drawing order of the active modules can be edited. Never in the public build, like
 *  `?f=curgere`, `?f=epoci` below. */
export const ORDER_FLAG = import.meta.env.VITE_PUBLIC !== '1' && editorFlagOn();
/** Only with ?f=geo-istorie (core/flagged-modules.ts); off by default. */
export const GEO_FLAG = TOOLS_ON && flagsOf(typeof location !== 'undefined' ? location.search : '').includes('geo-istorie');
/** 3D Tiles and three.js's native splats on the GPU overlay, only with ?f=tiles3d (and &tiles=...) or ?f=splat-gpu. */
export const GPU_FLAGS = gpuLayerFlags(typeof location !== 'undefined' ? location.search : '');
/** The simple interface is the default (core/ui-simple.ts); `?f=ui-vechi` brings the old layout back, and the clip and
 *  export pages keep it. */
export const SIMPLE = simpleUiOn();
/** The places the lists and the start globe show: in the simple interface only PUBLIC_PLACES_IN_LIST (every place
 *  still opens from its link). */
export const inList = (id: string) => (PUBLIC ? isListedCity(places[id]) : SIMPLE ? PUBLIC_PLACES_IN_LIST.includes(id) : shownOnHome(places[id]));
/** `?f=drapare` and `?f=cladiri-panta` (buildings on a slope): off without them. */
DRAPE_FLAG.enabled = drapeOn(typeof location !== 'undefined' ? location.search : '');
SLOPE_BUILDINGS_FLAG.enabled = slopeBuildingsOn(typeof location !== 'undefined' ? location.search : '');
/** `?f=poduri`: the Cluj bridges by type (core/bridge-model.ts); off without it. */
PODURI_FLAG.enabled = poduriOn(typeof location !== 'undefined' ? location.search : '');
/** `?f=cautare-extinsa`: the search's extension (what is sold where, by bus, the price); off without it. */
EXT_SEARCH_FLAG.enabled = extSearchOn(typeof location !== 'undefined' ? location.search : '');
/** `?f=osm`: "Fix on OSM" on the building card (iD on the element, an OSM note); on at launch (FIX_OSM_DEFAULT). */
FIX_OSM_FLAG.enabled = fixOsmOn(typeof location !== 'undefined' ? location.search : '');
/** `?f=story-blocks`: a story read by scrolling is the story-blocks sidecar driving the map; off without it. */
STORY_BLOCKS_FLAG.enabled = storyBlocksOn(typeof location !== 'undefined' ? location.search : '');
/** `?f=generator&gen=<seed>` (P5): a generated story, built in memory; off without the flag, never in the public build. */
if (import.meta.env.VITE_PUBLIC !== '1') readGeneratorFlag(typeof location !== 'undefined' ? location.search : '');
/** `?f=sabloane-30&sablon=<day>&place=<id>`: a day of the series as a template for any place, built in memory; off
 * without the flag, never in the public build. */
if (import.meta.env.VITE_PUBLIC !== '1') readSabloane30Flag(typeof location !== 'undefined' ? location.search : '');
/** `?f=end-serial`: Play's end card is prepared before an overlay makes its own WebGL context; off without it. */
END_SERIAL_FLAG.enabled = endSerialOn(typeof location !== 'undefined' ? location.search : '');
/** `?f=curgere`: the flood flow direction along the river, a layer of its own (ui/FlowPanel.tsx); off without it. */
FLOW_FLAG.enabled = import.meta.env.VITE_PUBLIC !== '1' && flowOn(typeof location !== 'undefined' ? location.search : '');
/** `?f=epoci`: the old Kolozsvar sheet draped on the terrain (ui/EpociPanel.tsx); off without it. */
EPOCI_FLAG.enabled = import.meta.env.VITE_PUBLIC !== '1' && epociOn(typeof location !== 'undefined' ? location.search : '');
/** `?f=mare-glob` (C-18): the sea on the small globe's dark face (end card, clip disc); off without it. */
GLOBE_SEA_FLAG.enabled = globeSeaOn(typeof location !== 'undefined' ? location.search : '');
/** `?f=glob-f2`: the start globe's "could be made" count, the last zone and the hover state; off without it. */
GLOBE_F2_FLAG.enabled = globeF2On(typeof location !== 'undefined' ? location.search : '');
/** An opened day runs the examples' own story page; a dev build keeps the app's old Story with `?f=story-vechi` (never
 *  in the public build). */
STORY_PAGE_FLAG.enabled = !oldStoryOn(typeof location !== 'undefined' ? location.search : '');
/** Seconds of the flight from the start globe down to a picked place. */
export const HOME_FLIGHT_S = 10;
/** `?f=google`: the "Sign in with Google" button in the sign-in dialog; off without it. */
GOOGLE_SIGNIN_FLAG.enabled = googleSignInOn(typeof location !== 'undefined' ? location.search : '');
