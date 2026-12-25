// The data the effects read themselves (outside the modules' map sources): the flags read OSM's flagpoles and the
// 10 m wind, the pulses the transit timetable. Whenever such an effect is on, its sources join the map's attribution
// line, the cartouche and the clip's credits like any layer's (every layer carries its source and licence). One list,
// read by all three and by the map QA test.
import type { Place } from './types';
import type { Lang } from './types';
import { effectSources } from '../fx/sources';
import { PODURI_FLAG } from './poduri-flag';
import { FLOW_CREDITS, FLOW_FLAG, FLOW_KEY, FLOW_LABEL, FLOW_PLACE } from './flow-flag';
import { EPOCI_CREDIT, EPOCI_FLAG, EPOCI_KEY, EPOCI_PLACE } from './epoci-flag';

export interface FxSource { /** The manifest key and the place source / credit it stands for. */ key: string; credit: string; label: Record<Lang, string> }

/** The sources behind the effects that are on, for this place (none when the place lacks the data). */
export function fxSources(looks: { clouds?: { mode: string; source: string }; flags: { enabled: boolean }; pulses: { enabled: boolean }; riverPulses?: { enabled: boolean; basin: boolean }; cyberCity?: { enabled: boolean }; chimneys?: { enabled: boolean }; kerbs?: { enabled: boolean }; relief?: { mode: string }; reliefLight?: { lakes: boolean }; lifts?: { enabled: boolean }; beacon?: { enabled: boolean }; floodlit?: { enabled: boolean }; bridges?: { enabled: boolean }; streetLamps?: { enabled: boolean }; furniture?: boolean; sensorSpheres?: { enabled: boolean }; cones?: { enabled: boolean }; cars?: { enabled: boolean }; transit?: { enabled: boolean }; leaves?: { enabled: boolean }; petals?: { enabled: boolean }; treeSeason?: boolean }, place: Place): FxSource[] {
  const out: FxSource[] = [];
  // The flood flow direction is drawn outside the modules, so its three sources join the list
  if (FLOW_FLAG.enabled && place.id === FLOW_PLACE && FLOW_CREDITS.every((c) => place.credits[c])) for (const credit of FLOW_CREDITS) out.push({ key: FLOW_KEY, credit, label: { ro: `Direcția de curgere la inundație: ${FLOW_LABEL.ro}`, en: `Flood flow direction: ${FLOW_LABEL.en}` } });
  // The old sheet is drawn outside the modules, so its credit joins the list
  if (EPOCI_FLAG.enabled && place.id === EPOCI_PLACE && place.credits[EPOCI_CREDIT]) out.push({ key: EPOCI_KEY, credit: EPOCI_CREDIT, label: { ro: 'Harta veche (georeferențiată, poziții aproximative)', en: 'Old map (georeferenced, positions approximate)' } });
  if (looks.flags.enabled && place.sources.flagpoles) {
    out.push({ key: 'flagpoles', credit: place.sources.flagpoles.credit ?? 'osm', label: { ro: 'Catarge (steaguri)', en: 'Flagpoles (flags)' } });
    out.push({ key: 'clouds', credit: 'open-meteo', label: { ro: 'Vântul la 10 m', en: 'Wind at 10 m' } });
  }
  if (looks.chimneys?.enabled && place.sources.chimneys) {
    out.push({ key: 'chimneys', credit: place.sources.chimneys.credit ?? 'osm', label: { ro: 'Coșurile din OSM (fumul e ilustrativ: nu știm când fumegă)', en: 'Chimneys from OSM (the smoke is illustrative: when they smoke is unknown)' } });
    if (!looks.flags.enabled) out.push({ key: 'clouds', credit: 'open-meteo', label: { ro: 'Vântul la 10 m', en: 'Wind at 10 m' } });
  }
  if (looks.kerbs?.enabled && place.sources.blocks) out.push({ key: 'blocks', credit: place.sources.blocks.credit ?? 'osm', label: { ro: 'Borduri și trotuare derivate din axele și lățimile străzilor OSM (lățimi implicite pe clasă unde lipsesc; trotuare doar unde sunt tagate)', en: 'Curbs and sidewalks derived from OSM street axes and widths (class defaults where untagged; sidewalks only where tagged)' } });
  if (looks.relief?.mode === 'light' && looks.reliefLight?.lakes && place.sources['relief-lakes']) out.push({ key: 'relief-lakes', credit: place.sources['relief-lakes'].credit ?? 'osm', label: { ro: 'Lacurile din OSM; nuanța de adâncime e stilizată (distanța de la mal), nu batimetrie', en: 'Lakes from OSM; the depth tint is stylised (distance from the shore), not bathymetry' } });
  // The clouds say where they come from: the hour's cover from Open-Meteo ('real' / 'auto', where the
  // snapshot has the hour), else a drawing; 'auto' without the hour falls back to the theme's sky, so the line says both.
  if (looks.clouds && looks.clouds.mode !== 'off') {
    // A place without the Open-Meteo snapshot (the 40 Romanian cities) always shows the theme's sky: said as such.
    if (looks.clouds.source === 'manual' || !place.credits['open-meteo']) out.push({ key: 'clouds-drawn', credit: 'illustrative', label: { ro: 'Norii sunt ilustrativi (cerul temei, nu vremea orei)', en: 'The clouds are illustrative (the theme\'s sky, not the hour\'s weather)' } });
    else out.push({ key: 'clouds', credit: 'open-meteo', label: { ro: 'Norii: acoperirea, înălțimea și vântul orei din Open-Meteo unde snapshotul are ora; altfel cerul temei, ilustrativ', en: 'Clouds: the hour\'s cover, deck height and wind from Open-Meteo where the snapshot has the hour; otherwise the theme\'s sky, illustrative' } });
  }
  if (looks.treeSeason) out.push({ key: 'trees-season', credit: 'osm', label: { ro: 'Copacii după anotimpul real (specia unde e cunoscută; altfel culoarea generică a sezonului)', en: 'Trees by the real season (the species where known; otherwise the generic seasonal color)' } });
  if (looks.petals?.enabled) out.push({ key: 'petals', credit: 'gbif-a', label: { ro: 'Petalele: desen după lunile de înflorire ale speciei, nu observație (copacii din GBIF)', en: 'The petals: drawn from the species\' flowering months, not observed (trees from GBIF)' } });
  if (looks.leaves?.enabled) out.push({ key: 'leaves', credit: 'osm', label: { ro: 'Frunzele și ramurile: desen după anotimpul din calendar, nu observație (copacii din OSM)', en: 'The leaves and branches: drawn from the calendar season, not observed (trees from OSM)' } });
  if (looks.cars?.enabled) out.push({ key: 'cars', credit: 'osm', label: (looks.cars as { taxiShare?: number }).taxiShare ? { ro: 'Mașinile: trafic modelat după oră, nu măsurat (străzile din OSM); taxiurile galbene sunt decorative', en: 'The cars: traffic modeled by the hour, not measured (streets from OSM); the yellow taxis are decorative' } : { ro: 'Mașinile: trafic modelat după oră, nu măsurat (străzile din OSM)', en: 'The cars: traffic modeled by the hour, not measured (streets from OSM)' } });
  if (looks.transit?.enabled) out.push({ key: 'transit', credit: 'osm', label: { ro: 'Tramvaiele, autobuzele și bicicliștii sunt ilustrativi; liniile de tramvai, străzile și pistele sunt din OpenStreetMap', en: 'Transit and people are illustrative; tram lines, streets and cycleways from OpenStreetMap' } });
  if (looks.cones?.enabled) out.push({ key: 'woods', credit: 'osm', label: { ro: 'Pădurile (zona e reală, din OSM; pozițiile copacilor sunt ilustrative)', en: 'Woods (the area is real, from OSM; the tree positions are illustrative)' } });
  if (looks.sensorSpheres?.enabled && place.sources.air) out.push({ key: 'air', credit: place.sources.air.credit ?? 'osm', label: { ro: 'Senzorii de aer (citirea din manifest, nu live; mărimea = PM2.5)', en: 'Air sensors (the reading in the manifest, not live; size = PM2.5)' } });
  if (looks.furniture && place.sources.furniture) out.push({ key: 'furniture', credit: 'osm', label: { ro: 'Mobilierul stradal cartografiat în OSM (parțial; modele după generatoarele three.js, MIT)', en: 'Street furniture mapped in OSM (partial; models after the three.js generators, MIT)' } });
  if (looks.streetLamps?.enabled && place.sources.lamps) out.push({ key: 'lamps', credit: 'osm', label: { ro: 'Felinarele cartografiate în OSM (acoperire parțială; forme generice)', en: 'Street lamps mapped in OSM (partial coverage; generic shapes)' } });
  if (looks.bridges?.enabled && place.sources.bridges) out.push({ key: 'bridges', credit: place.sources.bridges.credit ?? 'osm', label: PODURI_FLAG.enabled ? { ro: 'Podurile (poziție, nivel, nume și lățime OSM; tipul, deschiderile și aspectul din fișa podului, unde există, altfel generice)', en: 'Bridges (OSM position, level, name and width; type, spans and look from the bridge\'s sheet where there is one, else generic)' } : (looks.bridges as { truss?: boolean }).truss ? { ro: 'Podurile (poziție, nivel și nume OSM; înălțimi, piloni și grinzi cu zăbrele generice)', en: 'Bridges (OSM position, level and name; generic heights, piers and truss girders)' } : { ro: 'Podurile (poziție și nivel OSM; înălțimi și piloni generici)', en: 'Bridges (OSM position and level; generic heights and piers)' } });
  if (looks.floodlit?.enabled && place.floodlit?.length && place.credits['floodlit']) out.push({ key: 'floodlit', credit: 'floodlit', label: { ro: 'Clădirile iluminate noaptea', en: 'The buildings lit at night' } });
  if (looks.beacon?.enabled && place.beacon) out.push({ key: 'beacon', credit: 'osm', label: { ro: `Lumină: ${place.beacon.name}`, en: `The light: ${place.beacon.name}` } });
  if (looks.lifts?.enabled && place.sources.aerialways) out.push({ key: 'aerialways', credit: place.sources.aerialways.credit ?? 'osm', label: { ro: 'Telecabine și telescaune', en: 'Cable cars and chair lifts' } });
  // The rivers with pulses: what is data, what is decoration, what is a model.
  if (looks.riverPulses?.enabled && place.sources.rivers) {
    out.push({ key: 'rivers', credit: place.sources.rivers.credit ?? 'osm', label: { ro: 'Râurile din OpenStreetMap, în sensul curgerii; pulsurile de lumină sunt decorative: arată sensul, nu un debit măsurat', en: 'Rivers from OpenStreetMap, in the direction of flow; the pulses of light are decorative: they show the direction, not a measured flow' } });
    if (looks.riverPulses.basin && place.credits['basin-dem']) out.push({ key: 'rivers', credit: 'basin-dem', label: { ro: 'Conturul bazinului: modelat din Copernicus DEM GLO-30, aproximativ', en: 'The basin outline: modeled from the Copernicus DEM GLO-30, approximate' } });
  }
  // The streets as light: the class is data, the running lights and the gleam are models.
  if (looks.cyberCity?.enabled) out.push({ key: 'streets', credit: 'osm', label: { ro: 'Străzile după clasa din OpenStreetMap; luminile care curg sunt trafic modelat după clasă, accelerat, nu în timp real; strălucirea de zi e un model de direcție față de Soarele real', en: 'Streets by their OpenStreetMap class; the running lights are traffic modeled by class, sped up, not live; the day gleam is a model of direction against the real Sun' } });
  if (looks.pulses.enabled && place.sources.departures) out.push({ key: 'departures', credit: place.sources.departures.credit ?? '', label: { ro: 'Plecările din orar', en: 'Timetable departures' } });
  // What each of the lot's effects is (data, model or drawing), fx/sources.ts.
  out.push(...effectSources(looks as never, place));
  return out;
}
