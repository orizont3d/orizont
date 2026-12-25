// "Sign in with Google" (core/google-signin-flag.ts) is off unless the link asks for it with ?f=google.
import { describe, expect, it } from 'vitest';
import { GOOGLE_SIGNIN_FLAG, googleButtonOn, googleSignInOn } from './google-signin-flag';

describe('google sign-in flag', () => {
  it('is off by default', () => { expect(GOOGLE_SIGNIN_FLAG.enabled).toBe(false); });
  it('is on only with ?f=google', () => {
    expect(googleSignInOn('')).toBe(false);
    expect(googleSignInOn('?f=conturi')).toBe(false);
    expect(googleSignInOn('?f=googl')).toBe(false);
    expect(googleSignInOn('?f=google-x')).toBe(false);
    expect(googleSignInOn('?google=1')).toBe(false);
    expect(googleSignInOn('?f=google')).toBe(true);
    expect(googleSignInOn('?f=conturi,google')).toBe(true);
    expect(googleSignInOn('?f=conturi&f=Google')).toBe(true);
  });
});

describe('the Google button in the public build with the accounts service, no flag', () => {
  const url = 'https://staging.example.invalid/';
  it('public build with VITE_ACCOUNTS_URL: offered without ?f=google', () => {
    expect(googleButtonOn({ publicBuild: true, accountsUrl: url }, false)).toBe(true);
  });
  it('public build without the service: not offered', () => {
    expect(googleButtonOn({ publicBuild: true, accountsUrl: undefined }, false)).toBe(false);
  });
  it('private and dev builds: only with ?f=google, as before', () => {
    expect(googleButtonOn({ publicBuild: false, accountsUrl: url }, false)).toBe(false);
    expect(googleButtonOn({ publicBuild: false, accountsUrl: url }, true)).toBe(true);
  });
});
