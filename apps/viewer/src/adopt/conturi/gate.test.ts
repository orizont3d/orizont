// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { accountButtonOn, accountsOn, conturiInLink } from './gate';

afterEach(() => { sessionStorage.clear(); localStorage.clear(); });

describe('the account button flag read from the link', () => {
  it('finds conturi alone, in a comma list and repeated', () => {
    expect(conturiInLink('?f=conturi')).toBe(true);
    expect(conturiInLink('?f=conturi,google')).toBe(true);
    expect(conturiInLink('?f=google&f=conturi')).toBe(true);
    expect(conturiInLink('?f=google')).toBe(false);
    expect(conturiInLink('')).toBe(false);
  });
  it('turns the button on with an empty flag list when the link had conturi, and remembers it for the tab', () => {
    expect(accountsOn([], true)).toBe(true);
    expect(sessionStorage.getItem('od-accounts-on')).toBe('1');
    expect(accountsOn([], false)).toBe(true);
  });
  it('stays off without the flag, the tab memory or the signed-in hint', () => {
    expect(accountsOn([], false)).toBe(false);
  });
});

describe('Sign in for everyone in the public build built with the accounts service', () => {
  const url = 'https://staging.example.invalid/';
  it('public build with VITE_ACCOUNTS_URL: on with no flag, no tab memory and no hint', () => {
    expect(accountButtonOn({ publicBuild: true, accountsUrl: url }, [], false)).toBe(true);
    expect(sessionStorage.getItem('od-accounts-on')).toBeNull();
  });
  it('public build without VITE_ACCOUNTS_URL: off, even with ?f=conturi or a signed-in hint (the default public build is unchanged)', () => {
    localStorage.setItem('od-account-hint', '1');
    expect(accountButtonOn({ publicBuild: true, accountsUrl: undefined }, ['conturi'], true)).toBe(false);
    expect(accountButtonOn({ publicBuild: true, accountsUrl: '' }, [], false)).toBe(false);
  });
  it('private and dev builds: as before, the flag, the tab memory or the hint', () => {
    expect(accountButtonOn({ publicBuild: false, accountsUrl: url }, [], false)).toBe(false);
    expect(accountButtonOn({ publicBuild: false, accountsUrl: url }, ['conturi'], false)).toBe(true);
    expect(accountButtonOn({ publicBuild: false, accountsUrl: undefined }, [], false)).toBe(true); // remembered for the tab
  });
});
