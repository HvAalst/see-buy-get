// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import { tap, withText } from '../taps';
import { FiscalNewCode } from './FiscalCodes';
import type { FiscalCodeBody } from '../fiscal-codes';

/*
 * 2026-12-09 — S7, THE SENDER'S WORD IN ONE TAP (the owner: "Only a sender can declare what's on their CMR with a driver carrying
 * the note"). A load booked without the sender's word (staff booked it, and staff give none) says it waits for it, shows what the
 * sender certifies, and takes the word in one tap: nothing but the word is sent, once.
 */
type Body = { ro?: FiscalCodeBody; bg?: FiscalCodeBody; indemnity?: true };
const cards = [{ country: 'BG' as const, kind: 'UTN' as const, code: 'BG12345678', validThrough: '2099-01-23' }];

describe('the sender’s word, given in one tap', () => {
  let host: HTMLElement;
  const sent: Body[] = [];
  const mount = async (awaited: boolean, answer: string | null = null) => {
    sent.length = 0;
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<FiscalNewCode cards={cards} awaited={awaited} idPrefix="w" save={async (body) => (sent.push(body), answer)} />, host);
    });
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });
  const giveWord = () => withText(document, 'button', t('common.fiscal.giveWord'));

  it('says it waits, shows what is certified, and sends the word alone, once', async () => {
    await mount(true);
    expect(document.body.textContent).toContain(t('common.fiscal.awaited'));
    expect(document.body.textContent).toContain(t('common.fiscal.indemnity'));
    await tap(giveWord());
    expect(sent).toEqual([{ indemnity: true }]);
    // Given: said so, and the button is gone; a new code can still be given.
    expect(document.body.textContent).toContain(t('common.fiscal.wordGiven'));
    expect(giveWord()).toBeUndefined();
    expect(withText(document, 'button', t('common.fiscal.newCode'))).toBeDefined();
  });

  it('a refusal is said, and the word can be given again', async () => {
    await mount(true, 'The sender gives its own word on what it sends');
    await tap(giveWord());
    expect(document.body.textContent).toContain('The sender gives its own word on what it sends');
    expect(giveWord()).toBeDefined();
  });

  it('a load not waiting asks nothing of the sender', async () => {
    await mount(false);
    expect(document.body.textContent).not.toContain(t('common.fiscal.awaited'));
    expect(giveWord()).toBeUndefined();
  });
});
