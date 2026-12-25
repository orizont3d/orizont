// Two small pieces of the Story mode's panel, as DOM (the Story mode does not draw the clip's overlay, and neither of
// these is in the clip):
// - the step's photo (`step.photoCard`): the same photo, caption and credit as the clip's card, from the manifest entry
//   the pipeline wrote; a photo the manifest does not have is not shown.
import './StoryCartouche.styles.css';
import { places } from '../core/config';
import { dataUrl } from '@orizont3d/data/data';
import { useManifest } from '@orizont3d/data/manifest';
import { BASIL_BOX, BASIL_PATH, BASIL_STROKE } from '../core/basil';
import { CARTOUCHE_LABELS, cartoucheRows, type StoryCartoucheSpec } from '../core/story-cartouche';
import type { Story, StoryStep } from '../core/stories';
import { TASTE_INK } from '../core/taste-palette';
import type { Lang } from '../core/types';
import { photoRowOf, type PhotoRow } from './clip-overlay/photo-card';

export { BASIL_PATH, cartoucheRows, type StoryCartoucheSpec };

const T = {
  ro: { ...CARTOUCHE_LABELS.ro, label: 'Cartuș: zona, subiectul, data și sursa hărții', photo: 'Foto' },
  en: { ...CARTOUCHE_LABELS.en, label: 'Cartouche: the map\'s zone, subject, date and source', photo: 'Photo' },
};

/** The one ornament: a basil leaf as a single line (core/basil.ts), 24 px, no fill. */
export function Basil({ color = TASTE_INK }: { color?: string }) {
  return <svg className="ornament" viewBox={`0 0 ${BASIL_BOX} ${BASIL_BOX}`} width={24} height={24} aria-hidden="true" focusable="false"><path d={BASIL_PATH} fill="none" stroke={color} strokeWidth={BASIL_STROKE} strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

export function photoCredit(row: PhotoRow & { own?: boolean; author?: string; license?: string }, lang: Lang): string | null {
  return row.own || !row.author || !row.license ? null : `${T[lang].photo}: ${row.author} / Wikimedia Commons, ${row.license}`;
}

export function StoryCartouche({ story, step, lang }: { story: Story; step?: StoryStep; lang: Lang }) {
  const manifest = useManifest(places[story.place]);
  const spec = story.cartouche, t = T[lang];
  const row = step?.photoCard ? photoRowOf(manifest, step.photoCard) : null;
  const rc = step?.recipeCard;
  // A step's note for the Story only (its method, its limits), never drawn in the clip
  const sn = (step as { storyNote?: Record<Lang, string> } | undefined)?.storyNote;
  if (!spec && !row && !rc && !sn) return null;
  return (
    <>
      {spec && (
        <section className="story-cartouche" aria-label={t.label}>
          {spec.ornament === 'basil' && <Basil />}
          <dl>{cartoucheRows(spec, manifest, lang).map((r) => [<dt key={`${r.key}-t`}>{t[r.key]}</dt>, <dd key={`${r.key}-d`}>{r.value}</dd>])}</dl>
        </section>
      )}
      {sn && <p className="story-note">{sn[lang]}</p>}
      {rc && (
        <section className="story-recipe" aria-label={rc.title[lang]}>
          <h3>{rc.title[lang]}</h3>
          <div className="story-recipe-cols">
            {rc.columns.map((c, i) => (
              <article key={i}>
                <h4>{c.period[lang]}<span>{c.name[lang]}</span></h4>
                <ul>{c.items.map((it, k) => <li key={k}>{it[lang]}</li>)}</ul>
                <small>{c.source[lang]}</small>
              </article>
            ))}
          </div>
          {rc.note && <p>{rc.note[lang]}</p>}
        </section>
      )}
      {row && step?.photoCard && (
        <figure className="story-photo">
          <img src={dataUrl(step.photoCard.src)} alt={row.caption[lang]} width={row.w} height={row.h} loading="lazy" />
          <figcaption>
            {step.photoCard.title && <strong>{step.photoCard.title[lang]}</strong>}
            {row.caption[lang]}
            {photoCredit(row, lang) && <small>{photoCredit(row, lang)}</small>}
          </figcaption>
        </figure>
      )}
    </>
  );
}
