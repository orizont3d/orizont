// A promise bounded in time.
// Pure; loaded with the export and the end card.

/** The promise, or an error naming `what` after `seconds`. */
export function withTimeout<T>(p: Promise<T>, seconds: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([p, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`${what} in ${seconds} s`)), seconds * 1000); })]).finally(() => clearTimeout(timer));
}

/** The promise's value, or null (with a warning naming `what`) when it fails or takes over `seconds`: the caller's
 *  fallback then stands in. */
export async function orNull<T>(p: Promise<T | null>, seconds: number, what: string): Promise<T | null> {
  try { return await withTimeout(p, seconds, what); } catch (e) { console.warn(`export: ${what}: ${e instanceof Error ? e.message : String(e)}; the fallback stands in`); return null; }
}
