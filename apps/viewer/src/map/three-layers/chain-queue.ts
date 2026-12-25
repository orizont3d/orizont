import { perfNow, perfOn } from '../../core/perf';
// The chains of Three layers of one map, one after the other. MapView starts a chain at the style's load, at a
// change of modules and at a change of look, often two in one React commit; each used to run at once, side by side,
// and an older chain (the previous step's modules and theme) could reach the rings or the trees after the current
// one and take them away. Now a chain waits for the one before it on the same map, and a chain that a newer request
// has replaced does nothing more at any of its links. A link that fails is logged with its name and the chain goes
// on with the next link.

/** The longest a chain waits for the one before it (a link that never settles, a fetch that hangs, must not stop the
 *  map's layers from following its steps for good); past it, the older chain stops at its next link anyway. */
export const CHAIN_WAIT_MS = 15000;

const noop = () => undefined;
const nameOf = (f: () => unknown) => f.toString().replace(/\s+/g, ' ').slice(0, 160);

/** A chain of links run in order while `live()` holds; once it no longer holds, the links left do nothing. */
export interface LinkChain {
  then(link: () => unknown): LinkChain;
  /** Settles once every link has run or been skipped; never rejects. */
  readonly done: Promise<void>;
}

const skipped = new WeakSet<object>();
/** &perf=1: the links slower than 500 ms are named in the console. */
const slowOn = perfOn;
function chainOf(p: Promise<void>, live: () => boolean, n: number, label: string, p0: object = live): LinkChain {
  return {
    done: p,
    then(link) {
      const next = p.then(() => { if (live()) { if (!slowOn()) return link(); const t0 = perfNow(); return Promise.resolve(link()).finally(() => { const ms = Math.round(perfNow() - t0); if (ms > 500) console.warn(`${label}: link ${n + 1} took ${ms} ms: ${nameOf(link)}`); }); } if (!skipped.has(p0)) { skipped.add(p0); console.info(`${label}: overtaken, links from ${n + 1} skipped`); } return undefined; }).then(noop, (e) => { console.error(`${label}: link ${n + 1} failed: ${nameOf(link)}`, e); });
      return chainOf(next, live, n + 1, label, p0);
    },
  };
}

/** A chain whose first link runs now (synchronously, as a plain call would), the next ones each after the one before. */
export function linkChain(live: () => boolean, first: () => unknown, label = 'three chain'): LinkChain {
  let p: Promise<void>;
  try { p = Promise.resolve(live() ? first() : undefined).then(noop, (e) => { console.error(`${label}: link 1 failed: ${nameOf(first)}`, e); }); }
  catch (e) { console.error(`${label}: link 1 failed: ${nameOf(first)}`, e); p = Promise.resolve(); }
  return chainOf(p, live, 1, label);
}

interface Queue { gen: number; tail: Promise<void>; running: number }
const queues = new WeakMap<object, Queue>();

/** Runs `start` for `key` after the chain before it on the same key has ended (at most `waitMs`); `start` gets `live`,
 *  true while no newer request was made on that key. With no chain in flight it starts at once (synchronously). The
 *  promise settles once this chain is done (or skipped, when a newer request came before it started); never rejects. */
export function queueChain(key: object, start: (live: () => boolean) => PromiseLike<unknown> | unknown, waitMs = CHAIN_WAIT_MS): Promise<void> {
  const q = queues.get(key) ?? { gen: 0, tail: Promise.resolve(), running: 0 };
  queues.set(key, q);
  const gen = ++q.gen;
  const live = () => q.gen === gen;
  const run = (): Promise<void> => {
    try { return Promise.resolve(start(live)).then(noop, (e) => { console.error('three chain failed', e); }); }
    catch (e) { console.error('three chain failed', e); return Promise.resolve(); }
  };
  const prev = q.tail;
  let ran: Promise<void>;
  if (q.running === 0) ran = run();
  else {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const capped = new Promise<void>((resolve) => { timer = setTimeout(() => { if (live()) console.warn(`three chain: the chain before waited past ${waitMs} ms; this one starts`); resolve(); }, waitMs); });
    ran = Promise.race([prev, capped]).then(() => { clearTimeout(timer); return live() ? run() : undefined; });
  }
  q.running++;
  const tail = ran.then(() => { q.running--; });
  q.tail = tail;
  return tail;
}

/** Settles once the latest chain asked for on `key` is done, including chains asked for while this waits. */
export async function latestChainDone(key: object): Promise<void> {
  for (;;) {
    const q = queues.get(key);
    if (!q) return;
    const tail = q.tail;
    await tail;
    if (queues.get(key)?.tail === tail) return;
  }
}
