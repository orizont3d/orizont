import { useRef, useState } from 'react';
import { parseCards, parseFormat } from '../core/series-cards';


/** The video export of the open story: the handle the map is driven through frame by frame, what the link asks for
 *  (`export=<format>[&card=...][&big=1]`, `cut=<platform>`: the export opens and starts by itself), and open or not. */
export function useVideoExport() {
  // The video export of the open story: the map is driven frame by frame through this handle.
  const exporter = useRef<import('../map/MapView').MapExporter | null>(null);
  // `export=<format>[&card=...][&big=1]` with a story opens the export and starts it (the pre-rendering script, `npm run clips`;
  // big = the 16:9 clip at 2560 x 1440, the 9:16 at 1440 x 2560).
  const [autoExport] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    const f = parseFormat(q.get('export'));
    const cut = q.get('cut');
    const platform = cut === 'x' || cut === 'tiktok' || cut === 'linkedin' || cut === 'instagram' ? (cut as 'x' | 'tiktok' | 'linkedin' | 'instagram') : undefined;
    return f || platform ? { format: f ?? '1x1', formatGiven: !!f && !!platform, cards: parseCards(q.get('card') ?? `title,number,compare${/-manhattan$/.test(q.get('story') ?? '') ? ',legend' : ''}`), platform, big: q.get('big') === '1', animatic: q.get('animatic') === '1', motionBlur: q.get('blur') === '1' } : undefined;
  });
  const [exportOpen, setExportOpen] = useState(!!autoExport);
  return { exporter, autoExport, exportOpen, setExportOpen };
}
