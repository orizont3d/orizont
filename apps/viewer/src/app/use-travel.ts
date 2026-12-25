import { useCallback, useState } from 'react';
import { flightLabel, pickTrack, recordingFromTrack, type FlightTrack } from '../core/flight-chase';
import { TOOLS_ON } from '../ui/incubator-tools';
import type { PlayState } from '../ui/PlayStory';
import type { AppState } from '../core/types';
import { dataUrl } from '@orizont3d/data/data';
import type { Travel } from '../core/travel-modes';
import type { Dispatch, SetStateAction } from 'react';
import type { Lang, Place } from '../core/types';


/** The ways to move through the place other than the map's own camera: the drive (car, plane, bike) and its
 *  recording for the export, the recorded ride, the walking tour, and a real flight followed. */
export function useTravel({ state, update, place, lang, setPlay, setExportOpen }: { state: AppState; update: (patch: Partial<AppState>) => void; place: Place; lang: Lang; setPlay: Dispatch<SetStateAction<PlayState | null>>; setExportOpen: (open: boolean) => void }) {
  const [ridingOn, setRiding] = useState(false);
  const riding = TOOLS_ON && ridingOn;
  // Drive / fly: the panel, and the recording handed to the video export.
  const [drivingOn, setDriving] = useState(false);
  const driving = TOOLS_ON && drivingOn;   // No drive in the public build, whoever asks (a tool, a mode, a step's ride)
  // F16: the travel bar: the vehicle it asks the drive panel for, and the one the panel drives.
  const [vehicleAsk, setVehicleAsk] = useState<{ kind: 'car' | 'plane' | 'bike'; at?: [number, number]; challenge?: boolean } | undefined>(undefined);
  const [vehicleNow, setVehicleNow] = useState<'car' | 'plane' | 'bike'>('car');
  const [driveRec, setDriveRec] = useState<import('../core/drive').Recording | null>(null);
  // The real flight followed, its label for the clip.
  const [chaseLabel, setChaseLabel] = useState<string | null>(null);
  const followFlight = async () => {
    const src = place.sources.flights;
    if (!src) return;
    const index = await fetch(dataUrl(src.url)).then((r) => (r.ok ? r.json() as Promise<{ days?: string[] }> : null)).catch(() => null);
    const days = index?.days ?? [];
    const day = days.find((d) => d === state.t?.slice(0, 10)) ?? days[days.length - 1];
    if (!day) return;
    const base = src.url.replace(/[^/]+$/, '');
    const data = await fetch(dataUrl(`${base}flights/${day}.json`)).then((r) => (r.ok ? r.json() as Promise<{ tracks: FlightTrack[] }> : null)).catch(() => null);
    const centre: [number, number] = state.cam ? [state.cam.lng, state.cam.lat] : place.center;
    const track = data ? pickTrack(data.tracks, centre) : null;
    const rec = track ? recordingFromTrack(track, centre) : null;
    if (!track || !rec) return;
    const start = track.pts.reduce((b, p) => (Math.hypot(p[0] - centre[0], p[1] - centre[1]) < Math.hypot(b[0] - centre[0], b[1] - centre[1]) ? p : b), track.pts[0])[4] - 10;
    setChaseLabel(flightLabel(track, Math.max(track.pts[0][4], start), lang));
    setDriving(false); setDriveRec(rec); setExportOpen(true);
  };
  const walkOpen = TOOLS_ON && !!state.walk && !!place.walk && !!place.sources.walk && !driving;
  const travelPick = useCallback((m: Travel) => {
    if (m === 'walk') { setDriving(false); update({ walk: true }); return; }
    if (state.walk) update({ walk: undefined });
    setRiding(false); setPlay(null); setDriving(true); setVehicleAsk({ kind: m });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.walk]);
  const travelExit = useCallback(() => { setDriving(false); update({ walk: undefined }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  return { chaseLabel, setChaseLabel, followFlight, riding, setRiding, driving, setDriving, vehicleAsk, setVehicleAsk, vehicleNow, setVehicleNow, driveRec, setDriveRec, walkOpen, travelPick, travelExit };
}
