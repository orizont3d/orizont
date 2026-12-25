import { describe, expect, it } from 'vitest';
import { embedSnippet, parseEmbed } from './embed';

describe('embed mode', () => {
  it('is on only for embed=1', () => {
    expect(parseEmbed('?place=cluj-napoca&embed=1').on).toBe(true);
    expect(parseEmbed('?embed=0').on).toBe(false);
    expect(parseEmbed('?embed=true').on).toBe(false);
    expect(parseEmbed('').on).toBe(false);
  });
  it('the snippet has a title, the embed flag and the place already in the link', () => {
    const s = embedSnippet('https://example.org/app/?place=cluj-napoca&theme=civic', 'Map of Cluj-Napoca', 640, 480.4);
    expect(s).toContain('title="Map of Cluj-Napoca"');
    expect(s).toContain('embed=1');
    expect(s).toContain('place=cluj-napoca');
    expect(s).toContain('width="640" height="480"');
    expect(s).toContain('loading="lazy"');
  });
  it('escapes a title that would break the markup', () => {
    expect(embedSnippet('https://example.org/', 'a "b" <c>')).toContain('title="a &quot;b&quot; &lt;c&gt;"');
  });
});
