// The species by their common names, in each language. A species without one keeps its Latin name. Loaded with the
// charts only.
import type { Lang } from './types';

const NAMES: Record<string, [string, string]> = {
  'Gleditsia triacanthos var. inermis': ['honeylocust', 'glădiță fără spini'], 'Gleditsia triacanthos': ['honeylocust', 'glădiță'],
  'Pyrus calleryana': ['Callery pear', 'păr de Callery'], 'Ginkgo biloba': ['ginkgo', 'ginkgo'],
  'Platanus x acerifolia': ['London planetree', 'platan'], 'Platanus': ['plane tree', 'platan'],
  'Tilia cordata': ['littleleaf linden', 'tei pucios'], 'Tilia tomentosa': ['silver linden', 'tei argintiu'], 'Tilia americana': ['American linden', 'tei american'], 'Tilia': ['linden', 'tei'],
  'Zelkova serrata': ['Japanese zelkova', 'zelcova japoneză'], 'Quercus palustris': ['pin oak', 'stejar de mlaștină'], 'Quercus rubra': ['northern red oak', 'stejar roșu'],
  'Quercus robur': ['English oak', 'stejar'], 'Quercus': ['oak', 'stejar'], 'Ulmus americana': ['American elm', 'ulm american'], 'Ulmus pumila': ['Siberian elm', 'ulm pitic'], 'Ulmus': ['elm', 'ulm'],
  'Styphnolobium japonicum': ['Japanese pagoda tree', 'salcâm japonez'], 'Sophora japonica': ['Japanese pagoda tree', 'salcâm japonez'],
  'Prunus': ['cherry', 'cireș ornamental'], 'Malus': ['crab apple', 'măr ornamental'], 'Acer platanoides': ['Norway maple', 'arțar'], 'Acer rubrum': ['red maple', 'arțar roșu'],
  'Acer saccharinum': ['silver maple', 'arțar argintiu'], 'Acer pseudoplatanus': ['sycamore maple', 'paltin de munte'], 'Acer campestre': ['field maple', 'jugastru'], 'Acer negundo': ['box elder', 'arțar american'], 'Acer': ['maple', 'arțar'],
  'Celtis occidentalis': ['hackberry', 'sâmbovină americană'], 'Liquidambar styraciflua': ['sweetgum', 'arbore de ambră'], 'Cercis canadensis': ['eastern redbud', 'arbore-iudeu canadian'],
  'Fraxinus pennsylvanica': ['green ash', 'frasin de Pennsylvania'], 'Fraxinus excelsior': ['common ash', 'frasin'], 'Fraxinus': ['ash', 'frasin'], 'Gymnocladus dioicus': ['Kentucky coffeetree', 'arbore de cafea din Kentucky'],
  'Aesculus hippocastanum': ['horse chestnut', 'castan sălbatic'], 'Robinia pseudoacacia': ['black locust', 'salcâm'], 'Betula pendula': ['silver birch', 'mesteacăn'], 'Betula': ['birch', 'mesteacăn'],
  'Carpinus betulus': ['hornbeam', 'carpen'], 'Fagus sylvatica': ['beech', 'fag'], 'Picea abies': ['Norway spruce', 'molid'], 'Pinus nigra': ['black pine', 'pin negru'], 'Pinus': ['pine', 'pin'],
  'Populus': ['poplar', 'plop'], 'Salix': ['willow', 'salcie'], 'Catalpa bignonioides': ['southern catalpa', 'catalpa'], 'Juglans regia': ['walnut', 'nuc'],
};

/** The common name of a species (its Latin name `latin`; `given` the register's English one), else the genus's, else
 *  the Latin name itself. */
export function speciesName(latin: string, lang: Lang, given?: string | null): string {
  const hit = NAMES[latin] ?? NAMES[latin.split(' ')[0]];
  if (lang === 'en' && given) return given;
  return hit ? hit[lang === 'ro' ? 1 : 0] : latin;
}

/** The rest tile ('+434'): "other 434 species", RO "alte 434 de specii". */
export function restName(x: string, lang: Lang): string | null {
  const m = /^\+(\d+)$/.exec(x);
  if (!m) return null;
  const n = Number(m[1]), r = n % 100;
  return lang === 'ro' ? `alte ${n.toLocaleString('ro-RO')} ${n >= 20 && (r === 0 || r >= 20) ? 'de ' : ''}specii` : `other ${n.toLocaleString('en-US')} species`;
}

/** A chart's note as shown: its long numbers grouped ("98685 trees" -> "98,685 trees", RO "98.685 de copaci"), and the
 *  old "+N = the other species" key left out once the rest tile says it in words. */
export function noteText(note: string, lang: Lang): string {
  return note.replace(/;\s*\+N = [^;]*$/, '').replace(/\b\d{5,}\b/g, (d) => Number(d).toLocaleString(lang === 'ro' ? 'ro-RO' : 'en-US'));
}
