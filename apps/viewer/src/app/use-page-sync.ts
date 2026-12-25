// What the app writes back to the page as its state changes: the link, the theme's CSS variables, the chase camera.
import { useEffect } from 'react';
import { applyChase } from '../core/drive';
import { themeVars } from '../core/theme-vars';
import type { AppState, Theme } from '../core/types';
import { writeState } from '../core/url-state';

/** The drive's chase camera follows the theme's own values. */
export function useThemeChase(theme: Theme) {
  useEffect(() => applyChase(theme.fx?.chase), [theme.fx?.chase]);
}

/** The state is kept in the link, so a reload or a shared link opens the same view. */
export function useUrlStateSync(state: AppState) {
  // Keep the URL in sync (replace, not push: moving the map should not flood the history). Debounced: the clock and
  // the growth animations change the state many times a second, and Safari refuses more than 100 replaceState / 30 s.
  useEffect(() => {
    const timer = window.setTimeout(() => window.history.replaceState(null, '', writeState(state)), 400);
    return () => window.clearTimeout(timer);
  }, [state]);
}

/** The theme's tokens on the page: the UI reads only these. */
export function useThemeCssVars(theme: Theme) {
  // The theme's tokens become CSS variables: the UI reads only these.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.mode = theme.mode;
    for (const [k, v] of Object.entries(themeVars(theme))) if (v === null) root.style.removeProperty(k); else root.style.setProperty(k, v);
  }, [theme]);
}
