// "Only the latest request draws" for a layer set from async code: each call of a layer's setter on a
// map takes a token before its first await; after an await it goes on only while no newer call (an off, a new look, a
// clock tick) has taken one since. A guard that compares the request's own theme with itself stops nothing.
const seqs = new WeakMap<object, Map<string, number>>();

/** A new request for the layer `name` on map `m`: the function returned is true while it is still the latest. */
export function newRequest(m: object, name: string): () => boolean {
  let s = seqs.get(m);
  if (!s) { s = new Map(); seqs.set(m, s); }
  const n = (s.get(name) ?? 0) + 1;
  s.set(name, n);
  return () => seqs.get(m)?.get(name) === n;
}
