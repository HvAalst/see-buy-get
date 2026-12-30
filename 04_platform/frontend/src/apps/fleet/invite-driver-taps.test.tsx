// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgClient } from '../../lib/sbg';
import { LOCALE_ENDONYMS, formatDate, setLocale, t, tIn, wordsReady } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { InviteButton, InviteDriverSheet, startLine } from './screens/InviteDriver';
import type { DriverRow } from './types';

/*
 * 2026-12-30 — THE OFFICE INVITES ITS DRIVER (the owner: "A driver invited from within a fleet should get a thorough instruction with the
 * invitation"): one tap makes the square code and the link, the message is in the driver's language, and the driver's line says how far
 * they are.
 */
const practising = vi.hoisted(() => ({ run: null as null | { asked: URLSearchParams } }));
vi.mock('../../shared/learn/practice-boot', async (real) => ({ ...(await real<typeof import('../../shared/learn/practice-boot')>()), practiceRun: () => practising.run }));

const sent = vi.hoisted(() => ({ with: [] as Array<{ text: string; url: string }> }));
vi.mock('../../shared/device', async (real) => ({ ...(await real<typeof import('../../shared/device')>()), openChannel: async (_c: string, what: { text: string; url: string }) => (sent.with.push(what), 'opened') }));

const UNTIL = '2027-01-13T10:00:00.000Z';
const driver = (over: Partial<DriverRow> = {}) => ({ did: 'did:d:1', displayName: 'Amina', status: 'ACTIVE', start: { state: 'none' }, ...over }) as DriverRow;

let host: HTMLElement;
let asked: Array<Record<string, unknown>>;
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 30))));
const words = () => document.body.textContent ?? '';
/** The client as the screen uses it: what was asked, and the answer it is given. */
const sbg = (answer: { data?: unknown; error?: unknown }) =>
  ({
    request: async (fn: (c: unknown) => unknown) => {
      fn({ POST: (path: string, o: { params: { path: { did: string } }; body: Record<string, unknown> }) => void asked.push({ path, did: o.params.path.did, ...o.body }) });
      const lang = asked[asked.length - 1]?.lang;
      return answer.data ? { data: { ...(answer.data as object), ...(lang ? { lang } : {}) } } : answer;
    },
  }) as unknown as SbgClient;
const VIEW = { code: 'ABCDE-FGHJK', until: UNTIL, phoneEnding: '417', again: false };

const mount = async (answer: { data?: unknown; error?: unknown } = { data: VIEW }, d: DriverRow | null = driver()) => {
  const onClose = vi.fn();
  const onInvited = vi.fn();
  await act(async () => render(<InviteDriverSheet sbg={sbg(answer)} driver={d} fleet="Example Haulage" country="KE" onClose={onClose} onInvited={onInvited} />, host));
  await settle();
  return { onClose, onInvited };
};

beforeEach(() => {
  asked = [];
  practising.run = null;
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  setLocale('en');
});

describe('the invitation of a driver', () => {
  it('is made by opening it: a square code and a link to the Driver app, for how long, and to which number the digits go', async () => {
    await mount();
    expect(asked).toEqual([{ path: '/v1/sbg/fleet/drivers/{did}/invite', did: 'did:d:1' }]);
    expect(words()).toContain(t('fleet.invite.title', { name: 'Amina' }));
    expect(document.querySelector(`[aria-label="${t('fleet.invite.qr', { name: 'Amina' })}"]`)).not.toBeNull();
    expect(words()).toContain('/driver/?invite=ABCDE-FGHJK');
    expect(words()).toContain(t('fleet.invite.phone', { ending: '417' }));
    expect(words()).toContain(t('fleet.invite.until', { date: formatDate(UNTIL) }));
  });

  it('is written in the language chosen for the driver, and the link opens the app in it', async () => {
    await mount();
    await tap(withText(document, 'button', LOCALE_ENDONYMS.sw));
    await act(async () => void (await wordsReady('sw')));
    await settle();
    expect(asked[1]).toMatchObject({ lang: 'sw' });
    expect(words()).toContain('/driver/?invite=ABCDE-FGHJK&lang=sw');
    await tap(document.querySelector('.share__chips button'));
    expect(sent.with[0]).toMatchObject({ text: tIn('sw', 'fleet.invite.message', { name: 'Amina', fleet: 'Example Haulage' }), url: expect.stringContaining('&lang=sw') });
    expect(tIn('sw', 'fleet.invite.message', { name: 'Amina', fleet: 'x' })).not.toBe(t('fleet.invite.message', { name: 'Amina', fleet: 'x' }));
  });

  it('says it lets them in again where they were in before', async () => {
    await mount({ data: { ...VIEW, again: true } }, driver({ start: undefined }));
    expect(words()).toContain(t('fleet.invite.titleAgain', { name: 'Amina' }));
    expect(words()).toContain(t('fleet.invite.ledeAgain', { name: 'Amina' }));
  });

  it('says a refusal in words, and reads the drivers again once an invitation was made', async () => {
    const no = await mount({ error: { status: 400, code: 'INVALID_STATE', title: 'x', detail: 'No number is on record for Amina.', retryable: false } });
    expect(words()).toContain('No number is on record for Amina.');
    await tap(withText(document, 'button', t('common.close')));
    expect(no.onClose).toHaveBeenCalled();
    expect(no.onInvited).not.toHaveBeenCalled();
    await act(async () => render(null, host));

    const yes = await mount();
    await tap(withText(document, 'button', t('common.close')));
    expect(yes.onInvited).toHaveBeenCalledTimes(1);
  });

  it('leads, in a practice round, to the Driver app’s own practice round in the same country, and says so', async () => {
    practising.run = { asked: new URLSearchParams('country=ET&currency=ETB') };
    await mount();
    expect(words()).toContain(t('fleet.invite.practice'));
    expect(words()).toContain('/driver/?practice=first-day&country=ET&currency=ETB');
    expect(words()).not.toContain('ABCDE-FGHJK');
  });
});

describe('how far a driver is, on their line', () => {
  it('is said in a sentence until they drive, with the one tap beside it', async () => {
    const said = (start: DriverRow['start']) => startLine({ start }, t);
    expect(said(undefined)).toBeNull();
    expect(said({ state: 'none' })).toBe(t('fleet.invite.state.none'));
    expect(said({ state: 'sent', until: UNTIL })).toContain(formatDate(UNTIL));
    expect(said({ state: 'opened', at: '2026-12-30T10:00:00.000Z', until: UNTIL })).toContain(formatDate('2026-12-30T10:00:00.000Z'));
    expect(said({ state: 'ended', until: UNTIL })).toContain(formatDate(UNTIL));
    expect(said({ state: 'signed_in', at: '2026-12-30T10:00:00.000Z' })).toContain(formatDate('2026-12-30T10:00:00.000Z'));

    const tapFor = async (start: DriverRow['start']) => {
      const onOpen = vi.fn();
      await act(async () => render(<InviteButton d={driver({ start })} onOpen={onOpen} />, host));
      const b = host.querySelector('button');
      if (b) await tap(b);
      return [b?.textContent?.trim() ?? null, onOpen.mock.calls.length];
    };
    expect(await tapFor({ state: 'none' })).toEqual([t('fleet.invite.btn'), 1]);
    expect(await tapFor({ state: 'sent', until: UNTIL })).toEqual([t('fleet.invite.show'), 1]);
    expect(await tapFor({ state: 'ended', until: UNTIL })).toEqual([t('fleet.invite.again'), 1]);
    expect(await tapFor({ state: 'signed_in' })).toEqual([null, 0]);
    expect(await tapFor(undefined)).toEqual([null, 0]);
  });
});
