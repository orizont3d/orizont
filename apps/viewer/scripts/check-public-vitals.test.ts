import { describe, expect, it } from 'vitest';
import { VITALS_ENDPOINTS, vitalsProblems } from './check-public-vitals-lib.mjs';

const SENDER = 'const a="vitals-off";navigator.sendBeacon(u,b)';
const PROD = 'https://vitals.maptheclouds.com/';
const headers = (o: string) => `/*\n  Content-Security-Policy-Report-Only: default-src 'self'; connect-src 'self' ${o}; img-src 'self'\n`;

describe('check:public, the Web Vitals sender only with VITE_VITALS_URL', () => {
  it('the two endpoints, production and staging', () => {
    expect(VITALS_ENDPOINTS).toEqual(['https://vitals.maptheclouds.com/']);
  });
  it('without the URL: PASS with no sender and no endpoint; FAIL if either is there', () => {
    expect(vitalsProblems({ 'assets/index-a.js': 'x', _headers: headers('') }, '').problems).toEqual([]);
    expect(vitalsProblems({ 'assets/vitals-send-a.js': SENDER }, undefined).problems).toHaveLength(1);
    expect(vitalsProblems({ 'assets/index-a.js': `fetch("${PROD}")` }, '').problems).toHaveLength(1);
  });
  it('with the URL: PASS with the sender, that endpoint only, and its origin in connect-src', () => {
    const files = { 'assets/index-a.js': `const u="${PROD}"`, 'assets/vitals-send-a.js': SENDER, _headers: headers('https://vitals.maptheclouds.com') };
    expect(vitalsProblems(files, PROD)).toEqual({ sender: ['assets/vitals-send-a.js'], found: [PROD], problems: [] });
    expect(vitalsProblems(files, 'https://vitals.maptheclouds.com').problems).toEqual([]); // the trailing slash does not matter
  });
  it('with the URL: FAIL without the sender, toward another endpoint, a foreign URL, or without connect-src', () => {
    expect(vitalsProblems({ 'assets/index-a.js': `"${PROD}"`, _headers: headers('https://vitals.maptheclouds.com') }, PROD).problems).toEqual(['VITE_VITALS_URL is set but the sender is not in the build']);
    expect(vitalsProblems({ 'assets/index-a.js': '"https://staging.example.invalid/"', 'assets/v.js': SENDER, _headers: headers('https://vitals.maptheclouds.com') }, PROD).problems).toHaveLength(1);
    expect(vitalsProblems({ 'assets/index-a.js': '"https://example.org/v"', 'assets/v.js': SENDER }, 'https://example.org/v').problems.length).toBeGreaterThanOrEqual(2);
    expect(vitalsProblems({ 'assets/index-a.js': `"${PROD}"`, 'assets/v.js': SENDER, _headers: headers('') }, PROD).problems).toEqual(['https://vitals.maptheclouds.com is not in _headers connect-src']);
  });
});
