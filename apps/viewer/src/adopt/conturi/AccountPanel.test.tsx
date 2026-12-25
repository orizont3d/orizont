// @vitest-environment happy-dom
// The account panel as a person meets it: off when the service is not configured; the email step, the code step, the
// account menu; the projects (save the view, open, delete with a second click); sign out; delete the account with the
// typed email; the sign-in link; errors announced; axe on every step. The rules C-14..C-20: the age box, the resend
// cooldown, sharing and license, the trash, the published pages listed before an account deletion, a read-only paid
// account; the projects kept in this browser without an account, and moving them in on sign-in.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AccountPanel, { type AccountPanelProps } from './AccountPanel';
import { AccountsError, projectFromView, type Account, type AccountsClient, type ProjectMeta } from './core';
import { memoryStore, type LocalProject } from './local';
import { setSignInMode } from './mode';
// These tests cover the email-code sign-in (VITE_ACCOUNTS_SIGNIN=code); the default email + password sign-in is
// tested in PasswordDialog.test.tsx and SecurityPanel.test.tsx.


(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null; let el: HTMLElement | null = null;
beforeEach(() => setSignInMode('code'));
afterEach(() => { act(() => root?.unmount()); el?.remove(); root = null; el = null; setSignInMode('password'); });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 10)); });
const mount = async (props: Partial<AccountPanelProps>) => {
  el = document.createElement('main'); document.body.append(el); root = createRoot(el);
  const all: AccountPanelProps = { client: null, lang: 'en', currentProject: (t) => projectFromView({ title: t, place: 'cluj-napoca', view: null, theme: 'noapte', modules: [] }), onOpen: () => 'ok', linkToken: null, onLinkTokenUsed: () => {}, onClose: () => {}, local: memoryStore(), persist: async () => true, ...props };
  await act(async () => { root!.render(createElement(AccountPanel, all)); });
  await flush();
};
const $ = <T extends HTMLElement>(sel: string) => el!.querySelector<T>(sel)!;
const byText = (text: string) => [...el!.querySelectorAll<HTMLElement>('button, summary')].find((b) => b.textContent === text)!;
const type = (node: HTMLInputElement, v: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(node, v); node.dispatchEvent(new Event('input', { bubbles: true }));
});
const submit = async (form: HTMLFormElement) => { await act(async () => { form.requestSubmit(); }); await flush(); };
const click = async (n: HTMLElement) => { await act(async () => { n.click(); }); await flush(); };
const axeOk = async () => { const r = await axe.run(el!, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } }); return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 90)).join(' | ')}`); };

const ACCOUNT: Account = { id: 'u1', email: 'ana@example.org', role: 'free', createdAt: '2026-11-20T12:00:00Z', termsVersion: '2026-11-20', projects: 0, entitlements: { profile: 'public', projectsMax: 20, projectBytesMax: 5242880 } };
const META: ProjectMeta = { id: 'p1', title: 'Parks', place: 'cluj-napoca', version: 1, rev: 1, bytes: 100, createdAt: '2026-11-20T12:00:00Z', updatedAt: '2026-11-20T12:30:00Z', state: 'draft', license: null, blockedReason: null, deletedAt: null, purgeAt: null };

function fakeClient(over: Partial<AccountsClient> = {}): AccountsClient {
  let list: ProjectMeta[] = []; let trash: ProjectMeta[] = [];
  return {
    start: vi.fn(async () => ({ sent: true, expiresInMinutes: 15 })),
    verifyCode: vi.fn(async () => ({ account: ACCOUNT, created: true })),
    verifyToken: vi.fn(async () => ({ account: ACCOUNT, created: false })),
    me: vi.fn(async () => null),
    logout: vi.fn(async () => undefined), logoutAll: vi.fn(async () => undefined),
    exportAccount: vi.fn(async () => ({})), deleteAccount: vi.fn(async () => undefined),
    listProjects: vi.fn(async () => ({ projects: list, max: 20 })),
    openProject: vi.fn(async () => ({ project: projectFromView({ title: 'Parks', place: 'cluj-napoca', view: null, theme: null, modules: [] }), etag: '"1"' })),
    createProject: vi.fn(async (p) => { const m = { ...META, title: p.title }; list = [m]; return m; }),
    saveProject: vi.fn(async () => META),
    deleteProject: vi.fn(async (id: string) => {
      const p = list.find((x) => x.id === id);
      if (p && p.state !== 'blocked') trash = [{ ...p, state: 'deleted', deletedAt: '2026-11-20T13:00:00Z', purgeAt: '2026-12-20T13:00:00Z' }];
      else trash = trash.filter((x) => x.id !== id);
      list = list.filter((x) => x.id !== id);
    }),
    listTrash: vi.fn(async () => ({ projects: trash, days: 30 })),
    restoreProject: vi.fn(async (id: string) => { const p = trash.find((x) => x.id === id)!; trash = []; list = [{ ...p, state: 'draft', deletedAt: null }]; return list[0]; }),
    setState: vi.fn(async (id: string, state, license) => { list = list.map((x) => (x.id === id ? { ...x, state, license: license ?? x.license } : x)); return list.find((x) => x.id === id)!; }),
    deletionPreview: vi.fn(async () => ({ projects: list.length, published: list.filter((x) => x.state === 'link' || x.state === 'public').map((x) => ({ id: x.id, title: x.title, state: x.state as 'link' | 'public' })) })),
    ...over,
  } as AccountsClient;
}

describe('the account panel', () => {
  it('says accounts are off when the service is not configured, and the map works without', async () => {
    await mount({ client: null });
    expect(el!.textContent).toMatch(/not set up on this copy/); expect(el!.textContent).toMatch(/works without an account/);
    expect(await axeOk()).toEqual([]);
  });

  it('signed out, it only offers the sign-in dialog (no form of its own), with axe', async () => {
    const client = fakeClient();
    await mount({ client });
    expect($('h2').textContent).toBe('Sign in or create an account');
    expect(el!.querySelector('input[type=email]')).toBeNull();
    const open = byText('Sign in or create an account');
    expect(open.getAttribute('aria-haspopup')).toBe('dialog');
    expect(document.activeElement).toBe(open);
    expect(await axeOk()).toEqual([]);
    await click(open);
    const dialog = document.querySelector('dialog')!;
    expect(dialog.hasAttribute('open')).toBe(true);
    await type(dialog.querySelector<HTMLInputElement>('input[type=email]')!, 'ana@example.org');
    await submit(dialog.querySelector('form')!);
    await type(dialog.querySelector<HTMLInputElement>('input[autocomplete=one-time-code]')!, '123 456');
    await submit(dialog.querySelector('form')!);
    expect(client.verifyCode).toHaveBeenCalledWith('ana@example.org', '123456');
    expect(document.querySelector('dialog')).toBeNull();
    expect($('h2').textContent).toBe('My projects');
    expect(el!.textContent).toMatch(/Signed in as ana@example.org/);
    expect(document.activeElement).toBe($('h2'));
    expect(el!.textContent).toMatch(/Free account/);
  });

  it('a sign-in link opens the dialog, which uses the token once', async () => {
    const client = fakeClient(); const used = vi.fn();
    await mount({ client, linkToken: 't'.repeat(43), onLinkTokenUsed: used });
    expect(used).toHaveBeenCalledTimes(1);
    expect(client.verifyToken).toHaveBeenCalledWith('t'.repeat(43));
    expect(client.me).not.toHaveBeenCalled();
    expect($('h2').textContent).toBe('My projects');
  });

  it('saves the current view, opens it, and moves it to the trash', async () => {
    const client = fakeClient({ me: vi.fn(async () => ACCOUNT) }); const onOpen = vi.fn(() => 'ok' as const);
    await mount({ client, onOpen });
    expect(el!.textContent).toMatch(/No projects yet/);
    await type($<HTMLInputElement>('input[type=text]'), 'Parks');
    await submit(el!.querySelectorAll<HTMLFormElement>('form')[0]);
    expect(client.createProject).toHaveBeenCalledWith(expect.objectContaining({ format: 'od-project', title: 'Parks', place: 'cluj-napoca' }));
    expect($('[role=status]').textContent).toBe('Saved "Parks" in your account.');
    expect(el!.querySelectorAll('ul li')).toHaveLength(1);
    expect(await axeOk()).toEqual([]);
    await click($('button[aria-label="Open Parks"]'));
    expect(onOpen).toHaveBeenCalled();
    await click($('button[aria-label="Move to trash: Parks"]'));
    expect(client.deleteProject).toHaveBeenCalledWith('p1');
    expect($('[role=status]').textContent).toBe('Moved "Parks" to the trash. You can restore it for 30 days.');
    expect(byText('Trash (1)')).toBeTruthy();
  });

  it('an account not confirmed yet is told why nothing was saved', async () => {
    const client = fakeClient({ me: vi.fn(async () => ACCOUNT), createProject: vi.fn(async () => { throw new AccountsError(403, 'unconfirmed', 'x'); }) });
    await mount({ client });
    await type($<HTMLInputElement>('input[type=text]'), 'Parks');
    await submit(el!.querySelectorAll<HTMLFormElement>('form')[0]);
    expect(el!.textContent).toContain('Confirm your email address first: open the link we emailed you. Nothing was saved.');
  });

  it('says when a project is for another place', async () => {
    const client = fakeClient({ me: vi.fn(async () => ACCOUNT), listProjects: vi.fn(async () => ({ projects: [META], max: 20 })) });
    await mount({ client, onOpen: () => 'other-place' });
    await click($('button[aria-label="Open Parks"]'));
    expect($('[role=status]').textContent).toMatch(/for "cluj-napoca"/);
  });

  it('signs out and deletes the account only with the typed email, never prefilled', async () => {
    const client = fakeClient({ me: vi.fn(async () => ACCOUNT) });
    await mount({ client });
    await click(byText('Delete my account'));
    const btn = byText('Delete the account now') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    // "Sign-in and security" now has its own <details> with an email field (change email) before this one
    const confirm = [...el!.querySelectorAll('details')].find((d) => d.textContent?.includes('Delete the account now'))!.querySelector<HTMLInputElement>('input[type=email]')!;
    expect(confirm.value).toBe(''); expect(confirm.getAttribute('autocomplete')).toBe('off');
    await type(confirm, 'ana@example.org');
    expect(await axeOk()).toEqual([]);
    await submit(confirm.form!);   // its own form (the first details form is now the password change)
    expect(client.deleteAccount).toHaveBeenCalledWith('ana@example.org', 'en');   // The language of the "deleted" mail
    expect($('[role=status]').textContent).toMatch(/were deleted/);
    expect(byText('Sign in or create an account')).toBeTruthy(); // back to the offer to sign in
  });

  it('a session that ended sends the person back to the offer to sign in', async () => {
    const client = fakeClient({ me: vi.fn(async () => ACCOUNT), exportAccount: vi.fn(async () => { throw new AccountsError(401, 'not-signed-in', 'x'); }) });
    await mount({ client });
    await click(byText('Download all my data (JSON)'));
    expect($('[role=alert]').textContent).toMatch(/session has ended/);
    expect(byText('Sign in or create an account')).toBeTruthy();
  });

  it('speaks Romanian, with diacritics', async () => {
    await mount({ client: fakeClient(), lang: 'ro' });
    expect($('h2').textContent).toBe('Conectează-te sau creează un cont');
    expect(el!.textContent).toMatch(/Îți trimitem un cod de 6 cifre pe email\./);
  });

  it('closes on Escape', async () => {
    const onClose = vi.fn();
    await mount({ client: fakeClient(), onClose });
    await act(async () => { $('section').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(onClose).toHaveBeenCalled();
  });

  it('is a side panel that does not block the map (aria-modal false), themed by the app\'s tokens', async () => {
    await mount({ client: fakeClient({ me: vi.fn(async () => ACCOUNT) }) });
    const s = $('section');
    expect(s.getAttribute('aria-modal')).toBe('false'); expect(s.className).toContain('od-acc-panel');
    expect(el!.innerHTML).not.toMatch(/#0b5cad|#14171a|#ffffff/i); // no hard-coded light colors left
  });
});


describe('the account rules in the panel (C-14..C-20)', () => {
  it('shares a project by link with CC BY 4.0 suggested, and the author can change the license', async () => {
    const client = fakeClient({ me: vi.fn(async () => ACCOUNT) });
    (client.createProject as ReturnType<typeof vi.fn>).mockClear();
    await mount({ client });
    await type($<HTMLInputElement>('input[type=text]'), 'Parks');
    await submit(el!.querySelectorAll<HTMLFormElement>('form')[0]);
    expect(el!.textContent).toMatch(/Draft/);
    const state = $<HTMLSelectElement>('select[id$="-st-p1"]'), lic = () => $<HTMLSelectElement>('select[id$="-li-p1"]');
    expect(el!.querySelector(`label[for="${state.id}"]`)!.textContent).toBe('Who can see it');
    expect(lic().value).toBe('');
    await act(async () => { state.value = 'link'; state.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(lic().value).toBe('CC-BY-4.0'); // the suggestion
    await act(async () => { lic().value = 'CC-BY-SA-4.0'; lic().dispatchEvent(new Event('change', { bubbles: true })); });
    expect(await axeOk()).toEqual([]);
    await submit(state.form!);
    expect(client.setState).toHaveBeenCalledWith('p1', 'link', 'CC-BY-SA-4.0');
    expect($('[role=status]').textContent).toBe('"Parks" is now: Shared by link.');
    expect(el!.textContent).toMatch(/Shared by link · CC BY-SA 4.0/);
  });

  it('hides the Public option with a short reason while the service has not switched public on', async () => {
    const off: Account = { ...ACCOUNT, entitlements: { ...ACCOUNT.entitlements, publicEnabled: false } };
    for (const lang of ['en', 'ro'] as const) {
      const client = fakeClient({ me: vi.fn(async () => off) });
      await mount({ client, lang });
      await type($<HTMLInputElement>('input[type=text]'), 'Parks');
      await submit(el!.querySelectorAll<HTMLFormElement>('form')[0]);
      const state = $<HTMLSelectElement>('select[id$="-st-p1"]');
      const pub = [...state.options].find((o) => o.value === 'public')!;
      expect(pub.disabled).toBe(true);
      expect(pub.textContent).toBe(lang === 'en' ? 'Public (not open yet)' : 'Public (încă nu e deschis)');
      expect([...state.options].filter((o) => !o.disabled).map((o) => o.value)).toEqual(['draft', 'link']);
      const why = document.getElementById(state.getAttribute('aria-describedby')!)!;
      expect(why.textContent).toBe(lang === 'en' ? 'Public is not open yet: it opens when the reporting channel is live. Draft and link work now.' : 'Public nu e deschis încă: se deschide când canalul de raportare e activ. Ciorna și linkul merg acum.');
      expect(await axeOk()).toEqual([]);
      act(() => root?.unmount()); el?.remove(); root = null; el = null;
    }
  });

  it('keeps the Public option when the service says it is on, and for an older service without the field', async () => {
    for (const ent of [{ ...ACCOUNT.entitlements, publicEnabled: true }, ACCOUNT.entitlements]) {
      const client = fakeClient({ me: vi.fn(async () => ({ ...ACCOUNT, entitlements: ent })) });
      await mount({ client });
      await type($<HTMLInputElement>('input[type=text]'), 'Parks');
      await submit(el!.querySelectorAll<HTMLFormElement>('form')[0]);
      const state = $<HTMLSelectElement>('select[id$="-st-p1"]');
      expect([...state.options].every((o) => !o.disabled)).toBe(true);
      expect(state.getAttribute('aria-describedby')).toBeNull();
      act(() => root?.unmount()); el?.remove(); root = null; el = null;
    }
  });

  it('shows a blocked project with the moderators\' reason, no sharing, and deletes it for good on the second click', async () => {
    const client = fakeClient({ me: vi.fn(async () => ACCOUNT), listProjects: vi.fn(async () => ({ projects: [{ ...META, state: 'blocked' as const, blockedReason: 'personal data' }], max: 20 })) });
    await mount({ client });
    expect(el!.textContent).toMatch(/Blocked by the moderators: personal data\. You can still download it or delete it\./);
    expect(el!.querySelector('select[id$="-st-p1"]')).toBeNull();
    await click($('button[aria-label="Delete Parks forever"]'));
    expect(client.deleteProject).not.toHaveBeenCalled();
    await click($('button[aria-label="Confirm: delete Parks forever"]'));
    expect(client.deleteProject).toHaveBeenCalledWith('p1');
    expect(await axeOk()).toEqual([]);
  });

  it('restores from the trash and deletes forever only on the second click', async () => {
    const client = fakeClient({ me: vi.fn(async () => ACCOUNT) });
    await mount({ client });
    await type($<HTMLInputElement>('input[type=text]'), 'Parks');
    await submit(el!.querySelectorAll<HTMLFormElement>('form')[0]);
    await click($('button[aria-label="Move to trash: Parks"]'));
    await click(byText('Trash (1)'));
    expect(el!.textContent).toMatch(/deleted for good on 2026-12-20 13:00/);
    expect(el!.textContent).toMatch(/deleted for good after 30 days/);
    expect(await axeOk()).toEqual([]);
    await click($('button[aria-label="Restore Parks"]'));
    expect(client.restoreProject).toHaveBeenCalledWith('p1');
    expect($('[role=status]').textContent).toBe('Restored "Parks" as a draft.');
    await click($('button[aria-label="Move to trash: Parks"]'));
    await click($('button[aria-label="Delete Parks forever"]'));
    expect(client.deleteProject).toHaveBeenCalledTimes(2);
    await click($('button[aria-label="Confirm: delete Parks forever"]'));
    expect(client.deleteProject).toHaveBeenCalledTimes(3);
    expect($('[role=status]').textContent).toBe('Deleted "Parks" for good.');
  });

  it('lists the published pages that disappear before the account is deleted', async () => {
    const pub = [{ ...META, id: 'a', title: 'Shared', state: 'link' as const }, { ...META, id: 'b', title: 'On the web', state: 'public' as const }];
    const client = fakeClient({ me: vi.fn(async () => ACCOUNT), listProjects: vi.fn(async () => ({ projects: pub, max: 20 })),
      deletionPreview: vi.fn(async () => ({ projects: 2, published: [{ id: 'b', title: 'On the web', state: 'public' as const }, { id: 'a', title: 'Shared', state: 'link' as const }] })) });
    await mount({ client });
    await click(byText('Delete my account'));
    expect(client.deletionPreview).toHaveBeenCalled();
    const items = [...el!.querySelectorAll('ul[aria-label="These published pages will disappear:"] li')].map((li) => li.textContent);
    expect(items).toEqual(['On the web (Public)', 'Shared (Shared by link)']);
    expect(el!.textContent).toMatch(/every page you published disappears/);
    expect(await axeOk()).toEqual([]);
  });

  it('a paid account past its grace reads only: says so and pauses saving', async () => {
    const client = fakeClient({ me: vi.fn(async () => ({ ...ACCOUNT, role: 'paid' as const, paidUntil: '2026-09-30T23:59:59Z', readOnly: true, readOnlyFrom: '2026-11-29T23:59:59Z' })) });
    await mount({ client });
    expect(el!.textContent).toMatch(/Since 2026-11-29 23:59 this account is read-only: your projects stay readable and you can download them\. Nothing is deleted\./);
    expect(byText('Save this view as a project').hasAttribute('disabled')).toBe(true);
    expect(await axeOk()).toEqual([]);
  });

  it('moves the focus to the part the topbar menu asked for and tells the host the account', async () => {
    const seen = vi.fn();
    await mount({ client: fakeClient({ me: vi.fn(async () => ACCOUNT) }), section: 'data', onAccountChange: seen });
    expect(document.activeElement!.textContent).toBe('Your data');
    expect(seen).toHaveBeenLastCalledWith(ACCOUNT);
  });
});

describe('the projects in this browser and the account', () => {
  const lp = (id: string, title: string): LocalProject => ({ id, title, place: 'cluj-napoca', savedAt: `2026-11-20T1${id.length}:00:00Z`, project: projectFromView({ title, place: 'cluj-napoca', view: null, theme: null, modules: [] }) });

  it('with accounts off, the panel keeps the projects in this browser, in Romanian', async () => {
    await mount({ client: null, lang: 'ro', local: memoryStore([lp('a', 'Plimbare')]) });
    expect(el!.textContent).toMatch(/Sunt salvate doar pe acest dispozitiv\./);
    expect($('button[aria-label="Descarcă Plimbare (.od.json)"]').textContent).toBe('Descarcă');
    expect(await axeOk()).toEqual([]);
  });

  it('signed in, a banner offers to move them and blocks nothing; "Not now" hides it', async () => {
    const client = fakeClient({ me: vi.fn(async () => ACCOUNT) });
    await mount({ client, local: memoryStore([lp('a', 'Walk'), lp('bb', 'Trees')]) });
    const banner = $('section[aria-label="Projects in this browser"]');
    expect(banner.textContent).toMatch(/You have 2 projects in this browser\. Move them to your account\?/);
    expect(el!.querySelector('fieldset')).toBeNull(); // nothing to tick until the person chooses
    expect(byText('Save this view as a project')).toBeTruthy(); // the rest of the panel works around it
    expect(await axeOk()).toEqual([]);
    await click(byText('Not now'));
    expect(el!.querySelector('section[aria-label="Projects in this browser"]')).toBeNull();
    expect(document.activeElement).toBe($('h2'));
  });

  it('"Choose" lists them ticked, and a local copy stays until the server has saved it', async () => {
    const local = memoryStore([lp('a', 'Walk'), lp('bb', 'Trees'), lp('ccc', 'Fails')]);
    const created: string[] = [];
    const client = fakeClient({ me: vi.fn(async () => ACCOUNT), createProject: vi.fn(async (p) => { if (p.title === 'Fails') throw new AccountsError(409, 'quota-projects', 'x'); created.push(p.title); return { ...META, title: p.title }; }) });
    await mount({ client, local });
    await click(byText('Choose'));
    const boxes = [...el!.querySelectorAll<HTMLInputElement>('fieldset input[type=checkbox]')];
    expect(boxes.map((b) => b.checked)).toEqual([true, true, true]);
    expect(el!.querySelector('legend')!.textContent).toBe('Move projects from this browser to your account');
    expect(document.activeElement).toBe(el!.querySelector('legend'));
    expect(await axeOk()).toEqual([]);
    const trees = boxes.find((b) => el!.querySelector(`label[for="${b.id}"]`)!.textContent!.startsWith('Trees'))!;
    await click(trees);
    await submit(trees.form!);
    expect(created).toEqual(['Walk']);
    expect((await local.list()).map((x) => x.title).sort()).toEqual(['Fails', 'Trees']);
    expect($('[role=status]').textContent).toBe('Moved 1 project to your account. 1 project could not be moved; it stays in this browser.');
  });

  it('opened from the banner after sign-in (section "move"), the list is open and focused', async () => {
    const client = fakeClient({ me: vi.fn(async () => ACCOUNT) });
    await mount({ client, local: memoryStore([lp('a', 'Walk')]), section: 'move' });
    expect(document.activeElement).toBe(el!.querySelector('legend'));
  });

  it('a read-only account says why "Move" does not work, not only by graying it', async () => {
    const client = fakeClient({ me: vi.fn(async () => ({ ...ACCOUNT, readOnly: true, readOnlyFrom: '2026-11-29T23:59:59Z' })) });
    await mount({ client, local: memoryStore([lp('a', 'Walk')]), section: 'move' });
    const move = byText('Move') as HTMLButtonElement;
    expect(move.disabled).toBe(true);
    expect(el!.querySelector(`#${CSS.escape(move.getAttribute('aria-describedby')!)}`)!.textContent).toMatch(/read-only/);
  });
});


describe('the shared link in the account panel (link / public)', () => {
  const shared = (state: 'draft' | 'link' | 'public') => fakeClient({ me: vi.fn(async () => ACCOUNT), listProjects: vi.fn(async () => ({ projects: [{ ...META, state, license: 'CC-BY-4.0' as const }], max: 20 })) });
  const want = 'https://app.example.org/?shared=p1';
  afterEach(() => { Reflect.deleteProperty(navigator, 'clipboard'); Reflect.deleteProperty(document, 'execCommand'); });

  it('shows no link on a draft', async () => {
    await mount({ client: shared('draft'), shareBase: 'https://app.example.org/' });
    expect(el!.querySelector('input[id$="-url-p1"]')).toBeNull();
    expect(el!.querySelector('button[aria-label="Copy the link to Parks"]')).toBeNull();
  });

  it('shows the address and copies it with the clipboard API, confirmed in the live region', async () => {
    const writes: string[] = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (x: string) => { writes.push(x); } } });
    await mount({ client: shared('link'), shareBase: 'https://app.example.org/' });
    const url = $<HTMLInputElement>('input[id$="-url-p1"]');
    expect(url.value).toBe(want); expect(url.readOnly).toBe(true); expect(url.getAttribute('aria-label')).toBe('Link to Parks');
    const b = $<HTMLButtonElement>('button[aria-label="Copy the link to Parks"]');
    expect(b.textContent).toBe('Copy link');
    expect(await axeOk()).toEqual([]);
    await click(b);
    expect(writes).toEqual([want]);
    const st = $('[role=status]');
    expect(st.getAttribute('aria-live')).toBe('polite'); expect(st.textContent).toBe('Link to "Parks" copied.');
  });

  it('falls back to selecting the address and execCommand("copy") on a public page', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('denied'); } } });
    const exec = vi.fn(() => true);
    (document as unknown as { execCommand: unknown }).execCommand = exec;
    await mount({ client: shared('public'), shareBase: 'https://app.example.org/' });
    await click($<HTMLButtonElement>('button[aria-label="Copy the link to Parks"]'));
    expect(exec).toHaveBeenCalledWith('copy');
    expect($('[role=status]').textContent).toBe('Link to "Parks" copied.');
    expect(document.activeElement).toBe($('input[id$="-url-p1"]'));
  });

  it('when nothing can copy, says so as an alert and leaves the address selected', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    (document as unknown as { execCommand: unknown }).execCommand = () => false;
    await mount({ client: shared('link'), shareBase: 'https://app.example.org/', lang: 'ro' });
    await click($<HTMLButtonElement>('button[aria-label="Copiază linkul către Parks"]'));
    expect($('[role=alert]').textContent).toBe('Linkul nu a putut fi copiat. Selectează adresa și copiază-o.');
    expect(document.activeElement).toBe($('input[id$="-url-p1"]'));
  });
});
