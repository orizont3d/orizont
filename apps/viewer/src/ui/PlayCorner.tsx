// The open story's corner: top left, the same place in Story and in Video, a clear "← Map" that leaves the story (as
// Escape and the browser's Back do) and the switch between the two ways of seeing it, Story first (read step by step)
// and Video (the clip plays by itself). Put on <body> so the clip's full window, which hides everything else of the
// page, does not hide it; kept out of the clip's still frames (`clipAt=`, the covers).
import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, BookOpen, Film } from 'lucide-react';
import type { Lang } from '../core/types';
import { catalogPair } from '../i18n';
import './play-corner.css';

const T = catalogPair('playCorner');

interface Props {
  lang: Lang;
  /** The clip is shown (Video); otherwise the story's page (Story). The app's own state: `clipView`, not a new mode. */
  video: boolean;
  onExit: () => void;
  onStory: () => void;
  onVideo: () => void;
}

/** Where the corner stands: the map's top left in Story (under the app's top bar), and in Video under the clip's
 *  controls when they sit at the top of the window, so the two never cover each other. */
function useCornerTop(video: boolean): number {
  const [top, setTop] = useState(16);
  useLayoutEffect(() => {
    let raf = 0;
    const read = () => {
      raf = 0;
      const gutter = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gutter')) || 16;
      if (video) {
        const bar = document.querySelector('.clip-controls')?.getBoundingClientRect();
        const next = bar && bar.height > 0 && bar.top < 120 ? Math.round(bar.bottom + 8) : gutter;
        setTop((v) => (v === next ? v : next));
      } else {
        const stage = document.querySelector('.map-stage')?.getBoundingClientRect();
        const next = Math.round((stage?.top ?? 0) + gutter);
        setTop((v) => (v === next ? v : next));
      }
    };
    const later = () => { if (!raf) raf = requestAnimationFrame(read); };
    read();
    later();
    window.addEventListener('resize', later);
    // the clip lays its controls out after it has measured its frame (and moves them with the format): read again
    const tick = video ? window.setInterval(later, 500) : 0;
    return () => { window.removeEventListener('resize', later); window.clearInterval(tick); if (raf) cancelAnimationFrame(raf); };
  }, [video]);
  return top;
}

export function PlayCorner({ lang, video, onExit, onStory, onVideo }: Props) {
  const t = T[lang];
  const top = useCornerTop(video);
  // the Story page's panel starts under the corner (play-corner.css), so the corner never sits on its title
  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-play-corner', '');
    return () => document.documentElement.removeAttribute('data-play-corner');
  }, []);
  return createPortal(
    <div className={`play-corner${video ? ' is-video' : ''}`} style={{ top }} role="group" aria-label={t.exit}>
      <button type="button" className="play-corner-exit" onClick={onExit} title={t.tip} aria-keyshortcuts="Escape">
        <ArrowLeft size={18} strokeWidth={2} aria-hidden="true" /><span>{t.map}</span><span className="visually-hidden">: {t.exit}</span>
      </button>
      <div className="play-corner-modes" role="group" aria-label={t.modes}>
        <button type="button" aria-pressed={!video} title={t.storyTip} onClick={() => { if (video) onStory(); }}>
          <BookOpen size={16} strokeWidth={1.75} aria-hidden="true" /><span>{t.story}</span>
        </button>
        <button type="button" aria-pressed={video} title={t.videoTip} onClick={() => { if (!video) onVideo(); }}>
          <Film size={16} strokeWidth={1.75} aria-hidden="true" /><span>{t.video}</span>
        </button>
      </div>
    </div>,
    document.body,
  );
}
