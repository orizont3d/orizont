// First, the private pieces' registration (an empty module in the public build; core/private-slots.ts).
import 'virtual:od-private';
import { privateLazy, privateReady } from './core/private-slots';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { TOOLS_ON, SharedPage, startVerify } from './ui/incubator-tools';
import { loadContent } from './core/load-content';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { takeDataFail, takeError } from './core/errors';
import { seenOf } from './core/error-code';
import { reloadAfterUpdate } from './core/chunk-error';
import { onDataUnavailable } from '@orizont3d/data/get-data';
import { startVitals } from './core/vitals';
import { stillChosen } from './core/motion';
import { applyTargets44, applyTextFloor } from './core/text-floor';
import { profileRoute } from './core/city-profile';
import { RegionalAnalysis, regionalRoute } from './core/regional-flag';
import { privateRoute } from './core/private-routes';   // empty in the viewer: an app built on it registers its pages
import { storyPageRoute } from './core/story-page-flag';
import { readFromStory } from './core/from-story';
privateReady();   // every module above is evaluated, the registration with them: an empty slot draws nothing at once

// The browser keeps 250 Resource Timing entries by default, so the end card's weight (core/weight.ts dataBytes)
// summed only the first requests of a tiled day. Room for every request of a clip, from the first one.
try { performance.setResourceTimingBufferSize(20_000); } catch { /* an old browser: the weight may be low, as before */ }
// `from-story` (back from a story's page to its place's open list, core/from-story.ts) read and taken out of the
// address before the app rewrites the link, so no link the app writes or shares carries it.
readFromStory();
// `&perf=1` read before the app rewrites the link (core/perf.ts reads this mark).
if (new URLSearchParams(location.search).get('perf') === '1') (window as unknown as { __odPerfOn?: boolean }).__odPerfOn = true;
// `?bench=1` (the network bench, map/net-bench.ts, a lazy chunk) read here for the same reason.
if (new URLSearchParams(location.search).get('bench') === '1') (window as unknown as { __odBenchOn?: boolean }).__odBenchOn = true;

// `?verify=1` reads the effective paint of the coded layers and compares it with their specs (src/ops/encoding);
// nothing loads without it. read here, before the app rewrites the link: the flag for every module that checks itself
// (ui/ClipPreview.tsx: the frame's panels, squeezed texts)
if (new URLSearchParams(location.search).get('verify') === '1') (window as unknown as { __odVerifyOn?: boolean }).__odVerifyOn = true;
if (new URLSearchParams(location.search).get('verify') === '1') void startVerify().catch(() => {});

// LCP, INP and CLS measured in the page (core/vitals.ts), kept on window.__odVitals, never sent anywhere.
startVitals();
const VITALS_URL = import.meta.env.VITE_VITALS_URL as string | undefined;
if (VITALS_URL) { const search = location.search; void import('./core/vitals-send').then((m) => m.startVitalsBeacon({ search, url: VITALS_URL })).catch(() => {}); }

// Errors nobody caught: kept for the notice over the map (core/errors.ts). With VITE_VITALS_URL, also a short report
// to the same Worker (core/error-report.ts: message, file and line, page path, browser and device type; 5 per visit at
// most). Without the URL the build drops this line and the module.
if (VITALS_URL) void import('./core/error-report').then((m) => m.installErrorReports({ url: VITALS_URL })).catch(() => {});
// What the visitor sees is a sentence and a reference code computed from the same fields as the report.
window.addEventListener('error', (e) => takeError(seenOf(e), Date.now()));
window.addEventListener('unhandledrejection', (e) => takeError(seenOf(e), Date.now()));
// A part of the code a new version replaced (Vite's preload of a lazy part failed): one reload, guarded, no
// message (core/chunk-error.ts); when the guard says no, the error goes on to the notice or the boundary's card.
window.addEventListener('vite:preloadError', (e) => { if (reloadAfterUpdate()) e.preventDefault(); });
// A data file on the launch path that did not arrive (@orizont3d/data/get-data) is said in the same notice.
// Reported in a build that reports; a layer's file (`background`) never in the notice.
onDataUnavailable((f) => takeDataFail(f, Date.now()));

// The app's "Stop the animations" switch stops the CSS animations too.
if (stillChosen()) document.documentElement.classList.add('still');
// ?f=text12 lifts the interface's small text to 12 px for this visit (off by default).
applyTextFloor(document.documentElement, location.search);
// ?f=tinte44 moves the Tools column off the map's controls on a narrow screen (off by default).
applyTargets44(document.documentElement, location.search);

// The themes and the stories arrive as their own chunk, in parallel with the code; the app renders once they are
// in. The catalogue of the days:?zi=all or?zi=<story id> is a page of its own, not the map.
const params = new URLSearchParams(window.location.search);
const zi = params.get('zi');
const AnyCity = lazy(() => import('./ui/AnyCity').then((m) => ({ default: m.AnyCity })));
// The city profile, its own page, only with?f=profil&profil=<place>.
const CityProfile = lazy(() => import('./ui/CityProfile').then((m) => ({ default: m.CityProfile })));
const profil = profileRoute(window.location.search);
// The regional analysis page, its own page, only with?regional=1. Private by default; in the public build it neither
// mounts nor is built (core/regional-flag.ts: REGIONAL_PUBLIC, and the lazy RegionalAnalysis declared there, null in
// the public build).
const regional = regionalRoute(window.location.search);
const XrStatue = privateLazy('XrStatue');
const DayPages = lazy(() => import('./ui/DayPages').then((m) => ({ default: m.DayPages })));
// A shared project (`?shared=<id>`, adopt/conturi/SharedPage.tsx): read-only, the viewer under a small card.
const shared = TOOLS_ON ? params.get('shared') : null;   // The shared page is not in the public build; the link opens the app
// An export (or ?glcensus=1) counts the page's WebGL contexts before anything draws (core/gl-census.ts).
const census = params.has('export') || params.has('cut') || params.has('glcensus') ? import('./core/gl-census').then((m) => m.glCensus()).catch(() => {}) : Promise.resolve();
// The export's page without StrictMode, so the map mounts once (one MapLibre context, not two, beside the
// export's canvas and Three's); everywhere else StrictMode as before (it changes nothing in production).
const exporting = params.has('export') || params.has('cut');
// A day's link opens the examples' story page on a page of its own (no app, no app map); a story the app has no file
// for opens in the app as before (app/story-page-route.ts).
const storyPage = storyPageRoute(window.location.search);
void census.then(loadContent).then(async () => {
  if (storyPage && (await import('./app/story-page-route').then((m) => m.openStoryRoute(storyPage)))) return;
  const PrivatePage = privateRoute(params.get('studio'));   // `?studio=<name>`: a page only when one was registered under that name
  const tree = (
    <ErrorBoundary>
      {shared !== null ? <Suspense fallback={null}><SharedPage id={shared} lang={params.get('l') === 'en' || params.get('l') === 'ro' ? params.get('l') as 'en' | 'ro' : navigator.language.startsWith('ro') ? 'ro' : 'en'} renderMap={() => <App />} /></Suspense> : PrivatePage ? <Suspense fallback={null}><PrivatePage /></Suspense> : regional && RegionalAnalysis ? <Suspense fallback={null}><RegionalAnalysis search={window.location.search} /></Suspense> : profil ? <Suspense fallback={null}><CityProfile place={profil} lang={params.get('l') === 'en' ? 'en' : 'ro'} /></Suspense> : params.get('any') === '1' ? <Suspense fallback={null}><AnyCity lang={params.get('l') === 'en' ? 'en' : 'ro'} /></Suspense> : zi !== null ? <Suspense fallback={null}><DayPages id={zi} lang={params.get('l') === 'en' ? 'en' : 'ro'} /></Suspense> : params.get('xr') === 'statue' ? <Suspense fallback={null}><XrStatue lang={params.get('l') === 'en' ? 'en' : 'ro'} eye={params.get('eye') === '1'} /></Suspense> : <App />}
    </ErrorBoundary>
  );
  createRoot(document.getElementById('root')!).render(exporting ? tree : <StrictMode>{tree}</StrictMode>);
});
