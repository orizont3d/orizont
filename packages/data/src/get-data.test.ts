// The launch path's data files end in data or in a said "data unavailable", never in a silent null or an open request.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getData, onDataUnavailable } from './get-data';

const ok = (body: unknown, type = 'application/json') => async () => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': type } });
const status = (n: number) => async () => new Response('nope', { status: n, headers: { 'content-type': 'text/plain' } });
const f = (x: () => Promise<Response>) => x as unknown as typeof fetch;

describe('getData', () => {
  const said: string[] = [];
  let off = () => {};
  afterEach(() => { off(); said.length = 0; vi.restoreAllMocks(); });
  const listen = () => { vi.spyOn(console, 'error').mockImplementation(() => {}); off = onDataUnavailable((x) => said.push(`${x.url} ${x.reason}`)); };

  it('returns the JSON on a 2xx and says nothing', async () => {
    listen();
    expect(await getData('m.json', { fetcher: f(ok({ a: 1 })) })).toEqual({ a: 1 });
    expect(said).toEqual([]);
  });
  it('a 404 is null and said, with its status', async () => {
    listen();
    expect(await getData('x/manifest.json', { fetcher: f(status(404)) })).toBeNull();
    expect(said).toEqual(['x/manifest.json 404']);
    expect(console.error).toHaveBeenCalledWith('data unavailable: x/manifest.json (404)');
  });
  it('an HTML fallback page with 200 is not data', async () => {
    listen();
    expect(await getData('b.geojson', { fetcher: f(ok('<html>', 'text/html; charset=utf-8')) })).toBeNull();
    expect(said[0]).toMatch(/HTML/);
  });
  it('a body that is not JSON is null and said', async () => {
    listen();
    const bad = async () => new Response('{oops', { status: 200, headers: { 'content-type': 'application/json' } });
    expect(await getData('c.json', { fetcher: f(bad) })).toBeNull();
    expect(said).toEqual(['c.json not JSON']);
  });
  it('a network error is null and said', async () => {
    listen();
    expect(await getData('d.json', { fetcher: f(async () => { throw new TypeError('Failed to fetch'); }) })).toBeNull();
    expect(said).toEqual(['d.json network error']);
  });
  it('a request that never answers ends at the time limit', async () => {
    listen();
    const hang = ((_u: string, init?: RequestInit) => new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
    })) as unknown as typeof fetch;
    const t0 = Date.now();
    expect(await getData('slow.json', { fetcher: hang, timeoutMs: 50 })).toBeNull();
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(said[0]).toMatch(/^slow\.json no answer in/);
  });
  it('passes a signal to every request', async () => {
    listen();
    const spy = vi.fn(ok({}));
    await getData('e.json', { fetcher: spy as unknown as typeof fetch });
    expect((spy.mock.calls[0] as unknown[])[1]).toHaveProperty('signal');
  });
  it('A layer\'s file (background) is said with background: true; the others without the field', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fails: unknown[] = [];
    off = onDataUnavailable((x) => fails.push(x));
    await getData('flights/index.json', { fetcher: f(status(404)), background: true });
    await getData('x/manifest.json', { fetcher: f(status(404)) });
    expect(fails).toEqual([{ url: 'flights/index.json', reason: '404', background: true }, { url: 'x/manifest.json', reason: '404' }]);
  });
});
