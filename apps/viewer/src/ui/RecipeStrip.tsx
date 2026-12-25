// The recipe strip (N10): one real terrain tile of the place, drawn three times, each step adding what the map adds
// (heights, the theme's colours, the hillshade of the hour). Loads the tile and the pixel maths on demand; the strip
// is also a figure for screen readers (the caption and the step names).
import { useEffect, useRef, useState } from 'react';
import type { OdModule } from '../core/module';
import type { Lang, Place, Theme } from '../core/types';
import { loadTile, recipeLook } from './recipe-tile';

import { catalogPair } from '../i18n';
interface Props {
  recipe: NonNullable<OdModule['recipe']>;
  place: Place;
  theme: Theme;
  lang: Lang;
  /** The sun of the hour shown (degrees), for the hillshade step. */
  sun: { azimuth: number; altitude: number };
  /** The relief's vertical exaggeration on the map (the module's `terrain`), so the shade matches. */
  exaggeration?: number;
}

const SIZE = 96;
const T = catalogPair('recipeStrip');

export function RecipeStrip({ recipe, place, theme, lang, sun, exaggeration = 1 }: Props) {
  const refs = [useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null)];
  const [state, setState] = useState<'loading' | 'ready' | 'none'>('loading');
  const tile = useRef<Awaited<ReturnType<typeof loadTile>>>(null);
  const t = T[lang];

  // The tile once per place.
  useEffect(() => {
    let gone = false;
    tile.current = null; setState('loading');
    void loadTile(place).then((tl) => { if (gone) return; tile.current = tl; setState(tl ? 'ready' : 'none'); });
    return () => { gone = true; };
  }, [place]);

  // The pictures whenever the theme, the sun or the tile change.
  useEffect(() => {
    const tl = tile.current;
    if (state !== 'ready' || !tl) return;
    let gone = false;
    void import('../core/relief-recipe').then(({ reliefSteps }) => {
      if (gone) return;
      const steps = reliefSteps(tl.heights, tl.w, tl.h, tl.mpp, recipeLook(theme), sun, exaggeration);
      steps.forEach((buf, i) => {
        const c = refs[i].current;
        if (!c) return;
        const full = document.createElement('canvas'); full.width = tl.w; full.height = tl.h;
        full.getContext('2d')?.putImageData(new ImageData(buf, tl.w, tl.h), 0, 0);
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = true;
        ctx.clearRect(0, 0, SIZE, SIZE);
        ctx.drawImage(full, 0, 0, SIZE, SIZE);
      });
    });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, theme, sun.azimuth, sun.altitude, exaggeration]);

  if (state === 'none') return <p className="small muted recipe-none">{recipe.caption[lang]}: {t.none}</p>;
  return (
    <figure className="recipe-strip" aria-busy={state === 'loading'}>
      <ol aria-label={recipe.caption[lang]}>
        {recipe.steps.map((label, i) => (
          <li key={label.en}>
            <canvas ref={refs[i]} width={SIZE} height={SIZE} role="img" aria-label={`${label[lang]}: ${t.tile}`} />
            <span className="small">{label[lang]}</span>
          </li>
        ))}
      </ol>
      <figcaption className="small muted">{state === 'loading' ? t.loading : recipe.caption[lang]}</figcaption>
    </figure>
  );
}
