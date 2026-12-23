// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { LOCALE_ENDONYMS, getLocale, t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { AccountScreen } from './screens/AccountScreen';

/*
 * 2026-12-23 — THE ACCOUNT TAB IN GROUPS (the owner: "The send app settings tab became a bit messy, it needs rearranging, better distinctions
 * and some horizontal separation lines"): who is signed in, then groups of rows under a heading each, a line between every two, and each
 * row one thing that opens.
 */
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const stand = (over: Record<string, unknown> = {}) => new Proxy({ ...over } as Record<string, unknown>, { get: (o, k: string) => (k === 'then' ? undefined : (o[k] ??= vi.fn(async () => ({ data: null, error: null })))) });
const person = { personId: 'did:p', displayName: 'Achieng O.', hasPin: true, createdAt: '2026-12-01T08:00:00.000Z', roles: [{ role: 'consumer', status: 'active', entityDid: 'did:p' }] };
const stateOf = (over: Record<string, unknown> = {}) => ({ identity: person, authPhone: '+256700123456', invites: { invites: [], joined: 2 }, invitesState: 'ready', inviteMap: [], media: [], mediaState: 'ready', accountError: null, accountNote: null, switchBusy: null, ...over });

describe('the Send app’s account tab', () => {
  let host: HTMLElement;
  const show = async (state = stateOf(), actions = stand()) => {
    await act(async () => render(<AccountScreen state={state as never} actions={actions as never} account={stand({ account: null, passkey: null }) as never} />, host));
    await settle();
    return actions as Record<string, ReturnType<typeof vi.fn>>;
  };
  const groups = () => [...host.querySelectorAll('.scr > .sect')];
  const headings = () => [...host.querySelectorAll('.scr > .sect > h2')].map((h) => h.textContent);
  const rowsOf = (g: Element) => [...g.querySelectorAll('.row__t')].map((r) => r.textContent);
  const dialog = () => document.querySelector('[role="dialog"]')?.textContent ?? '';

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
  });

  it('is groups one after another, with nothing between two of them: so the line stands between every two', async () => {
    await show();
    const all = groups();
    expect(all.length).toBeGreaterThanOrEqual(5);
    for (const g of all.slice(1)) expect(g.previousElementSibling?.classList.contains('sect')).toBe(true);
    expect(headings()).toEqual([t('send.account.moneyAndPhotos'), t('send.account.thisApp'), t('send.account.more')]);
    // Nothing on the screen stands outside a group but its title: no loose link, no library, no language picker.
    expect([...host.querySelector('.scr')!.children].slice(0, all.length + 1).map((c) => c.tagName)).toEqual(['H1', ...all.map(() => 'SECTION')]);
    expect(host.querySelector('.medlib, .choice__chips, .linkbtn')).toBeNull();
  });

  it('each thing once, in its own group', async () => {
    await show();
    const [, money, app, more] = groups();
    expect(rowsOf(money)).toEqual([t('send.payments.title'), t('send.account.yourPhotos')]);
    expect(rowsOf(app)).toEqual([t('account.settings.title'), t('common.language'), t('install.menu')]);
    expect(rowsOf(more)).toEqual([t('send.account.inviteAFriend'), t('guide.link'), t('common.allApps')]);
    // The language is named in itself; the friends who joined are said on the row.
    expect(app.textContent).toContain(LOCALE_ENDONYMS[getLocale()]);
    expect(more.textContent).toContain(t('send.account.joinedMany', { count: 2 }));
    // Who is signed in stands at the top, once.
    expect(host.textContent!.split('Achieng O.')).toHaveLength(2);
  });

  it('the roles are there only for somebody who holds more than the sender’s', async () => {
    await show();
    expect(host.textContent).not.toContain(t('send.account.actAs'));
    const actions = await show(stateOf({ identity: { ...person, roles: [...person.roles, { role: 'driver', status: 'active', entityDid: 'did:d' }] } }));
    expect(headings()[0]).toBe(t('send.account.actAs'));
    await tap(groups()[1].querySelectorAll('button.row')[0]);
    expect(actions.switchRole).toHaveBeenCalledWith('driver');
  });

  it('the photos, the language, the help and the other apps each open from their row', async () => {
    const row = (word: string) => withText(host, '.row__t', word)?.closest('button');
    await show();
    await tap(row(t('send.account.yourPhotos')));
    expect(dialog()).toContain(t('send.account.photosEmpty'));
    await act(async () => render(null, host));
    await show();
    await tap(row(t('common.language')));
    // The sheet is named "Language"; the question is not printed a second time under it.
    expect(document.querySelectorAll('[role="dialog"] .field__label')).toHaveLength(0);
    expect(document.querySelector('[role="dialog"] [role="radiogroup"], [role="dialog"] .linkbtn')).not.toBeNull();
    await act(async () => render(null, host));
    await show();
    await tap(row(t('guide.link')));
    expect(dialog()).toContain(t('guide.title'));
    await act(async () => render(null, host));
    await show();
    await tap(row(t('common.allApps')));
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
  });

  it('sign out is there once, and does it', async () => {
    const actions = await show();
    await tap(withText(host, 'button', t('send.account.signOut')));
    expect(actions.signOut).toHaveBeenCalledTimes(1);
  });
});
