// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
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

/*
 * 2026-12-10 (round 17) — WHAT THE FRONT PAGE CARRIED, IN EVERY APP'S HELP (the coordinator: "wherever the shared guide
 * shows those articles"). Signing up's article shows how it works for everyone who helps it grow; the electronic note's
 * shows the consignment note's example and its ways out of the app, each a real link to a tab of its own.
 */
describe('Help in each app: the blocks the front page carried, opened and tapped', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
  /** Opens this app's Help by its own link, and the article by its title; the article's open body. */
  const open = async (app: 'agent' | 'mdp' | 'driver' | 'fleet' | 'vendor' | 'business', title: string) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<HelpLink app={app} />, host);
    });
    await tap(withText(document, 'button', t('guide.link')));
    const row = [...document.querySelectorAll('.sheet .guide__t')].find((s) => s.textContent?.trim() === title);
    expect(row, `${app}: "${title}" is in its Help`).toBeDefined();
    await tap(row);
    return row!.closest('.guide__item')!;
  };
  const EXTRAS = [
    { id: 'sign-up', apps: ['agent', 'mdp', 'driver', 'fleet', 'vendor'] as const },
    { id: 'electronic-note', apps: ['agent', 'driver', 'fleet', 'vendor', 'business'] as const },
  ];

  for (const { id, apps } of EXTRAS) {
    for (const app of apps) {
      it(`${app}: ${id} shows its block, and Help stays open under a tap in it`, async () => {
        const item = await open(app, t(`help.${id}.title` as never));
        const block = item.querySelector('.guide__extra');
        expect(block, `${app}: no block on ${id}`).not.toBeNull();
        // Under the summary, before the steps — as the public site's page has it.
        const body = item.querySelector('.guide__body')!;
        expect(block!.parentElement).toBe(body);
        expect([...body.children].indexOf(block!)).toBeLessThan([...body.children].indexOf(body.querySelector('.guide__steps')!));
        if (id === 'sign-up') {
          expect(block!.querySelector('.guide__h')?.textContent).toBe(t('help.sign-up.growTitle'));
          const ways = [...block!.querySelectorAll('.guide__way')];
          expect(ways.map((w) => w.querySelector('b')?.textContent)).toEqual([t('help.sign-up.settles'), t('help.sign-up.matches')]);
          expect(ways[1].classList.contains('guide__way--match')).toBe(true);
          // Told apart by its edge, solid or dashed — never by a colour alone (guide.css, the shared sheet every app loads).
          expect(readFileSync('src/shared/guide/guide.css', 'utf8')).toMatch(/\.guide__way--match \{\s*border-style: dashed;/);
          await tap(ways[1]);
        } else {
          expect(block!.querySelector('.guide__h')?.textContent).toBe(t('help.electronic-note.freightTitle'));
          expect(block!.querySelectorAll('.guide__boxes li')).toHaveLength(3);
          expect(block!.querySelector('.guide__cmr')?.getAttribute('aria-label')).toBe(t('help.electronic-note.cmrAria'));
          // Its ways leave the app: each a real address, in a tab of its own, so the app stays where it was.
          const links = [...block!.querySelectorAll('.guide__ways a')];
          for (const a of links) expect([a.getAttribute('target'), a.getAttribute('rel')], a.getAttribute('href') ?? '').toEqual(['_blank', 'noopener']);
          expect(links.map((a) => a.getAttribute('href'))).toEqual(['/business/', '/?go=verify', '/?go=agents']);
          await tap(block!.querySelector('.guide__cmr'));
        }
        expect(document.querySelector('.sheet'), `${app}: Help closed under a tap in the block`).not.toBeNull();
      });
    }
  }

  it('in the Business app itself, leaves out "Open the Business app": the reader is in it', async () => {
    const before = globalThis.location.href;
    history.replaceState(null, '', '/business/');
    try {
      const item = await open('business', t('help.electronic-note.title'));
      const links = [...item.querySelectorAll('.guide__ways a')].map((a) => [a.getAttribute('href'), a.className]);
      expect(links).toEqual([
        ['/?go=verify', 'btn btn--primary'],
        ['/?go=agents', 'btn btn--outline'],
      ]);
    } finally {
      history.replaceState(null, '', before);
    }
  });
});
