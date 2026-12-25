// The summer heat of the ground, Landsat 8 / 9 surface temperature (USGS, public domain), the mean of the clear
// June-August scenes of the last two summers at 30 m, coloured from cool blue to hot red over the city's own range.
// A SURFACE temperature at about 11:00 on clear days, not the air's: roofs and asphalt run far hotter than the air.
// The neighbourhoods' means are the sorted bars under the layer (the manifest's series).
import type { OdModule, Stat } from '@opencity/viewer/core/module.ts';

const caldura: OdModule = {
  id: 'caldura',
  engine: 'g4-environment',
  title: { ro: 'Caldura suprafetei, vara', en: 'The ground\'s summer heat' },
  question: { ro: 'Unde se încinge orașul vara?', en: 'Where does the city heat up in summer?' },
  appliesTo: ['oras', 'comuna', 'zona'],
  requires: ['lst'],
  credits: () => ['usgs-landsat'],
  limits: {
    ro: 'Temperatura suprafetei (acoperisuri, asfalt, iarba, frunze) masurata de satelit pe la ora 11, in zilele senine de vara, la 30 m: nu temperatura aerului, care e mult mai mica pe asfalt in plin soare. O medie a catorva zile, nu o zi anume.',
    en: 'The temperature of the surface (roofs, asphalt, grass, leaves) measured by the satellite at about 11:00 on clear summer days, at 30 m: not the air\'s, which is far lower over asphalt in full sun. A mean of a few days, not a given day.',
  },
  layers: () => [{ id: 'caldura', type: 'raster', source: 'lst', paint: { 'raster-opacity': 0.8, 'raster-resampling': 'linear', 'raster-fade-duration': 0 } }],
  legend: () => [
    { label: { ro: 'mai răcoros decât restul orașului', en: 'cooler than the rest of the city' }, color: '#3168b4', kind: 'fill' },
    { label: { ro: 'pe la mijloc', en: 'about the middle' }, color: '#faf0be', kind: 'fill' },
    { label: { ro: 'cel mai fierbinte din oraș', en: 'the hottest in the city' }, color: '#c82828', kind: 'fill' },
  ],
  rows: () => [],
  listView: () => ({ caption: { ro: 'Un raster fără obiecte: media pe cartiere e în graficul de sub strat (și ca tabel)', en: 'A raster without objects: the neighborhoods\' means are in the chart under the layer (and as a table)' }, columns: [], rows: [] }),
  stats: (): Stat[] => [{ label: { ro: 'Rezolutia la sol', en: 'Ground resolution' }, value: 30, unit: 'm' }],
  story: (_s, p, lang) => (lang === 'ro' ? `${p.name.ro} vara, vazut de Landsat: unde se incinge suprafata, la 30 m.` : `${p.name.en} in summer, seen by Landsat: where the surface heats up, at 30 m.`),
};

export default caldura;
