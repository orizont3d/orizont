// The story a recorded drive or flight is exported as: one step on the view where the drive was recorded, titled
// after the place and the kind of vehicle (only the shown language's title; the clip has no day of the series).
import type { Story } from './stories';
import type { Camera, Lang, Place } from './types';

export function driveStory(place: Pick<Place, 'id' | 'name' | 'center'>, kind: 'car' | 'plane' | 'bike' | undefined, view: { theme: string; modules: string[]; t?: string; cam?: Camera }, lang: Lang, label?: string): Story {
  const plane = kind === 'plane', bike = kind === 'bike';
  const cam = view.cam;
  return {
    id: `drive-${place.id}`, day: 0, challenge: plane ? 'Fly' : bike ? 'Ride' : 'Drive', place: place.id,
    title: lang === 'ro' ? { ro: `Prin ${place.name.ro}, ${plane ? 'din zbor' : bike ? 'pe bicicletă' : 'la volan'}`, en: '' } : { ro: '', en: `Through ${place.name.en}, ${plane ? 'from the air' : bike ? 'by bicycle' : 'at the wheel'}` },
    // A real flight followed: its label is the objective line, the source said in the clip.
    objective: label ? { ro: label, en: label } : bike ? { ro: 'Un model: pistele și străzile reale, din OpenStreetMap; viteze simplificate', en: 'A model: the real cycle tracks and streets, from OpenStreetMap; simplified speeds' } : { ro: 'Străzile reale, din OpenStreetMap', en: 'The real streets, from OpenStreetMap' }, theme: view.theme, modules: view.modules, t: view.t,
    steps: [{ cam: [cam?.lng ?? place.center[0], cam?.lat ?? place.center[1], cam?.zoom ?? 15, cam?.bearing ?? 0, cam?.pitch ?? 60], duration: 10, text: { ro: '', en: '' } }],
  };
}
