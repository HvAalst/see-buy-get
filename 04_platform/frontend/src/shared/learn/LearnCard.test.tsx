// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import type { SbgClient } from '../../lib/sbg';
import { LearnCard } from './LearnCard';

/*
 * 2026-12-14 (training, slice 2, part 3) — "LEARN" IN THE HUB, DRIVER AND FLEET APPS. The card is there for whoever is signed
 * in, says what it is in words, and reads the lessons only once it is opened, never at the start of the app.
 */
const settle = async () => {
  for (let i = 0; i < 4; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};

describe('the Learn card in the Hub, Driver and Fleet apps', () => {
  let host: HTMLElement | null = null;
  let asked: string[] = [];
  const sbg = {
    request: async (fn: (raw: unknown) => Promise<unknown>) => {
      const raw = {
        GET: async (path: string) => {
          asked.push(path);
          return { data: { items: [] } };
        },
      };
      return fn(raw);
    },
  } as unknown as SbgClient;

  const mount = async (who: string | undefined, client: SbgClient | null = sbg) => {
    asked = [];
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<LearnCard sbg={client} who={who} app="driver" />, host!);
    });
    await settle();
  };

  afterEach(async () => {
    if (host) await act(async () => { render(null, host!); });
    host = null;
    document.body.innerHTML = '';
  });

  it('shows nothing before anyone is signed in', async () => {
    await mount(undefined);
    expect(host!.textContent).toBe('');
    await act(async () => { render(null, host!); });
    await mount('did:driver:1', null);
    expect(host!.textContent).toBe('');
  });

  it('says what it is and reads nothing until it is opened', async () => {
    await mount('did:driver:1');
    expect(host!.textContent).toContain(t('learn.title'));
    expect(host!.textContent).toContain(t('learn.rowSub'));
    expect(asked).toEqual([]);
  });

  it('opens the lessons of the app signed in to, in one tap', async () => {
    await mount('did:driver:1');
    const open = [...host!.querySelectorAll('button')].find((b) => b.textContent === t('learn.open'));
    expect(open).toBeTruthy();
    await act(async () => { open!.click(); });
    await settle();
    expect(asked).toEqual(['/v1/sbg/training/modules']);
    expect(document.body.textContent).toContain(t('learn.none'));
  });

  it('opens by itself when a practice round comes back to its lesson, with no tap', async () => {
    asked = [];
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<LearnCard sbg={sbg} who="did:sbg:mdp:1" app="mdp" country="KE" currency="KES" ask={{ module: 'hub.floor', practised: true, at: 1 }} />, host!);
    });
    await settle();
    // The list, then the lesson the round was of, opened at once.
    expect(asked).toEqual(['/v1/sbg/training/modules', '/v1/sbg/training/modules/{moduleId}']);
  });
});
