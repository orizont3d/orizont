// @vitest-environment happy-dom
// A notice that only informs (a data file did not arrive) closes after 10 s; the time stops while the pointer is
// over it or the focus is inside it (WCAG 2.2.1); a notice that asks for a reload stays. (a): a new route given to
// the notice empties it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { caughtErrors, keepError, resetErrors, type ErrorRoute } from '../core/errors';
import { AUTO_CLOSE_MS, ErrorNotice } from './ErrorNotice';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
beforeEach(() => { vi.useFakeTimers(); resetErrors(); });
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; vi.useRealTimers(); resetErrors(); });

const data = 'data unavailable: https://data.example/v1/data/cluj-napoca/manifest.json (network error)';
function mount(route: ErrorRoute = 'city', routeKey = 'city:cluj-napoca') {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(createElement(ErrorNotice, { lang: 'en', route, routeKey, reload: () => {} })));
}
const rerender = (route: ErrorRoute, routeKey: string) => act(() => root!.render(createElement(ErrorNotice, { lang: 'en', route, routeKey, reload: () => {} })));
const notice = () => host!.querySelector<HTMLElement>('.error-notice');
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe('the background error notice closes by itself when it only informs', () => {
  it('a data file that did not arrive: gone after 10 s', () => {
    mount();
    act(() => keepError(data, 1));
    expect(notice()).not.toBeNull();
    expect(notice()!.getAttribute('role')).toBe('status');
    wait(AUTO_CLOSE_MS - 1);
    expect(notice()).not.toBeNull();
    wait(1);
    expect(notice()).toBeNull();
    expect(caughtErrors()).toEqual([]);
  });
  it('an error that asks for a reload stays', () => {
    mount();
    act(() => keepError('entry.extracted is null', 1));
    wait(AUTO_CLOSE_MS * 3);
    expect(notice()).not.toBeNull();
  });
  it('a data file and a script error together: stays', () => {
    mount();
    act(() => { keepError(data, 1); keepError('boom', 2); });
    wait(AUTO_CLOSE_MS * 2);
    expect(notice()).not.toBeNull();
  });
  it('paused while the pointer is over it, 10 s again once it leaves', () => {
    mount();
    act(() => keepError(data, 1));
    wait(5000);
    act(() => { notice()!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body })); });
    wait(AUTO_CLOSE_MS * 3);
    expect(notice()).not.toBeNull();
    act(() => { notice()!.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body })); });
    wait(AUTO_CLOSE_MS - 1);
    expect(notice()).not.toBeNull();
    wait(1);
    expect(notice()).toBeNull();
  });
  it('paused while the focus is inside it (Close reached with Tab), 10 s again once the focus leaves', () => {
    mount();
    act(() => keepError(data, 1));
    const close = [...notice()!.querySelectorAll('button')].find((b) => b.textContent === 'Close')!;
    act(() => close.focus());
    wait(AUTO_CLOSE_MS * 3);
    expect(notice()).not.toBeNull();
    // A data file has no retry of its own, so Close is the only button
    expect(notice()!.querySelectorAll('button')).toHaveLength(1);
    act(() => close.blur());
    wait(AUTO_CLOSE_MS);
    expect(notice()).toBeNull();
  });
  it('Close is a button the keyboard reaches', () => {
    mount();
    act(() => keepError('boom', 1));
    const close = [...notice()!.querySelectorAll('button')].find((b) => b.textContent === 'Close')!;
    expect(close.getAttribute('type')).toBe('button');
    act(() => close.click());
    expect(notice()).toBeNull();
  });
});

describe('the notice follows the route', () => {
  it('empties on Back to globe and on a story starting; on the globe a city\'s data is not shown', () => {
    mount('city', 'city:cluj-napoca');
    act(() => keepError('boom', 1));
    expect(notice()).not.toBeNull();
    rerender('story', 'story:01');
    expect(notice()).toBeNull();
    act(() => keepError('boom', 2));
    expect(notice()).not.toBeNull();
    rerender('home', 'home');
    expect(notice()).toBeNull();
    act(() => keepError(data, 3));
    expect(notice()).toBeNull();
  });
  it('on the globe it carries its route for the corner (src/index.css)', () => {
    mount('home', 'home');
    act(() => keepError('boom', 1));
    expect(notice()!.getAttribute('data-route')).toBe('home');
  });
});
