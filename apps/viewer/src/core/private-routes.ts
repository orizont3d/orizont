// Pages that an app built on top of the viewer adds to it: a name -> a page shown in place of the map. The viewer's
// entry (main.tsx) reads the `studio` parameter of the link and asks this table for the page of that name. The viewer
// registers nothing and imports no such page: with an empty table the routes do not exist, and the link opens the map.
// The dependency goes one way: the app that owns the pages imports this file, registers them, then imports the
// viewer's entry. Nothing here knows what the pages are.
import type { ComponentType } from 'react';

/** A page that takes the whole window (no props: it reads the link itself). */
export type PrivatePage = ComponentType<Record<string, never>>;

const pages = new Map<string, PrivatePage>();

/** Adds the page of a route. A missing page (null, undefined) registers nothing, so a caller may pass a page that
 *  its own build left out. The last registration of a name wins. */
export function registerPrivateRoute(name: string, page: PrivatePage | null | undefined): void {
  if (page) pages.set(name, page);
}

/** The page registered under `name`, or null: the route does not exist. */
export function privateRoute(name: string | null | undefined): PrivatePage | null {
  return name ? pages.get(name) ?? null : null;
}

/** The registered names, in the order they were added. */
export const privateRouteNames = (): string[] => [...pages.keys()];

/** Empties the table (for the tests). */
export function resetPrivateRoutes(): void {
  pages.clear();
}
