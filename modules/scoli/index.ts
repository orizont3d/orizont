// Schools and kindergartens as their own map, with the numbers per neighbourhood.
import { serviceModule } from '@opencity/modules/_shared/services-by-kind.ts';

export default serviceModule({
  id: 'scoli', engine: 'g5-people', cat: 'schools',
  title: { ro: 'Scoli si gradinite', en: 'Schools and kindergartens' },
  question: { ro: 'Cat de departe e cea mai apropiata scoala sau gradinita?', en: 'How far is the nearest school or kindergarten?' },
  noun: { ro: 'Scoli si gradinite', en: 'Schools and kindergartens' },
  kinds: [
    { key: 'school', label: { ro: 'Scoala', en: 'School' }, color: '#0072b2' },
    { key: 'kindergarten', label: { ro: 'Gradinita', en: 'Kindergarten' }, color: '#56b4e9' },
  ],
  limits: {
    ro: 'Cea mai apropiată școală nu e neapărat cea la care e arondat copilul: arondarea pe străzi nu e încă pe hartă. Universitățile și creșele cartate ca childcare nu intră.',
    en: 'The nearest school is not always the one a child is assigned to: the street catchments are not on the map yet. Universities and nurseries mapped as childcare are left out.',
  },
});
