import { Suspense } from 'react';
import { WalkOverlay } from './lazy-views';
import { setPath } from '../core/fx';
import { type OdModule, type Row } from '../core/module';
import { type Story } from '../core/stories';
import { MapOnlyRestore, useFrameKeys } from '../ui/MapOnly';
import { viewerBus } from '../core/viewer-bus';
import { TOOLS_ON, DrivePanel, Report, SplatDialog } from '../ui/incubator-tools';
import type { PlayState } from '../ui/PlayStory';
import type { Theme } from '../core/types';
import { StatusLabels } from '../ui/StatusLabels';
import { shownWidgets } from '../core/screen-widgets';
import { dataUrl } from '@orizont3d/data/data';
import { reportModules } from '../core/report';
import { text } from '../i18n';
import type { Dispatch, SetStateAction } from 'react';
import type { usePlaceReport } from './use-place-report';
import type { useToolPanels } from './use-tool-panels';
import type { useTravel } from './use-travel';
import { FpsMeter, KeysDialog, QuizTour, RideOffer, StatsCapsule, TravelBar, TunePanel } from './lazy-views';
import type { AppView } from './view';

interface AppOverlaysProps {
  view: AppView;
  tools: ReturnType<typeof useToolPanels>;
  travel: ReturnType<typeof useTravel>;
  frameKeys: ReturnType<typeof useFrameKeys>;
  /** `?stats=1`: the stats capsule. */
  statsOn: boolean;
  rows: Record<string, Row[]>;
  widgets: ReturnType<typeof shownWidgets>;
  inspected: OdModule | undefined;
  available: OdModule[];
  tuneOn: boolean;
  tuneQuery: string;
  baseTheme: Theme;
  tune: Partial<Theme>;
  setTune: Dispatch<SetStateAction<Partial<Theme>>>;
  clipView: boolean;
  still: boolean;
  exportOpen: boolean;
  setExportOpen: (open: boolean) => void;
  /** The walk's keys work (a walking step of a paused tour), and the stop answered in its popup. */
  walkKeysOn: boolean;
  answeredAt: number | null;
  stepIndex: number;
  stepOwn: Story['steps'][number] | undefined;
  moveTo: (i: number) => void;
  setPlay: Dispatch<SetStateAction<PlayState | null>>;
  accentGraphic: string;
  report: ReturnType<typeof usePlaceReport>['report'];
  setReport: ReturnType<typeof usePlaceReport>['setReport'];
}

/** The rest of what sits over the shell: the stats and the chapter title, the keys dialog and the tuning panel, the
 *  walk and the quiz of a story step, the travel modes (drive, ride, walk), the splat dialog and the place report. */
export function AppOverlays({ view, tools, travel, frameKeys, statsOn, rows, widgets, inspected, available, tuneOn, tuneQuery, baseTheme, tune, setTune, clipView, still, exportOpen, setExportOpen, walkKeysOn, answeredAt, stepIndex, stepOwn, moveTo, setPlay, accentGraphic, report, setReport }: AppOverlaysProps) {
  const { state, update, lang, place, theme, looks, manifest, reducedMotion, story, play } = view;
  const { splatOpen, setSplatOpen } = tools;
  const { driving, setDriving, setRiding, walkOpen, vehicleAsk, setVehicleAsk, vehicleNow, setVehicleNow, setDriveRec, travelPick, travelExit } = travel;
  const { mapOnly, toggleMapOnly, helpOpen, setHelpOpen, said } = frameKeys;
  return (
    <>
    {(statsOn || looks.stats.enabled) && <StatsCapsule lang={lang} objects={Object.entries(rows).filter(([id]) => state.modules.includes(id)).reduce((a, [, r]) => a + r.length, 0)} />}
    {looks.chapter.enabled && <p className="chapter-title" aria-hidden="true" style={{ fontSize: `clamp(36px, ${looks.chapter.size}vw, 160px)` }}>{(looks.chapter.text || place.name[lang]).replace(/\.?$/, '.')}</p>}
    {widgets.includes('labels') && !state.photo && <StatusLabels layer={inspected?.title[lang]} place={place.name[lang]} cam={state.cam} lang={lang} />}
    {tuneOn && clipView && !still && <Suspense fallback={null}><FpsMeter /></Suspense>}
    <MapOnlyRestore lang={lang} on={mapOnly} onBack={toggleMapOnly} said={said} />
    {helpOpen && <Suspense fallback={null}><KeysDialog lang={lang} onClose={() => setHelpOpen(false)} /></Suspense>}
    {tuneOn && <TunePanel key={tuneQuery} initialQuery={tuneQuery} run={viewerBus.execute.bind(viewerBus)} lang={lang} base={baseTheme} tune={tune} onChange={(path, v) => setTune((t) => setPath(t, path, v))} onReset={() => setTune({})} />}
    {/* The quiz played on the map on its steps, when the clip is not running (the clip draws its own). */}
    {walkKeysOn && story && <Suspense fallback={null}><WalkOverlay story={story} stepIndex={stepIndex} lang={lang} answered={answeredAt === stepIndex} /></Suspense>}
    {walkKeysOn && (
      // The walk's keys, shown while they work (the tour paused); the clip draws the same line
      <div role="note" className="walk-keys" style={{ position: 'absolute', right: 16, top: 72, zIndex: 5, display: 'flex', gap: 6, alignItems: 'center', padding: '6px 12px', borderRadius: 999, background: 'rgba(255,253,248,0.92)', color: '#3d5566', font: '500 13px Inter, system-ui, sans-serif', boxShadow: '0 1px 4px rgba(0,0,0,0.15)' }}>
        {[['W', 'S'], text(lang, 'shell.walkRoute'), ['A', 'D'], text(lang, 'shell.walkLook'), ['Shift'], text(lang, 'shell.walkFaster')].map((p, i) => Array.isArray(p)
          ? p.map((k) => <kbd key={`${i}${k}`} style={{ font: '700 12px Inter, system-ui, sans-serif', color: '#0f2a3a', background: '#fff', border: '1px solid #b8b0a0', borderRadius: 4, padding: '1px 6px' }}>{k}</kbd>)
          : <span key={i} style={{ marginRight: 6 }}>{p}</span>)}
      </div>
    )}
    {story && play && stepOwn && !clipView && !driving && !exportOpen && !state.photo && ['quiz', 'quizHook', 'quizResults', 'stepInside'].some((k) => (stepOwn.fx as Record<string, unknown> | undefined)?.[k]) && <Suspense fallback={null}><QuizTour story={story} stepIndex={stepIndex} lang={lang} reducedMotion={reducedMotion} onStep={moveTo} /></Suspense>}
    {TOOLS_ON && stepOwn?.ride && !driving && !state.photo && !exportOpen && <Suspense fallback={null}><RideOffer lang={lang} ride={stepOwn.ride} place={place}
      onRide={() => { const r = stepOwn.ride!; setRiding(false); setPlay(null); if (state.walk) update({ walk: undefined }); setDriving(true); setVehicleAsk(r.kind === 'challenge' ? { kind: 'car', challenge: true } : { kind: 'bike', at: r.at }); }} /></Suspense>}
    {(driving || (walkOpen && !play)) && !state.photo && <Suspense fallback={null}><TravelBar current={driving ? vehicleNow : 'walk'} hasWalk={!!(place.walk && place.sources.walk)} hasBike={!!place.sources.streets} lang={lang}
      onPick={travelPick} onExit={travelExit} /></Suspense>}
    {driving && <DrivePanel mini={state.photo ? undefined : { styleUrl: theme.basemap.style, accent: accentGraphic }} vehicle={vehicleAsk} onKind={setVehicleNow} capsule={looks.keys.enabled} signs={looks.driveSigns.enabled} place={place} cam={state.cam} lang={lang} reducedMotion={reducedMotion} onClose={() => setDriving(false)}
      onExport={(rec) => { setDriving(false); setDriveRec(rec); setExportOpen(true); }} />}
    {splatOpen && <SplatDialog entries={place.splats ?? []} resolve={dataUrl} place={place.name[lang]} lang={lang} reducedMotion={reducedMotion} onClose={() => setSplatOpen(false)} />}
    {report && <Report place={place} theme={theme} mods={reportModules(state.modules, available, manifest)} manifest={manifest} story={story} image={report.image} when={report.when} made={report.made} capture={report.capture} lang={lang} onClose={() => setReport(null)} />}
    </>
  );
}
