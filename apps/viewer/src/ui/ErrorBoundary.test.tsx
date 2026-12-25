import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Crashed, ErrorBoundary } from './ErrorBoundary';
import { codeOf, seenOfThrown } from '../core/error-code';

describe('when a part throws', () => {
  it('keeps the message (to tell a part that did not load) and the code of its report row', () => {
    const e = new Error('boom');
    expect(ErrorBoundary.getDerivedStateFromError(e)).toEqual({ error: 'boom', code: codeOf(seenOfThrown(e)) });
    expect(ErrorBoundary.getDerivedStateFromError('plain')).toEqual({ error: 'plain', code: codeOf({ message: 'plain' }) });
    expect(ErrorBoundary.getDerivedStateFromError(e).code).toMatch(/^[2-9A-HJ-NP-Z]{5}$/);
  });
  it('shows an alert with the way back and the code, without the error message', () => {
    const html = renderToStaticMarkup(<Crashed lang="en" part="Video export" error="boom at https://data.example/x.json" code="A7K2Q" onClose={() => {}} />);
    expect(html).toContain('role="alert"');
    expect(html).toContain('Something went wrong: Video export');
    expect(html).toContain('Code: A7K2Q');
    expect(html).toContain('>Reload</button>');
    expect(html).not.toContain('<details');
    expect(html).not.toContain('boom');
    expect(html).not.toContain('data.example');
  });
  it('in Romanian too', () => {
    const html = renderToStaticMarkup(<Crashed lang="ro" error="boom" code="A7K2Q" />);
    expect(html).toContain('Ceva n-a mers');
    expect(html).toContain('Cod: A7K2Q');
    expect(html).toContain('>Reîncarcă</button>');
    expect(html).not.toContain('boom');
  });
  it('a failed lazy part says it is a load failure and a reload fixes it', () => {
    const html = renderToStaticMarkup(<Crashed lang="en" error="Failed to fetch dynamically imported module: x.js" code="A7K2Q" />);
    expect(html).toContain('could not be loaded');
    expect(html).not.toContain('x.js');
    expect(renderToStaticMarkup(<Crashed lang="en" error="boom" code="A7K2Q" />)).toContain('ran into an error');
  });
  it('renders its children while nothing throws', () => {
    expect(renderToStaticMarkup(<ErrorBoundary><p>map</p></ErrorBoundary>)).toBe('<p>map</p>');
  });
});
