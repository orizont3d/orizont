import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ModePill } from './ModePill';

describe('the modes as a segmented pill', () => {
  it('is a tab list with only the current tab in the Tab order', () => {
    const html = renderToStaticMarkup(<ModePill current="drive" available={['explore', 'drive', 'story']} lang="en" onMode={() => {}} />);
    expect(html).toContain('role="tablist" aria-label="Mode"');
    expect(html.match(/role="tab"/g)).toHaveLength(3);
    expect(html).toMatch(/aria-selected="true" tabindex="0" class="is-active">Drive</);
    expect(html.match(/tabindex="-1"/g)).toHaveLength(2);
    expect(html).not.toContain('Walk');
  });
});
