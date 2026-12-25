// The organizations client and the organization sign-in helpers: the calls (method, path, body, credentials), errors
// as AccountsError, the start address with a login hint, and the #od-sso=... return read and removed.
import { describe, expect, it, vi } from 'vitest';
import { AccountsError } from './core';
import { can, createOrgsClient, ssoResult, ssoStartUrl, withoutSso } from './orgs';

const ok = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('createOrgsClient', () => {
  it('sends credentials, JSON bodies and the right paths', async () => {
    const f = vi.fn(async () => ok({ id: 'o1', name: 'A' }));
    const c = createOrgsClient('https://acc.example.org/', f);
    await c.create('A');
    await c.invite('o 1', 'b@example.org', 'editor', 'ro');
    await c.setRole('o1', 'u/2', 'viewer');
    const calls = f.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0][0]).toBe('https://acc.example.org/orgs');
    expect(calls[0][1]).toMatchObject({ method: 'POST', credentials: 'include', body: '{"name":"A"}' });
    expect(calls[1][0]).toBe('https://acc.example.org/orgs/o%201/invites');
    expect(JSON.parse(calls[1][1].body as string)).toEqual({ email: 'b@example.org', role: 'editor', lang: 'ro' });
    expect(calls[2]).toEqual(['https://acc.example.org/orgs/o1/members/u%2F2', expect.objectContaining({ method: 'PUT' })]);
  });
  it('turns problem+json into AccountsError and 204 into undefined', async () => {
    const c = createOrgsClient('https://acc.example.org/', async () => ok({ code: 'org-last-owner', detail: 'x' }, 409));
    await expect(c.removeMember('o1', 'u1')).rejects.toMatchObject({ status: 409, code: 'org-last-owner' });
    const d = createOrgsClient('https://acc.example.org/', async () => ok(null, 204));
    await expect(d.decline('i1')).resolves.toBeUndefined();
    const n = createOrgsClient('https://acc.example.org/', async () => { throw new TypeError('offline'); });
    await expect(n.list()).rejects.toBeInstanceOf(AccountsError);
  });
});

describe('organization sign-in helpers', () => {
  it('builds the start address with a valid hint only', () => {
    expect(ssoStartUrl('https://acc.example.org/', ' ana@primaria.ro ')).toBe('https://acc.example.org/auth/oidc/start?hint=ana%40primaria.ro');
    expect(ssoStartUrl('https://acc.example.org/', 'nope')).toBe('https://acc.example.org/auth/oidc/start');
  });
  it('reads and removes the return', () => {
    expect(ssoResult('#od-sso=ok')).toEqual({ ok: true });
    expect(ssoResult('#cam=1&od-sso=error:not-invited')).toEqual({ ok: false, reason: 'not-invited' });
    expect(ssoResult('#od-sso=error:weird')).toEqual({ ok: false, reason: 'other' });
    expect(ssoResult('#cam=1')).toBeNull();
    expect(withoutSso('#cam=1&od-sso=ok')).toBe('#cam=1');
    expect(withoutSso('#od-sso=ok')).toBe('');
  });
  it('maps roles to what they may do', () => {
    expect([can.write('viewer'), can.write('editor'), can.manage('editor'), can.manage('owner')]).toEqual([false, true, false, true]);
  });
});
