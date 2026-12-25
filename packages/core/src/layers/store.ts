// The layer store. One list of layer records (top first = drawn on top) and the groups, changed ONLY through commands
// on a CommandBus, so every change is undoable and shows in the History list. React reads it with
// useSyncExternalStore(store.subscribe, store.getSnapshot).
//
// Lists that already exist are not replaced at once: `sync` is their adapter. It takes the ids the old list has now,
// adds records for new ids (made by the adapter function), drops the gone ones, and keeps everything the person set
// (order, group, style...). A record dropped by `sync` is kept aside, so an undo in the old list brings the layer back
// with its look and at its place.
import { CommandBus, type Command } from '../commands/bus';
import { commandInfo } from '../commands/catalog';
import { blocks, moveTo, normalizeGroups, setGroup, step, stepGroup } from './order';
import type { LayerGroup, LayerRecord } from './types';

export interface LayerState { layers: LayerRecord[]; groups: LayerGroup[] }
type Part = 'style' | 'filter' | 'labels' | 'popup' | 'provenance' | 'sample';

export class LayerStore {
  private state: LayerState = { layers: [], groups: [] };
  private listeners = new Set<() => void>();
  private aside = new Map<string, { record: LayerRecord; index: number }>();
  private seq = 0;
  readonly bus: CommandBus;

  constructor(bus: CommandBus = new CommandBus(), initial?: Partial<LayerState>) {
    this.bus = bus;
    if (initial) this.state = { layers: normalizeGroups(initial.layers ?? []), groups: initial.groups ?? [] };
  }

  subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  getSnapshot = () => this.state;
  get(id: string) { return this.state.layers.find((l) => l.id === id); }
  private put(s: LayerState) { this.state = s; this.listeners.forEach((l) => l()); }

  /** A command that replaces the state with `f(state)` and puts back the state it found. */
  private cmd(id: string, label: string, f: (s: LayerState) => LayerState, key?: string): Command {
    let before: LayerState | null = null, after: LayerState | null = null;
    return { id, label, description: commandInfo(id)?.description, key, do: () => { before = this.state; after = f(this.state); this.put(after); }, undo: () => { if (before && after) this.put(this.rebase(before, after)); } };
  }
  /** The state a step found, with what changed since WITHOUT being a step kept as it is now: a layer `sync` brought in
   *  stays (on top), one it took out stays out, a folded group stays folded. */
  private rebase(before: LayerState, after: LayerState): LayerState {
    const now = this.state;
    const then = new Set(after.layers.map((l) => l.id)), here = new Set(now.layers.map((l) => l.id));
    const came = now.layers.filter((l) => !then.has(l.id));
    const gone = new Set(after.layers.filter((l) => !here.has(l.id)).map((l) => l.id));
    const folded = new Map(now.groups.map((g) => [g.id, g.collapsed]));
    const groups = before.groups.map((g) => (folded.has(g.id) && folded.get(g.id) !== g.collapsed ? { ...g, collapsed: folded.get(g.id)! } : g));
    const ids = new Set(groups.map((g) => g.id));
    if (!came.length && !gone.size && groups.every((g, i) => g === before.groups[i])) return before;
    return { groups, layers: normalizeGroups([...came.map((l) => (l.group && !ids.has(l.group) ? { ...l, group: null } : l)), ...before.layers.filter((l) => !gone.has(l.id))]) };
  }
  private run(id: string, label: string, f: (s: LayerState) => LayerState, key?: string) { this.bus.execute(this.cmd(id, label, f, key)); }
  private name(id: string) { return this.get(id)?.name ?? id; }

  add(record: LayerRecord, at = 0) { this.run('layer.add', `Add ${record.name}`, (s) => { const layers = s.layers.slice(); layers.splice(Math.max(0, Math.min(at, layers.length)), 0, record); return { ...s, layers }; }); }
  remove(id: string) { if (this.get(id)) this.run('layer.remove', `Remove ${this.name(id)}`, (s) => ({ ...s, layers: s.layers.filter((l) => l.id !== id) })); }
  /** One step up (-1) or down (+1); at a group's edge the layer first leaves the group (core/layers/order.ts). */
  move(id: string, dir: -1 | 1) { if (this.get(id)) this.run('layer.move', `Move ${this.name(id)} ${dir < 0 ? 'up' : 'down'}`, (s) => ({ ...s, layers: step(s.layers, id, dir) })); }
  /** A drop at a list position (the drag); the layer takes the group of the place it lands in. */
  moveToIndex(id: string, index: number) {
    if (!this.get(id)) return;
    this.run('layer.move', `Move ${this.name(id)}`, (s) => {
      const moved = moveTo(s.layers, id, index);
      const i = moved.findIndex((l) => l.id === id);
      const above = moved[i - 1]?.group ?? null, below = moved[i + 1]?.group ?? null;
      const g = above && above === below ? above : (moved[i].group && (above === moved[i].group || below === moved[i].group) ? moved[i].group : null);
      return { ...s, layers: normalizeGroups(moved.map((l) => (l.id === id ? { ...l, group: g ?? null } : l))) };
    });
  }
  setGroup(id: string, group: string | null) {
    const g = group ? this.state.groups.find((x) => x.id === group) : null;
    if (this.get(id)) this.run('layer.group', g ? `Put ${this.name(id)} in ${g.name}` : `Take ${this.name(id)} out of its group`, (s) => ({ ...s, layers: setGroup(s.layers, id, g ? g.id : null) }));
  }
  setVisible(id: string, visible: boolean) { if (this.get(id)) this.run('layer.visible', `${visible ? 'Show' : 'Hide'} ${this.name(id)}`, (s) => ({ ...s, layers: s.layers.map((l) => (l.id === id ? { ...l, visible } : l)) })); }
  rename(id: string, name: string) { const n = name.trim().slice(0, 120); if (n && this.get(id)) this.run('layer.rename', `Rename ${this.name(id)} to ${n}`, (s) => ({ ...s, layers: s.layers.map((l) => (l.id === id ? { ...l, name: n } : l)) }), `rename:${id}`); }
  /** Style, filter, labels, pop-up or provenance of a layer. `key` merges a run of edits of one control into one step. */
  patch<P extends Part>(id: string, part: P, value: LayerRecord[P], label?: string, key?: string) {
    if (!this.get(id)) return;
    const ids: Record<Part, string> = { style: 'layer.style', filter: 'layer.filter', labels: 'layer.labels', popup: 'layer.popup', provenance: 'layer.provenance', sample: 'layer.provenance' };
    this.run(ids[part], label ?? `${commandInfo(ids[part])!.label}: ${this.name(id)}`, (s) => ({ ...s, layers: s.layers.map((l) => (l.id === id ? { ...l, [part]: value } : l)) }), key);
  }

  addGroup(name: string, withLayer?: string): string {
    const id = `g${Date.now().toString(36)}${++this.seq}`;
    const n = name.trim().slice(0, 120) || 'Group';
    this.run('group.add', `Add group ${n}`, (s) => ({ groups: [...s.groups, { id, name: n, collapsed: false }], layers: withLayer ? setGroup(s.layers, withLayer, id) : s.layers }));
    return id;
  }
  removeGroup(id: string) { const g = this.state.groups.find((x) => x.id === id); if (g) this.run('group.remove', `Remove group ${g.name}`, (s) => ({ groups: s.groups.filter((x) => x.id !== id), layers: s.layers.map((l) => (l.group === id ? { ...l, group: null } : l)) })); }
  moveGroup(id: string, dir: -1 | 1) { const g = this.state.groups.find((x) => x.id === id); if (g) this.run('group.move', `Move group ${g.name} ${dir < 0 ? 'up' : 'down'}`, (s) => ({ ...s, layers: stepGroup(s.layers, id, dir) })); }
  renameGroup(id: string, name: string) { const n = name.trim().slice(0, 120); if (n) this.run('group.rename', `Rename group to ${n}`, (s) => ({ ...s, groups: s.groups.map((g) => (g.id === id ? { ...g, name: n } : g)) }), `grename:${id}`); }
  /** Folding a group in the list is a view, not an edit: no undo step. */
  setCollapsed(id: string, collapsed: boolean) { this.put({ ...this.state, groups: this.state.groups.map((g) => (g.id === id ? { ...g, collapsed } : g)) }); }
  /** A whole new state (a project opened): one undo step. */
  replace(next: LayerState, label: string, commandId = 'project.open') { this.run(commandId, label, () => ({ layers: normalizeGroups(next.layers), groups: next.groups })); }

  /** Sets the state WITHOUT a command: only for a composite command of another store (the project's "Open project"),
   *  which puts the state back itself on undo. */
  load(next: LayerState) { this.put({ layers: normalizeGroups(next.layers), groups: next.groups }); }

  /** The adapter for an old list: `ids` = the layers it has now (in its own order); `make(id)` builds a record for an id
   *  seen for the first time. New ids go on top, in the old list's order. Not an undo step (the old list's own change is the step). */
  sync(ids: readonly string[], make: (id: string) => LayerRecord) {
    const want = new Set(ids);
    let layers = this.state.layers.filter((l) => {
      if (want.has(l.id)) return true;
      this.aside.set(l.id, { record: l, index: this.state.layers.indexOf(l) });
      return false;
    });
    const have = new Set(layers.map((l) => l.id));
    const fresh = ids.filter((id) => !have.has(id));
    if (!fresh.length && layers.length === this.state.layers.length) return;
    const top: LayerRecord[] = [];
    for (const id of fresh) {
      const back = this.aside.get(id);
      if (back) { layers.splice(Math.min(back.index, layers.length), 0, back.record); this.aside.delete(id); }
      else top.push(make(id));
    }
    layers = [...top, ...layers];                     // new ids on top, in the order the old list gives them
    const groups = new Set(this.state.groups.map((g) => g.id));
    this.put({ ...this.state, layers: normalizeGroups(layers.map((l) => (l.group && !groups.has(l.group) ? { ...l, group: null } : l))) });
  }

  /** The list as blocks (a group's members together), for the panels. */
  blocks() { return blocks(this.state.layers); }
}
