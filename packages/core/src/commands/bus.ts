// Every change to the work is a COMMAND, run through a bus that keeps the undo / redo history and shows it. One bus
// can serve several stores: one history, one Ctrl+Z. Commands carry a name (`id`, from the catalog in catalog.ts) and
// a label, so the command search (Cmd+K) can list them.
//
// A command is imperative (`do` / `undo` closures over its store), so any store can take part without sharing a state type.

export interface CommandInfo {
  /** The command's name in the catalog (`layer.move`, `layer.style`, `tune.set`...). */
  id: string;
  /** What the History list and the live region say: "Move Parks up". */
  label: string;
  /** Longer, for the command search. */
  description?: string;
  /** The mode the command belongs to: absent = any page of the app; `story` = the story editor, so a command search
   *  outside the editor leaves it out (catalog.ts commandsFor). */
  scope?: 'story';
}

export interface Command extends CommandInfo {
  do(): void;
  undo(): void;
  /** Two commands with the same key in a row become one step (a slider dragged, a color typed): the first one's undo
   *  is kept, the last one's do. */
  key?: string;
}

export interface HistoryStep { id: string; label: string; done: boolean; at: number }

type Listener = () => void;

export class CommandBus {
  private done: (Command & { at: number })[] = [];
  private undone: (Command & { at: number })[] = [];
  private listeners = new Set<Listener>();
  private snap: BusSnapshot;
  readonly limit: number;
  private now: () => number;
  /** The commands of the batch being run (null outside one). */
  private open: Command[] | null = null;

  constructor(limit = 200, now: () => number = Date.now) { this.limit = limit; this.now = now; this.snap = this.build(); }

  private build(): BusSnapshot {
    return {
      canUndo: this.done.length > 0, canRedo: this.undone.length > 0,
      undoLabel: this.done.at(-1)?.label ?? null, redoLabel: this.undone.at(-1)?.label ?? null,
      steps: [...this.done.map((c) => ({ id: c.id, label: c.label, done: true, at: c.at })), ...[...this.undone].reverse().map((c) => ({ id: c.id, label: c.label, done: false, at: c.at }))],
      position: this.done.length,
    };
  }
  private emit() { this.snap = this.build(); this.listeners.forEach((l) => l()); }
  subscribe = (l: Listener) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  getSnapshot = () => this.snap;

  execute(c: Command) {
    if (this.open) { c.do(); this.open.push(c); return; }
    const last = this.done.at(-1);
    c.do();
    if (c.key && last?.key === c.key && !this.undone.length) {
      this.done[this.done.length - 1] = { ...c, undo: last.undo, at: last.at };
    } else {
      this.done.push({ ...c, at: this.now() });
      if (this.done.length > this.limit) this.done.shift();
    }
    this.undone = [];
    this.emit();
  }
  /**
   * Several commands as ONE undo step. The commands `run` executes on this bus are done at once, in order, and kept as a
   * single step that undoes them in reverse order (and does them again, in order, on redo). A batch inside a batch joins
   * the outer one. If `run` throws, what was already done is undone, nothing is recorded and the error goes on. A batch
   * that executed nothing records nothing. Returns whether a step was recorded.
   */
  batch(info: CommandInfo, run: () => void): boolean {
    if (this.open) { run(); return false; }
    const parts: Command[] = [];
    this.open = parts;
    try { run(); } catch (e) {
      this.open = null;
      for (const p of [...parts].reverse()) p.undo();
      throw e;
    } finally { this.open = null; }
    if (!parts.length) return false;
    this.done.push({ ...info, do: () => { for (const p of parts) p.do(); }, undo: () => { for (const p of [...parts].reverse()) p.undo(); }, at: this.now() });
    if (this.done.length > this.limit) this.done.shift();
    this.undone = [];
    this.emit();
    return true;
  }
  undo(): CommandInfo | null { const c = this.done.pop(); if (!c) return null; c.undo(); this.undone.push(c); this.emit(); return c; }
  redo(): CommandInfo | null { const c = this.undone.pop(); if (!c) return null; c.do(); this.done.push(c); this.emit(); return c; }
  /** Undo or redo until `position` steps are done (a click on a line of the History list). */
  jump(position: number) {
    while (this.done.length > position && this.done.length) { const c = this.done.pop()!; c.undo(); this.undone.push(c); }
    while (this.done.length < position && this.undone.length) { const c = this.undone.pop()!; c.do(); this.done.push(c); }
    this.emit();
  }
  /** Forget the history (a project opened in place of the current work is itself a step; this is for a new session). */
  clear() { this.done = []; this.undone = []; this.emit(); }
}

export interface BusSnapshot { canUndo: boolean; canRedo: boolean; undoLabel: string | null; redoLabel: string | null; steps: HistoryStep[]; position: number }

/** A command that sets a value and puts the old one back: the common case (a field, a slider, a list). */
export function setter<T>(info: CommandInfo & { key?: string }, get: () => T, set: (v: T) => void, next: T): Command {
  let before: T;
  let first = true;
  return { ...info, do: () => { if (first) { before = get(); first = false; } set(next); }, undo: () => set(before) };
}
