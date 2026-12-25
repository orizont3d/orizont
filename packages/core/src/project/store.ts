import type { Annotation } from '../annotations/model';
import type { SectionCut } from './sections';
import { CommandBus } from '../commands/bus';
import { commandInfo } from '../commands/catalog';
import { LayerStore } from '../layers/store';
import type { WidgetCard } from './widgets';
import { PROJECT_FORMAT, PROJECT_VERSION, defaultPage, defaultPublish, publishId, type LayerData, type OdProject, type ProjectPage, type ProjectPublish, type ProjectStep, type ProjectTheme, type ProjectView, type ProjectViews, type ProjectChart } from './model';

export interface ProjectMeta { title: string; place: string; savedAt: string | null; view: ProjectView | null; theme: ProjectTheme; steps: ProjectStep[]; page: ProjectPage; publish: ProjectPublish; views: ProjectViews | null; charts?: ProjectChart[] }
export interface ProjectSnapshot { meta: ProjectMeta; annotations: Annotation[]; data: ReadonlyMap<string, LayerData>; widgets: WidgetCard[]; sections: SectionCut[] }

export const defaultMeta = (place = 'cluj-napoca', title = 'Untitled map'): ProjectMeta => ({ title, place, savedAt: null, view: null, theme: { id: null, overrides: {} }, steps: [], page: defaultPage(title), publish: defaultPublish(title), views: null });

export class ProjectStore {
  readonly bus: CommandBus;
  readonly layers: LayerStore;
  private snap: ProjectSnapshot;
  private listeners = new Set<() => void>();

  constructor(opts: { bus?: CommandBus; layers?: LayerStore; meta?: ProjectMeta } = {}) {
    this.bus = opts.bus ?? opts.layers?.bus ?? new CommandBus();
    this.layers = opts.layers ?? new LayerStore(this.bus);
    this.snap = { meta: opts.meta ?? defaultMeta(), annotations: [], data: new Map(), widgets: [], sections: [] };
  }
  subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  getSnapshot = () => this.snap;
  private put(p: Partial<ProjectSnapshot>) { this.snap = { ...this.snap, ...p }; this.listeners.forEach((l) => l()); }

  /** A step puts back ONLY what it changed (`undo` gets what `do` returned): what arrived after it without being a step
   *  (a layer's data, the time of the last save) stays. */
  private run<B>(id: string, label: string, doIt: () => B, undoIt: (before: B) => void, key?: string) {
    let before: { v: B } | null = null;
    this.bus.execute({ id, label, description: commandInfo(id)?.description, key, do: () => { before = { v: doIt() }; }, undo: () => { if (before) undoIt(before.v); } });
  }

  /** Title, view, theme, steps, page, publish: one undo step (`key` merges a run of edits of one field). */
  setMeta(patch: Partial<Omit<ProjectMeta, 'savedAt' | 'place'>>, label = 'Edit the project', key?: string, commandId = 'project.meta') {
    const keys = Object.keys(patch) as (keyof typeof patch)[];
    this.run(commandId, label,
      () => { const was = Object.fromEntries(keys.map((k) => [k, this.snap.meta[k]])); this.put({ meta: { ...this.snap.meta, ...patch } }); return was; },
      (was) => this.put({ meta: { ...this.snap.meta, ...was } }), key);
  }
  setAnnotations(list: Annotation[], label = 'Edit the drawings') {
    this.run('project.annotations', label, () => { const was = this.snap.annotations; this.put({ annotations: list }); return was; }, (was) => this.put({ annotations: was }));
  }
  /** The charts made from tables (COADA #15): the whole list as one undo step. */
  setCharts(list: ProjectChart[], label = 'Edit the charts') {
    this.run('project.charts', label, () => { const was = this.snap.meta.charts; this.put({ meta: { ...this.snap.meta, charts: list } }); return was; }, (was) => this.put({ meta: { ...this.snap.meta, charts: was } }));
  }
  /** The indicator cards (COADA #14): add, change, remove, reorder are each one undo step. */
  setWidgets(list: WidgetCard[], label = 'Edit the indicator cards') {
    this.run('project.widgets', label, () => { const was = this.snap.widgets; this.put({ widgets: list }); return was; }, (was) => this.put({ widgets: was }));
  }
  /** COADA #35: the sections and cut-away boxes, the whole list as one undo step (`key` merges a slider dragged). */
  setSections(list: SectionCut[], label = 'Edit the sections', key?: string) {
    this.run('project.sections', label, () => { const was = this.snap.sections; this.put({ sections: list }); return was; }, (was) => this.put({ sections: was }), key);
  }
  /** Where a layer's features are (they arrive after the fact: a file read, a place layer served): not an undo step. */
  setData(id: string, d: LayerData) { const m = new Map(this.snap.data); m.set(id, d); this.put({ data: m }); }
  dataOf(id: string): LayerData { return this.snap.data.get(id) ?? (this.layers.get(id)?.kind === 'module' ? { kind: 'module' } : { kind: 'none' }); }
  /** The time of the last save: not an undo step (saving does not change the work). */
  markSaved(at: string) { this.put({ meta: { ...this.snap.meta, savedAt: at } }); }

  toProject(): OdProject {
    const { meta, annotations, widgets, sections } = this.snap;
    const layers = this.layers.getSnapshot().layers.map((r) => ({ ...r, data: this.dataOf(r.id) }));
    return { format: PROJECT_FORMAT, version: PROJECT_VERSION, title: meta.title, place: meta.place, savedAt: meta.savedAt, view: meta.view, theme: meta.theme, layers, groups: this.layers.getSnapshot().groups, annotations, steps: meta.steps, page: meta.page,
      // the page folder name as typed may be empty or not a folder name: the file always carries a valid one
      publish: { ...meta.publish, id: publishId(meta.publish.id, meta.title) }, widgets,
      ...(meta.views ? { views: meta.views } : {}), ...(meta.charts?.length ? { charts: meta.charts } : {}),
      // only when there are some: a project without sections reads back exactly as before
      ...(sections.length ? { sections } : {}) };
  }

  /** A checked project (validateProject) replaces the work: ONE undo step that puts everything back. `also` joins
   *  another store's part to the same step. */
  open(p: OdProject, also?: { do(): void; undo(): void }) {
    const prev = { snap: this.snap, layers: this.layers.getSnapshot() };
    const data = new Map<string, LayerData>(p.layers.map((l) => [l.id, l.data]));
    const meta: ProjectMeta = { title: p.title, place: p.place, savedAt: p.savedAt, view: p.view, theme: p.theme, steps: p.steps, page: p.page, publish: p.publish, views: p.views ?? null, charts: p.charts ?? [] };
    const records = p.layers.map(({ data: _d, ...r }) => r);
    this.bus.execute({
      id: 'project.open', label: `Open project ${p.title}`, description: commandInfo('project.open')?.description,
      do: () => { also?.do(); this.layers.load({ layers: records, groups: p.groups }); this.put({ meta, annotations: p.annotations, data, widgets: p.widgets ?? [], sections: p.sections ?? [] }); },
      undo: () => { also?.undo(); this.layers.load(prev.layers); this.put(prev.snap); },
    });
  }
}
