import { type Map as MLMap } from 'maplibre-gl';
import { type Place, type Theme } from '../../core/types';
import { sunArcOf } from './sun-arc';
import { fxOf } from '../../core/fx';


export async function sunArcAt(m: MLMap, place: Place, theme: Theme, t?: string) {
  const entry = sunArcOf.get(m);
  if (!entry) return;
  const { sunArcs, sunDiscs } = await import('../../core/sun-arc');
  const { wallClock } = await import('../../core/time');
  const now = wallClock(new Date(), place.timezone);
  const clock = t ?? `${now.date}T${String(now.hours).padStart(2, '0')}:${String(now.minutes).padStart(2, '0')}`;
  const look = fxOf(theme).sunArc;
  const colors = { arc: theme.ui?.sun ?? '#e8a33d', sun: theme.ui?.sun ?? '#ffc53d', ink: theme.palette.ink, sky: theme.palette.bg };
  const [lng, lat] = place.center as [number, number];
  const discs = sunDiscs(clock, lat, lng, place.timezone, look);
  const day = `${place.id}/${clock.slice(0, 10)}/${look.radius}/${look.solstices}/${look.phaseStep}/${theme.id}`;
  if (entry.day !== day) {
    entry.day = day;
    const arcs = sunArcs(clock.slice(0, 10), lat, lng, place.timezone, look);
    entry.layer.setArcs(arcs.day, arcs.solstices, colors.arc);
    entry.layer.setDiscs(discs.filter((d) => d.kind !== 'now'), colors);
  }
  entry.layer.setNow(discs.find((d) => d.kind === 'now') ?? null, colors);
}
