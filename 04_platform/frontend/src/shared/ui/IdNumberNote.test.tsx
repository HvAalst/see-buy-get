// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { ComponentChild } from 'preact';
import type { SbgError } from '../../lib/sbg';
import { t } from '../i18n';
import { setNoBsn } from '../idNumbers';
import { BsnCoverNote, IdNumberNote } from './IdNumberNote';

/*
 * 2026-12-05 — UNDER AN ID NUMBER FIELD, AND BESIDE A PHOTO OF AN ID (the owner: "In the Netherlands it is recommended not
 * to share bsn as it is used for identity fraud"): where the registration is Dutch, a line says to type the card's own
 * number, never the BSN, and to cover the BSN on a photo; a number shaped like a BSN, or refused as one, asks "from another
 * country?" — the answer the screen sends. Nothing anywhere else.
 */
const BSN_REFUSED: SbgError = { code: 'INVALID_INPUT', status: 400, title: 'INVALID_INPUT', detail: 'That looks like a Dutch citizen service number (BSN).', retryable: false, params: { field: 'nationalId', bsn: true } };
const OTHER_REFUSED: SbgError = { ...BSN_REFUSED, params: { field: 'nationalId' } };

describe('the notes under an ID number and beside a photo of an ID', () => {
  let host: HTMLElement;
  beforeEach(() => {
    // The server's rule book is read once in five minutes; here it is never reached, and the law as written stands.
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    setNoBsn(null);
    vi.unstubAllGlobals();
  });
  const show = async (node: ComponentChild) => {
    await act(async () => render(node, host));
  };
  const text = () => host.textContent ?? '';
  /** The tick: the app's is a button said as a checkbox, the console's a checkbox of its own. */
  const tick = () => host.querySelector<HTMLElement>('[role="checkbox"], input[type="checkbox"]');
  const ticked = () => { const b = tick(); return b instanceof HTMLInputElement ? b.checked : b?.getAttribute('aria-checked') === 'true'; };

  it('says nothing for a registration anywhere else, nor where the country is not known yet', async () => {
    const onForeign = vi.fn();
    await show(
      <>
        <IdNumberNote country="KE" typed="111222333" foreign={false} onForeign={onForeign} />
        <IdNumberNote foreign={false} onForeign={onForeign} />
        <BsnCoverNote country="KE" />
        <BsnCoverNote />
      </>,
    );
    expect(host.innerHTML).toBe('');
  });

  it('in the Netherlands: the card’s own number, never the BSN — and a photo of an ID covers it', async () => {
    await show(
      <>
        <IdNumberNote plain country="NL" typed="NP1234567" foreign={false} onForeign={() => undefined} />
        <BsnCoverNote plain country="nl" />
      </>,
    );
    expect(text()).toContain(t('common.idNumber.noBsn'));
    expect(text()).toContain(t('common.idNumber.coverBsn'));
    expect(host.querySelectorAll('p.hint')).toHaveLength(2);
    // A document number asks nothing more.
    expect(tick()).toBeNull();
  });

  it('a number shaped like a BSN asks at once whether the card is from another country, and the answer is the screen’s', async () => {
    const onForeign = vi.fn();
    await show(<IdNumberNote plain country="NL" typed="1234 56 782" foreign={false} onForeign={onForeign} />);
    expect(text()).toContain(t('common.idNumber.foreign'));
    const box = tick();
    expect(ticked()).toBe(false);
    await act(async () => {
      box!.click();
    });
    expect(onForeign).toHaveBeenLastCalledWith(true);
    // Said already, it stays asked whatever is typed, so it can be taken back.
    await show(<IdNumberNote plain country="NL" typed="" foreign onForeign={onForeign} />);
    expect(ticked()).toBe(true);
    await act(async () => {
      tick()!.click();
    });
    expect(onForeign).toHaveBeenLastCalledWith(false);
  });

  it('a refusal as a BSN asks too — wherever the screen could not know the country — and no other refusal does', async () => {
    await show(<IdNumberNote plain error={BSN_REFUSED} foreign={false} onForeign={() => undefined} />);
    expect(text()).toContain(t('common.idNumber.foreign'));
    // No country known: no line about the Netherlands, only the question.
    expect(text()).not.toContain(t('common.idNumber.noBsn'));
    await show(<IdNumberNote plain error={OTHER_REFUSED} foreign={false} onForeign={() => undefined} />);
    expect(host.innerHTML).toBe('');
  });

  it('the server’s rule book decides: where it asks nowhere, nothing is said', async () => {
    setNoBsn([]);
    await show(
      <>
        <IdNumberNote plain country="NL" typed="111222333" foreign={false} onForeign={() => undefined} />
        <BsnCoverNote plain country="NL" />
      </>,
    );
    expect(host.innerHTML).toBe('');
  });

  it('in the console’s look: its own hint and its own tick', async () => {
    const onForeign = vi.fn();
    await show(
      <>
        <IdNumberNote look="console" country="NL" typed="111222333" foreign={false} onForeign={onForeign} />
        <BsnCoverNote look="console" country="NL" />
      </>,
    );
    expect(host.querySelectorAll('p.chint')).toHaveLength(2);
    expect(host.querySelector('p.hint')).toBeNull();
    expect(host.querySelector('label.cfield.cfield--check')?.textContent).toContain(t('common.idNumber.foreign'));
    await act(async () => {
      tick()!.click();
    });
    expect(onForeign).toHaveBeenLastCalledWith(true);
    // Said already, it can be taken back there too.
    await show(<IdNumberNote look="console" country="NL" typed="111222333" foreign onForeign={onForeign} />);
    expect(ticked()).toBe(true);
    await act(async () => {
      tick()!.click();
    });
    expect(onForeign).toHaveBeenLastCalledWith(false);
  });

  it('in the apps’ own words, the short form can be tapped for what it stands for; on the front door it is said in full', async () => {
    await show(<IdNumberNote country="NL" foreign={false} onForeign={() => undefined} />);
    expect(host.querySelector('button.abbr__term')?.textContent).toBe('BSN');
    await show(<IdNumberNote plain country="NL" foreign={false} onForeign={() => undefined} />);
    expect(host.querySelector('button.abbr__term')).toBeNull();
    expect(text()).toContain(t('common.idNumber.noBsn'));
  });

  it('each note reads the server’s rule book itself, and draws again once it has answered', async () => {
    // A day on, so the rule book is read afresh here, whatever an earlier test left reading.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 86_400_000);
    let answer: (body: unknown) => void = () => undefined;
    vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => (answer = (body) => resolve({ ok: true, json: async () => body } as unknown as Response)))));
    try {
      await show(
        <>
          <IdNumberNote plain country="NL" foreign={false} onForeign={() => undefined} />
          <BsnCoverNote plain country="NL" />
        </>,
      );
      expect(host.querySelectorAll('p.hint')).toHaveLength(2);
      // The server's rule book asks nowhere now: neither line is said any more.
      await act(async () => {
        answer({ fiscalCodes: [], noBsn: [] });
        await new Promise((r) => setTimeout(r, 0));
      });
      expect(host.innerHTML).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });
});
