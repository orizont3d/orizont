import { describe, expect, it } from 'vitest';
import { stories } from './stories';

const s = stories.find((x) => x.id === '16-colaborativ-cluj')!;
const texts: { path: string; text: string; lang: 'en' | 'ro' }[] = [];
(function walk(o: unknown, path: string) {
  if (Array.isArray(o)) o.forEach((v, i) => walk(v, `${path}[${i}]`));
  else if (o && typeof o === 'object') {
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
      if ((k === 'en' || k === 'ro') && typeof v === 'string') texts.push({ path: `${path}/${k}`, text: v, lang: k });
      else if (!['music', 'cam', 'path', 'cuts', 'fx'].includes(k) || k === 'fx') walk(v, `${path}/${k}`);
    }
  }
})(s, '');

describe('Story 16\'s copy', () => {
  // numbers that are labels, not data: the years the story names, "500 m" (the buffer we chose), "1 ha" (the cell), the code's name, "2021 census"
  const ALLOWED = [/CC0/, /Y 4\.0/, /\b(2007|2008|2011|2014|2020|2021|2022|2023|2024|2025|2026)\b/, /\b500\b/, /\b1 ha\b/, /\b1 de ha\b/, /67\.05\.03/, /\b9 Oct/, /\b16 Nov\b/, /\b16 nov\b/, /\b100 m\b/, /^y 100 the\b/, /H3\b/, /^n 100 chelt/, /^y 100 go\b/, /^e 100 merg/, /^\+ 6 sect/, /^e 20 larg/, /^i 20 de mun/, /^n 100 ai\b/, /^e 100 chelt/, /\b1 ianuarie\b/, /\b1 January\b/, /^[123] · /];   // The chapter labels' numbers (1 · 2 · 3)
  it('every number printed is a placeholder or a named label', () => {
    for (const t of texts) {
      const bare = t.text.replace(/\{[^}]+\}/g, '');
      for (const m of bare.matchAll(/\d[\d.,]*/g)) {
        const around = bare.slice(Math.max(0, (m.index ?? 0) - 2), (m.index ?? 0) + m[0].length + 8);
        expect(ALLOWED.some((a) => a.test(around)), `${t.path}: "${m[0]}" in "${t.text.slice(0, 80)}"`).toBe(true);
      }
    }
  });
  it('the English is American', () => {
    const british = /\b(licen[cs]es?d?|colours?|greys?|centres?|metres?|modell?ed|labell?ed|organis\w+|analys\w+|catalogue)\b/i;
    for (const t of texts.filter((x) => x.lang === 'en')) {
      const m = t.text.match(british);
      if (m && /\blicen[cs]e/i.test(m[0])) expect(/licence/i.test(m[0]), `${t.path}: ${m[0]}`).toBe(false);
      else expect(m, `${t.path}: ${m?.[0]}`).toBeNull();
    }
  });
  it('no "open" for what is not open (Declic is CC BY-NC-ND, transparenta.eu names no license)', () => {
    for (const t of texts.filter((x) => x.lang === 'en')) expect(/\bopen data\b/i.test(t.text), t.path).toBe(false);
  });
});
