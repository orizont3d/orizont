import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CloseButton } from './CloseButton';

describe('CloseButton', () => {
  it('is a named button with a hidden icon', () => {
    const html = renderToStaticMarkup(<CloseButton ref={null} label="Close" onClose={() => {}} />);
    expect(html).toMatch(/^<button type="button" class="icon-button space-close" aria-label="Close" title="Close"><svg [^>]*aria-hidden="true"/);
  });
});
