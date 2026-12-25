import { driveStory } from '../core/drive-story';
import type { FxSource } from '../core/fx-sources';
import { drawnCapOf, drawnFromOf, drawnInputOf, drawnSourcesReady, setDrawnSources } from '../map/drawn-scene';
import { drapeDrawnSheet, sheetBuildings, undrapeDrawnSheet } from '../map/drawn-sheet';
import { circleOnScreen, sheetWindowOnScreen } from '../map/sheet-window';
import type { Dispatch, SetStateAction } from 'react';
import type { useStepMapFx } from './use-step-map-fx';
import type { useVideoExport } from './use-video-export';
import type { useTravel } from './use-travel';
import { VideoExport } from './lazy-views';
import type { AppView } from './view';
import type { StepLook } from './use-shown-theme';
import type { ApplyStoryStep } from './story-step';

interface ExportViewProps {
  view: AppView;
  exportOpen: boolean;
  setExportOpen: (open: boolean) => void;
  exporter: ReturnType<typeof useVideoExport>['exporter'];
  autoExport: ReturnType<typeof useVideoExport>['autoExport'];
  /** The drive's recording, when the export is of a drive or of a followed flight. */
  travel: ReturnType<typeof useTravel>;
  terrainBase: number | undefined;
  realSky: boolean;
  fxSrc: FxSource[];
  setStepLook: Dispatch<SetStateAction<StepLook>>;
  setExportStep: ReturnType<typeof useStepMapFx>['setExportStep'];
  applyStoryStep: ApplyStoryStep;
}

/** The video export of the open story or of a drive. The export sets each step's look on the app by itself. */
export function ExportView({ view, exportOpen, setExportOpen, exporter, autoExport, travel, terrainBase, realSky, fxSrc, setStepLook, setExportStep, applyStoryStep }: ExportViewProps) {
  const { state, lang, place, theme, looks, mapInst, manifest, story } = view;
  const { driveRec, setDriveRec, chaseLabel, setChaseLabel } = travel;
  return (
    <>
    {exportOpen && (story || driveRec) && <VideoExport exaggeration={terrainBase && state.projection !== 'globe' ? terrainBase * looks.terrain.exaggeration : undefined} phoneFrame={looks.phoneFrame} ascii={looks.ascii} weather={{ extracted: manifest?.clouds?.extracted }} realClouds={realSky} fxSources={fxSrc} showTimecode={looks.timecode.enabled} cardsLook={looks.cards} hud={looks.hud} revealLook={looks.reveal} nightVeil={looks.nightVeil} tiltShift={looks.tiltShift} grade={looks.grade} duotone={looks.duotone} tear={looks.tear.enabled ? { look: looks.tear, paper: looks.tear.paper || theme.palette.bg } : undefined} drawn={looks.drawn.enabled ? { look: looks.drawn, paper: looks.drawn.paper || theme.palette.bg, input: (lk = looks.drawn) => (mapInst ? drawnInputOf(mapInst, place.id, drawnCapOf(lk), drawnFromOf(lk)) : null), window: (at) => (mapInst ? (at ? circleOnScreen(mapInst, at) : sheetWindowOnScreen(mapInst, theme)) : null), ready: (lk = looks.drawn) => drawnSourcesReady(mapInst, place.id, lk), project: (ll) => { if (!mapInst) return null; const p = mapInst.project(ll); return [p.x, p.y]; }, unproject: (p) => { if (!mapInst) return null; const l = mapInst.unproject(p); return [l.lng, l.lat]; }, zoom: () => mapInst?.getZoom() ?? 0, preload: (ls) => { if (mapInst) for (const l of ls) setDrawnSources(mapInst, place, l as never); }, drape: (c, k) => { if (mapInst) { drapeDrawnSheet(mapInst, c, k); sheetBuildings(mapInst, place); } }, undrape: () => { if (mapInst) undrapeDrawnSheet(mapInst); } } : undefined} drive={exportOpen && driveRec ? driveRec : undefined} story={story ?? driveStory(place, driveRec?.kind, state, lang, chaseLabel ?? undefined)} manifest={manifest} exporter={exporter} lang={lang} auto={autoExport} onClose={() => { setExportOpen(false); setDriveRec(null); setStepLook(null); setExportStep(null); setChaseLabel(null); }}
      applyStep={story ? (st) => applyStoryStep(story, st) : undefined} />}
    </>
  );
}
