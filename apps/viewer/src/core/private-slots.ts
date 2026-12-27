/// <reference path="./od-private.d.ts" />
// The one place where the public app asks for the pieces that are not public (the panels and tools behind a flag, the
// parked tools, the map effects no published story needs, the private content). An empty slot is a panel that draws
// nothing and a module that is null, as the stubs of the public build were. The props of each slot and the functions of each module are declared in the public app
// (core/private-slot-types.ts). The dependency goes one way, private -> public, as for the routes
// (core/private-routes.ts).
import { createElement, type ComponentType, type FunctionComponent } from 'react';
import { lazyRetry } from '@orizont3d/data/load-retry';
import type { PrivateComponents, PrivateModules } from './private-slot-types';

export type { PrivateComponents, PrivateModules } from './private-slot-types';

/** What a registration may name: a loader per slot, typed by the slot (a panel: its module with the component as
 *  default; a module: the module). */
export type PrivateLoaders =
  & { [K in keyof PrivateComponents]?: () => Promise<{ default: ComponentType<PrivateComponents[K]> }> }
  & { [K in keyof PrivateModules]?: () => Promise<PrivateModules[K]> };
export type PrivateSlot = keyof PrivateComponents | keyof PrivateModules;

const loaders = new Map<string, () => Promise<unknown>>();

/** Adds the loaders of some slots. A missing loader registers nothing; the last registration of a slot wins. */
export function registerPrivate(add: PrivateLoaders): void {
  for (const [name, load] of Object.entries(add)) if (typeof load === 'function') loaders.set(name, load as () => Promise<unknown>);
}

/** True when the slot has a loader. */
export const privateRegistered = (name: PrivateSlot): boolean => loaders.has(name);
/** Whether a control that opens the slot's panel is shown: never one that would open nothing. */
export const hasPrivate = privateRegistered;


// The registration is loaded once: at start by the entries, which import it first and then say so (`privateReady`):
// main.tsx and the tests' setup the full app's (`virtual:od-private`), main-core.tsx the part of Core
// (`virtual:od-private-core`); otherwise (a lab page, the story page's map) the part of Core, on the first ask, here.
let ready = false;
let loading: Promise<unknown> | null = null;
const registration = (): Promise<unknown> => (ready ? Promise.resolve() : (loading ??= import('virtual:od-private-core').then(() => { ready = true; }, () => { ready = true; })));

/** Called by an entry right after its `import 'virtual:od-private'` (or `-core`): the table is filled, no slot needs to wait. */
export function privateReady(): void {
  ready = true;
}

/** Empties the table and forgets that the registration was loaded (for the tests). */
export function resetPrivate(): void {
  loaders.clear();
  ready = false;
  loading = null;
}

const Nothing: FunctionComponent<object> = () => null;

/** The panel of a slot: the registered one, loaded on first render (a chunk of its own, asked for again when it fails,
 *  as every lazy view of the app: lazyRetry), or one that draws nothing. Once the table is filled, an empty slot draws
 *  nothing at once, without suspending. */
export function privateLazy<K extends keyof PrivateComponents>(name: K): FunctionComponent<PrivateComponents[K]> {
  type P = PrivateComponents[K];
  const Lazy = lazyRetry<ComponentType<P>>(() => registration().then(() => {
    const load = loaders.get(name) as (() => Promise<{ default: ComponentType<P> }>) | undefined;
    return load ? load() : { default: Nothing as ComponentType<P> };
  }));
  const Slot: FunctionComponent<P> = (props) => (ready && !loaders.has(name) ? null : createElement(Lazy as ComponentType<P>, props));
  Slot.displayName = `Private(${name})`;
  return Slot;
}

/** The module of a slot, or null when nothing is registered (the public build). */
export function privateModule<K extends keyof PrivateModules>(name: K): Promise<PrivateModules[K] | null> {
  return registration().then(() => {
    const load = loaders.get(name) as (() => Promise<PrivateModules[K]>) | undefined;
    return load ? load() : null;
  });
}
