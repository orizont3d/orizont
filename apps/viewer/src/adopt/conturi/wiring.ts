// The account panel's wiring to the app: the service client, the sign-in link's token from the address bar (removed
// at once), the current view as a project, and opening a saved project on the map (view, theme, layers) when it is for
// the same place.
import { useState } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import type { AccountAppBridge } from './bridge';
import { emailLink, projectFromView, signinToken, withoutToken, type OdProjectLike } from './core';
import { googleReturn } from './google';
import { sharedClient } from './session';

export interface WiringInput { map: MLMap | null; place: string; app?: AccountAppBridge }

export function useAccountWiring({ map, place, app }: WiringInput) {
  const client = sharedClient();
  const [token] = useState(() => (typeof window === 'undefined' ? null : signinToken(window.location.hash)));
  const [link] = useState(() => (typeof window === 'undefined' ? null : emailLink(window.location.hash)));
  const [google] = useState(() => (typeof window === 'undefined' ? null : googleReturn(window.location.hash)));
  const dropToken = () => history.replaceState(history.state, '', `${location.pathname}${location.search}${withoutToken(location.hash)}`);
  const currentProject = (title: string): OdProjectLike => {
    const view = map ? (() => { const c = map.getCenter(); return { center: [c.lng, c.lat] as [number, number], zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() }; })() : null;
    return projectFromView({ title, place, view, theme: app?.theme ?? null, modules: app?.modules ?? [] });
  };
  const onOpen = (p: OdProjectLike): 'ok' | 'other-place' => {
    if (p.place !== place) return 'other-place';
    const patch: { theme?: string; modules?: string[] } = {};
    if (p.theme?.id) patch.theme = p.theme.id;
    if (Array.isArray(p.modules)) patch.modules = p.modules.filter((m): m is string => typeof m === 'string');
    if (app && (patch.theme || patch.modules)) app.apply(patch);
    if (map && p.view) map.jumpTo({ center: p.view.center, zoom: p.view.zoom, bearing: p.view.bearing, pitch: p.view.pitch });
    return 'ok';
  };
  return { client, token, link, google, dropToken, currentProject, onOpen };
}
