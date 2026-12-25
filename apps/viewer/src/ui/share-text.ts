// The Share panel's texts: apart from the component so the button and the panel body share them.
import type { Lang } from '../core/types';

export const SHARE_TEXT = {
  ro: {
    share: 'Distribuie', title: 'Distribuie această vedere', link: 'Copiază linkul', linkView: 'Copiază linkul acestei vederi', linkStory: 'Copiază linkul poveștii', linkStoryHint: 'Pagina poveștii, cu titlul și imaginea la previzualizare; trimite în hartă.', linkDone: 'Link copiat', embed: 'Cod de încorporare', embedCopy: 'Copiază codul', embedDone: 'Cod copiat',
    embedHint: 'Lipește-l în pagina unui site. Harta își păstrează în cadru atribuirea sursei.', image: 'Salvează imaginea', imageDone: 'Imagine salvată', imageFail: 'Imaginea nu a putut fi făcută. Încearcă din nou.',
    imageHint: 'Harta așa cum o vezi, cu sursele și licența scrise sub ea.', copyFail: 'Nu am putut copia. Selectează textul și copiază-l.', close: 'Închide', embedFor: 'Harta',
  },
  en: {
    share: 'Share', title: 'Share this view', link: 'Copy link', linkView: 'Copy the link to this view', linkStory: 'Copy the story link', linkStoryHint: 'The story\'s page, with its title and picture in the preview; it opens the map.', linkDone: 'Link copied', embed: 'Embed code', embedCopy: 'Copy the code', embedDone: 'Code copied',
    embedHint: 'Paste it into a site\'s page. The map keeps its source attribution inside the frame.', image: 'Save image', imageDone: 'Image saved', imageFail: 'The image could not be made. Try again.',
    imageHint: 'The map as you see it, with the sources and the license written under it.', copyFail: 'Could not copy. Select the text and copy it.', close: 'Close', embedFor: 'Map of',
  },
} satisfies Record<Lang, Record<string, string>>;
