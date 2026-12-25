// The numbers in a step's text are real buttons, named for the callout they show, off on a step not shown.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import MarkText from './MarkText';

describe('a step text with marks', () => {
  it('turns each [n] into a button named for its callout', () => {
    const html = renderToStaticMarkup(<MarkText text="Gara [1], apoi centrul [2]." lang="ro" labels={{ 1: 'Gara' }} active />);
    expect(html.match(/<button/g)?.length).toBe(2);
    expect(html).toContain('aria-label="Arată pe hartă: 1 · Gara"');
    expect(html).toContain('aria-label="Arată pe hartă: 2"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).not.toContain('[1]');
  });
  it('keeps the buttons off on a card that is not the current step', () => {
    expect(renderToStaticMarkup(<MarkText text="a [1]" lang="en" labels={{}} active={false} />)).toContain('disabled');
  });
});
