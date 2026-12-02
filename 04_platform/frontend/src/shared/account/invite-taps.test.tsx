// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t, type MessageKey } from '../i18n';
import { tap, withText } from '../taps';
import { AccountMenu } from './AccountMenu';
import { InviteRow } from './InviteRow';
import { ShareSheet } from './ShareSheet';
import { INVITES_BY_APP, askInvite, inviteUrlFor, type InviteWho, type InvitingApp } from './invites';

/*
 * 2026-12-01 — THE INVITATION, TAPPED THROUGH (the owner: "not only the Send app will have the 'invite a friend'
 * functionality"; then "1 2 and 5"). A row on the home screen opens the sheet with its person chosen; choosing another
 * changes the link to that person's own sign-up; and the row is not drawn where nothing could open the sheet.
 */
const api = {
  account: { personId: 'p1', displayName: 'Amina' },
  error: null,
  busy: null,
  myInvites: async () => ({ data: { invites: [{ token: 'TOK1', channels: ['share'] }], joined: 0 } }),
  createInvite: async () => ({ data: { token: 'TOK2' } }),
} as never;

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

describe('where an invitation lands', () => {
  it('each person invited opens their own app or sign-up, with the inviter’s token on it', () => {
    const at = (who: InviteWho) => inviteUrlFor('https://x.test', 'T K', who);
    expect(at('customer')).toBe('https://x.test/send/?invite=T%20K');
    expect(at('business')).toBe('https://x.test/business/?invite=T%20K');
    expect(at('shop')).toBe('https://x.test/?join=pudo&invite=T%20K');
    expect(at('driver')).toBe('https://x.test/?join=driver&invite=T%20K');
    expect(at('fleet')).toBe('https://x.test/?join=fleet&invite=T%20K');
    expect(at('hub')).toBe('https://x.test/?join=mdp&invite=T%20K');
    expect(at('store')).toBe('https://x.test/?join=vendor&invite=T%20K');
    // No token (a sign-in with no person behind it): the plain link still goes to the right place.
    expect(inviteUrlFor('https://x.test', null, 'shop')).toBe('https://x.test/?join=pudo');
  });

  it('every app names somebody, the likeliest first, and nobody twice', () => {
    for (const whos of Object.values(INVITES_BY_APP)) {
      expect(whos.length).toBeGreaterThanOrEqual(2);
      expect(new Set(whos).size).toBe(whos.length);
    }
  });
});

describe('the Business app’s invitation (its own menu opens the sheet)', () => {
  it('asks who — a carrier first — and the link is theirs', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<ShareSheet open onClose={() => undefined} api={api} app="business" />, host);
    });
    await settle();
    const link = () => document.querySelector('.sheet .share__link')?.textContent ?? '';
    expect([...document.querySelectorAll('.sheet .share__whos [data-who]')].map((b) => b.getAttribute('data-who'))).toEqual(['fleet', 'driver', 'business']);
    expect(link()).toContain('/?join=fleet&invite=TOK1');
    await tap(document.querySelector('.sheet .share__whos [data-who="business"]'));
    expect(link()).toContain('/business/?invite=TOK1');
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });

  it('and the Business app’s own screen opens it as the Business app', () => {
    expect(readFileSync(join('src', 'apps', 'business', 'app.tsx'), 'utf8')).toMatch(/<ShareSheet .*app="business"/);
  });

  it('an app that names nobody (Partner) keeps the one general link and asks nothing', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<ShareSheet open onClose={() => undefined} api={api} />, host);
    });
    await settle();
    expect(document.querySelector('.sheet .share__whos')).toBeNull();
    expect(document.querySelector('.sheet .share__link')?.textContent).toContain('/?invite=TOK1');
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
});

describe('the invitation, from a home screen', () => {
  let host: HTMLElement;
  const mount = async (app: InvitingApp, withMenu = true) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(
        <>
          {withMenu ? <AccountMenu api={api} app={app} onSignOut={() => undefined} /> : null}
          <InviteRow app={app} />
        </>,
        host,
      );
    });
    await settle();
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
  const link = () => document.querySelector('.sheet .share__link')?.textContent ?? '';
  const chosen = () => document.querySelector('.sheet .share__whos [aria-pressed="true"]')?.getAttribute('data-who');

  for (const app of ['agent', 'mdp', 'driver', 'fleet', 'vendor'] as const) {
    it(`${app}: the row opens the sheet with its person chosen, and the link is theirs`, async () => {
      await mount(app);
      const first = INVITES_BY_APP[app][0];
      const row = document.querySelector('.inviterow');
      expect(row?.textContent).toContain(t(`account.invite.row.${first}` as MessageKey));
      expect(document.querySelector('.sheet')).toBeNull();

      await tap(row);
      await settle();
      expect(document.querySelector('.sheet')?.textContent).toContain(t('account.share.title'));
      expect(chosen()).toBe(first);
      expect(link()).toContain(inviteUrlFor(location.origin, 'TOK1', first));
      // Everybody this app's person meets is offered, and nobody else.
      expect([...document.querySelectorAll('.sheet .share__whos [data-who]')].map((b) => b.getAttribute('data-who'))).toEqual(INVITES_BY_APP[app]);

      // Another person chosen: the link is that person's.
      const other = INVITES_BY_APP[app][1];
      await tap(document.querySelector(`.sheet .share__whos [data-who="${other}"]`));
      expect(chosen()).toBe(other);
      expect(link()).toContain(inviteUrlFor(location.origin, 'TOK1', other));
      expect(link()).not.toContain(inviteUrlFor(location.origin, 'TOK1', first) + ' ');
    });
  }

  it('from the menu’s own row the sheet opens on the app’s likeliest person — not the last one asked for', async () => {
    await mount('agent');
    await act(async () => void askInvite('driver'));
    await settle();
    expect(chosen()).toBe('driver');
    await tap(document.querySelector('.sheet__backdrop'));
    expect(document.querySelector('.sheet')).toBeNull();

    await tap(document.querySelector('.acct__btn'));
    await tap(withText(document, '.acct__menu .row__t', t('account.share.title')));
    await settle();
    expect(chosen()).toBe('customer');
  });

  it('a person the app does not name is not chosen: the likeliest stands', async () => {
    await mount('agent');
    await act(async () => void askInvite('fleet'));
    await settle();
    expect(chosen()).toBe('customer');
  });

  it('no row is drawn where nothing could open the sheet (a shop’s helper has no account menu)', async () => {
    await mount('agent', false);
    expect(document.querySelector('.inviterow')).toBeNull();
    expect(askInvite('customer')).toBe(false);
  });
});
