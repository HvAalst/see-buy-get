// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import { HelpLink } from '../guide/HelpLink';
import { tap, withText } from '../taps';
import { AccountMenu } from './AccountMenu';

/*
 * 2026-12-01 — TAPPED THROUGH, ON A PAGE (the owner: "the help page closes immediately after I try to open a btn"; then
 * "ADD THE PAGE SIMULATOR"). The account menu is opened, Help is opened from it, and an article is tapped — the way a
 * person does it. Help closing under that tap is what no test that only drew the screen could see.
 */
const api = { account: { personId: 'p1', displayName: 'Amina' }, error: null, busy: null } as never;

describe('Help, opened from the account menu and tapped', () => {
  let host: HTMLElement;
  const mount = async (app: 'agent' | 'driver' | 'mdp' | 'fleet' | 'vendor') => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<AccountMenu api={api} app={app} onSignOut={() => undefined} />, host);
    });
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
  const sheet = () => document.querySelector('.sheet');

  for (const app of ['agent', 'driver', 'mdp', 'fleet', 'vendor'] as const) {
    it(`${app}: an article opens, and Help stays open under every tap in it`, async () => {
      await mount(app);
      expect(document.querySelector('.acct__menu')).toBeNull();
      await tap(document.querySelector('.acct__btn'));
      expect(document.querySelector('.acct__menu')).not.toBeNull();

      await tap(withText(document, '.acct__foot button', t('guide.link')));
      // The menu has closed itself; Help is a sheet in the page, with this app's articles in it.
      expect(document.querySelector('.acct__menu')).toBeNull();
      expect(sheet()?.textContent).toContain(t('guide.title'));
      const articles = [...document.querySelectorAll('.sheet .guide__t')];
      expect(articles.length).toBeGreaterThan(5);

      await tap(articles[0]);
      expect(sheet(), 'Help closed when an article was tapped').not.toBeNull();
      await tap(articles[3]);
      await tap(document.querySelector('.sheet .guide__body'));
      await tap(document.querySelector('.sheet .card__note'));
      expect(sheet(), 'Help closed under a tap inside it').not.toBeNull();

      // And it still closes the way a sheet does: by its backdrop.
      await tap(document.querySelector('.sheet__backdrop'));
      expect(sheet()).toBeNull();
    });
  }

  it('the menu itself still closes on a tap on the rest of the screen', async () => {
    await mount('agent');
    await tap(document.querySelector('.acct__btn'));
    expect(document.querySelector('.acct__menu')).not.toBeNull();
    const elsewhere = document.createElement('p');
    document.body.appendChild(elsewhere);
    await tap(elsewhere);
    expect(document.querySelector('.acct__menu')).toBeNull();
  });
});

describe('Help, opened by its own link (the Send app’s account screen)', () => {
  it('opens, and stays open when an article is tapped', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<HelpLink app="send" />, host);
    });
    await tap(withText(document, 'button', t('guide.link')));
    const articles = [...document.querySelectorAll('.sheet .guide__t')];
    expect(articles.length).toBeGreaterThan(3);
    await tap(articles[1]);
    expect(document.querySelector('.sheet')).not.toBeNull();
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
});
