// Hospitals, clinics and doctors as their own map, with the numbers per neighbourhood.
import { serviceModule } from '../_shared/services-by-kind.ts';

export default serviceModule({
  id: 'sanatate', engine: 'g5-people', cat: 'health',
  title: { ro: 'Spitale si clinici', en: 'Hospitals and clinics' },
  question: { ro: 'Cat de departe e cel mai apropiat medic?', en: 'How far is the nearest doctor?' },
  noun: { ro: 'Locuri de sanatate', en: 'Health places' },
  kinds: [
    { key: 'hospital', label: { ro: 'Spital', en: 'Hospital' }, color: '#d55e00' },
    { key: 'clinic', label: { ro: 'Clinica', en: 'Clinic' }, color: '#e69f00' },
    { key: 'doctors', label: { ro: 'Cabinet medical', en: "Doctor's practice" }, color: '#cc79a7' },
  ],
  limits: {
    ro: 'Doar ce e cartat în OSM ca spital, clinică sau cabinet (amenity=hospital, clinic, doctors); farmaciile și stomatologiile nu intră. Cabinetele din blocuri lipsesc des, mai ales la periferie.',
    en: 'Only what OSM maps as a hospital, clinic or practice (amenity=hospital, clinic, doctors); pharmacies and dentists are left out. Practices in apartment blocks are often missing, more so at the edges.',
  },
});
