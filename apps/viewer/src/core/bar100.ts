// A share of a whole as ONE horizontal bar of 100 %: the parts as segments in their order
// (largest first, the rest last), all in close grays, the part in focus (`current`) in the accent; only the largest three
// and the focus are named. The three largest named ABOVE the bar as a staircase (the first highest, each label starting at its
// segment and a thin leader down to it, so no leader crosses a label); the focus named BELOW, its label ending at its segment's
// end (or starting at its start when it sits in the left half). Pure: the drawing's units (300 wide) in, the layout out.
export interface Bar100Seg { i: number; x: number; w: number; share: number; tone: number; accent: boolean }
export interface Bar100Label { i: number; text: string; x: number; y: number; anchor: 'start' | 'end'; leaderX: number; leaderY1: number; leaderY2: number; accent: boolean }
export interface Bar100Layout { W: number; H: number; barY: number; barH: number; segs: Bar100Seg[]; labels: Bar100Label[]; /** the note's lines under the bar (its scope: in the drawing, so the clip's card shows it), and their baselines */ note: { text: string; y: number }[] }

export function bar100Layout(values: number[], names: string[], current: number | undefined, pct: (v: number) => string, font: number, W = 300, top = 3, noteText = '', noteFont = font * 0.85): Bar100Layout {
  const total = values.reduce((a, b) => a + Math.max(0, b), 0) || 1;
  let x = 0;
  const order = values.map((_, i) => i);
  const largest = order.filter((i) => i !== current).sort((a, b) => values[b] - values[a]).slice(0, top).sort((a, b) => a - b);
  const segs: Bar100Seg[] = order.map((i, k) => {
    const w = (Math.max(0, values[i]) / total) * W;
    // close grays: a slow step of lightness along the bar, so neighbors part without a palette
    const s = { i, x, w, share: (100 * Math.max(0, values[i])) / total, tone: 0.75 - 0.4 * (k / Math.max(1, values.length - 1)), accent: i === current };
    x += w;
    return s;
  });
  const lh = font * 1.35, gap = font * 0.5;
  const barY = largest.length * lh + gap, barH = Math.max(font * 1.6, 14);
  const labels: Bar100Label[] = largest.map((i, k) => {
    const s = segs[i], y = (k + 1) * lh - font * 0.3;
    return { i, text: `${names[i]} ${pct(values[i])}`, x: s.x + 0.6, y, anchor: 'start', leaderX: s.x + 0.6, leaderY1: y + font * 0.3, leaderY2: barY, accent: false };
  });
  let H = barY + barH;
  if (current !== undefined && segs[current]) {
    const s = segs[current], right = s.x + s.w / 2 > W / 2, y = barY + barH + gap + font;
    labels.push({ i: current, text: `${names[current]} ${pct(values[current])}`, x: right ? s.x + s.w : s.x, y, anchor: right ? 'end' : 'start', leaderX: s.x + s.w / 2, leaderY1: barY + barH, leaderY2: y - font, accent: true });
    H = y + font * 0.4;
  }
  // the note, wrapped on an estimate of the text's width (0.55 of the size a character, a little wide for safety)
  const note: { text: string; y: number }[] = [];
  if (noteText) {
    const lines: string[] = [];
    for (const word of noteText.split(/\s+/).filter(Boolean)) {
      const last = lines.length - 1;
      if (last >= 0 && (lines[last].length + 1 + word.length) * noteFont * 0.55 <= W) lines[last] = `${lines[last]} ${word}`; else lines.push(word);
    }
    for (const ln of lines) { H += noteFont * 1.35; note.push({ text: ln, y: H }); }
    H += noteFont * 0.4;
  }
  return { W, H, barY, barH, segs, labels, note };
}
