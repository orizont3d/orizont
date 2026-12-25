// A story step that offers a ride (2B): one button over the map; the bicycle starts on the nearest way it may use at
// the step's point, or the car starts the place's driving challenge at its start gate. Its own chunk: the
// entry bundle is full.
import type { StoryStep } from '../core/stories';
import type { Lang, Place } from '../core/types';

import { text } from '../i18n';
export function offerLabel(ride: NonNullable<StoryStep['ride']>, place: Pick<Place, 'challenge'>, lang: Lang): string {
  const c = place.challenge;
  if (ride.kind === 'challenge' && c) return text(lang, 'story.driveFromToAgainstThe', { from: c.from.name, to: c.to.name });
  return text(lang, 'story.rideTheBicycleFromHere');
}

export default function RideOffer({ lang, ride, place, onRide }: { lang: Lang; ride: NonNullable<StoryStep['ride']>; place: Pick<Place, 'challenge'>; onRide: () => void }) {
  return (
    <button type="button" className="panel text-button" onClick={onRide}
      style={{ position: 'fixed', top: 'calc(var(--hud-height, 64px) + 8px)', left: '50%', transform: 'translateX(-50%)', zIndex: 5, padding: '6px 12px' }}>
      {offerLabel(ride, place, lang)}
    </button>
  );
}
