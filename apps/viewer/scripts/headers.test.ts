import { describe, expect, it } from 'vitest';
import { appCsp } from './headers.ts';

const sources = (csp: string, directive: string) => csp.split('; ').find((d) => d.startsWith(`${directive} `))!.split(' ').slice(1);

describe('the origins an app of your own adds to the CSP', () => {
  it('extra: read and shown; extraConnect: only called', () => {
    const csp = appCsp({ extra: 'https://tiles.example.org/a, https://more.example.org', extraConnect: 'https://calls.example.org/v1' }, "'none'");
    for (const o of ['https://tiles.example.org', 'https://more.example.org']) {
      expect(sources(csp, 'connect-src')).toContain(o);
      expect(sources(csp, 'img-src')).toContain(o);
    }
    expect(sources(csp, 'connect-src')).toContain('https://calls.example.org');
    expect(sources(csp, 'img-src')).not.toContain('https://calls.example.org');
  });
  it('nothing given, or a value that is not an http address: the CSP is the one of the table', () => {
    const plain = appCsp({}, "'none'");
    expect(appCsp({ extra: '', extraConnect: ' ,not an address,data:x' }, "'none'")).toBe(plain);
  });
});
