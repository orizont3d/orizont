import { useEffect } from 'react';
import type { Lang } from '../core/types';

import { text } from '../i18n';
export function FilmFrame({ dir, lang, title, onClose }: { dir: string; lang: Lang; title: string; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const src = `${import.meta.env.BASE_URL}films/${dir}/index.html${lang === 'ro' ? '?lang=ro' : ''}`;
  return (
    <div className="film-frame" role="dialog" aria-label={title} style={{ position: 'fixed', inset: 0, zIndex: 50, background: '#0d1419' }}>
      <iframe src={src} title={title} style={{ width: '100%', height: '100%', border: 0 }} allow="autoplay; fullscreen" />
      <button type="button" onClick={onClose} aria-label={text(lang, 'story.closeTheFilm')}
        style={{ position: 'absolute', top: 12, right: 12, padding: '6px 12px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.6)', background: 'rgba(8,13,18,0.72)', color: '#fff', font: '500 14px system-ui, sans-serif', cursor: 'pointer' }}>
        {text(lang, 'story.close')}
      </button>
    </div>
  );
}
