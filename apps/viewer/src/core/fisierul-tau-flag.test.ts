// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { FILE_DEFAULT, FILE_FLAG, FILE_ITEM, fileOn } from './fisierul-tau-flag';
import { MoreMenu } from '../ui/MoreMenu';
import { closeFilePanel, filePanelOpen } from '../userdata/file-panel-state';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLElement | null = null;
const menu = (openFile?: boolean) => {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(createElement(MoreMenu, { lang: 'en', themes: [], theme: 'x', onTheme: () => {}, onLang: () => {}, table: false, onTable: () => {}, onCopyLink: () => true, onKeys: () => {}, ...(openFile === undefined ? {} : { openFile }) })));
  return host;
};
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; closeFilePanel(); });

describe('the fisierul-tau flag', () => {
  it('is off by default', () => {
    expect(FILE_FLAG).toBe('fisierul-tau');
    expect(FILE_DEFAULT).toBe(false);
    expect(fileOn()).toBe(false);
    expect(fileOn('')).toBe(false);
    expect(fileOn('?f=pini')).toBe(false);
    expect(fileOn('?f=fisierul-taux')).toBe(false);
  });
  it('is on with f=fisierul-tau, alone, repeated or in a list, or with the default on', () => {
    expect(fileOn('?f=fisierul-tau')).toBe(true);
    expect(fileOn('?f=howto,fisierul-tau')).toBe(true);
    expect(fileOn('?f=a&f=FISIERUL-TAU')).toBe(true);
    expect(fileOn('', true)).toBe(true);
  });
  it('without the parameter the "..." menu is as before: no "Open a file" item', () => {
    const h = menu();
    act(() => h.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!.click());
    expect(h.querySelector('[data-item="table"]')).not.toBeNull();
    expect(h.querySelector('[data-item="file"]')).toBeNull();
    expect(h.textContent).not.toContain(FILE_ITEM.en);
  });
  it('with the flag the menu has "Open a file...", and choosing it opens the dialog', () => {
    const h = menu(true);
    act(() => h.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!.click());
    const item = h.querySelector<HTMLElement>('[data-item="file"]')!;
    expect(item.textContent).toContain('Open a file...');
    expect(filePanelOpen()).toBe(false);
    act(() => item.click());
    expect(filePanelOpen()).toBe(true);
  });
});
