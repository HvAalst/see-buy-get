// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { ComponentChild } from 'preact';
import type { Result, SbgClient, SbgError } from '../../lib/sbg';
import { t } from '../i18n';
import { setNoBsn } from '../idNumbers';
import { tap, withText } from '../taps';
import { IdDisputeCase } from './IdDisputeCase';
import { IdDisputeOpen } from './IdDisputeOpen';
import type { DisputeStatus, IdDisputeApi } from './idDispute';
import type { RecoveryApi } from './recovery';
import { TroubleSheet } from './TroubleSheet';
import { useAccount, type AccountApi } from './useAccount';

/*
 * 2026-12-05 — WHAT EACH ACCOUNT SHEET SENDS OF AN ID NUMBER, TAPPED THROUGH (the owner: "In the Netherlands it is
 * recommended not to share bsn as it is used for identity fraud"). Where the number is asked under Dutch law, a number shaped
 * like a BSN asks at once whether it is a card or passport from another country; where the sheet cannot know the country,
 * the server's refusal asks. Either way the number goes as typed, and "from another country" goes only once it is ticked —
 * read here from what the sheet hands its server, as a person taps.
 */
const BSN = '111222333';
const DUTCH = '+31612345678';
const KENYAN = '+254712345678';
const refused = (code: string, params: Record<string, unknown> = {}, detail = ''): SbgError => ({ code, status: 400, title: code, detail, retryable: false, params });
const BSN_REFUSED = refused('INVALID_INPUT', { field: 'nationalId', bsn: true }, 'That looks like a Dutch citizen service number (BSN).');

describe('what an account sheet sends of an ID number', () => {
  let host: HTMLElement;
  beforeEach(() => {
    // Nothing here reaches a server: the rule book (the law as written stands) and the ways a code may go are never read.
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
  const field = (selector: string) => document.body.querySelector<HTMLInputElement>(selector);
  const typeInto = async (target: HTMLInputElement | null, value: string) => {
    if (!target) throw new Error('no field to type into');
    await act(async () => {
      target.value = value;
      target.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const button = (key: Parameters<typeof t>[0]) => withText(document.body, 'button', t(key)) as HTMLButtonElement | undefined;
  const row = (key: Parameters<typeof t>[0]) => [...document.body.querySelectorAll('button.row')].find((b) => (b.textContent ?? '').includes(t(key)));
  const tick = () => document.body.querySelector<HTMLElement>('[role="checkbox"]');
  const ticked = () => tick()?.getAttribute('aria-checked') === 'true';
  const text = () => document.body.textContent ?? '';

  function recoveryApi(over: Record<string, unknown>): RecoveryApi {
    return {
      config: {},
      phoneCode: vi.fn(async () => ({ data: { sent: true, code: '123456' } })),
      verifyPhone: vi.fn(async () => ({ data: { verified: true } })),
      accountCode: vi.fn(async () => ({ data: { sent: true, code: '654321' } })),
      ...over,
    } as unknown as RecoveryApi;
  }

  it('opening an ID dispute from a Dutch number: asked at once, sent as typed, and "from another country" only once ticked', async () => {
    const open = vi.fn(async () => ({ error: refused('NOT_FOUND') }));
    await show(<IdDisputeOpen api={recoveryApi({ openIdDispute: open })} />);
    await typeInto(field('#idd-number'), BSN);
    // Opened with a Kenyan number: nothing is asked about a BSN.
    await typeInto(field('#idd-phone'), KENYAN);
    expect(tick()).toBeNull();
    await typeInto(field('#idd-phone'), DUTCH);
    expect(text()).toContain(t('common.idNumber.noBsn'));
    expect(ticked()).toBe(false);
    await tap(button('account.safety.sendPhoneCode'));
    await typeInto(field('#idd-phone-code'), '123456');
    await tap(button('account.id.open.cta'));
    expect(open).toHaveBeenLastCalledWith({ register: 'driver', nationalId: BSN, phone: DUTCH });
    await tap(tick());
    expect(ticked()).toBe(true);
    await tap(button('account.id.open.cta'));
    expect(open).toHaveBeenLastCalledWith({ register: 'driver', nationalId: BSN, foreignDocument: true, phone: DUTCH });
  });

  it('a dispute opened from a refusal at sign-up carries the answer given there', async () => {
    const open = vi.fn(async () => ({ error: refused('NOT_FOUND') }));
    await show(<IdDisputeOpen api={recoveryApi({ openIdDispute: open })} preset={{ register: 'shop', nationalId: BSN, foreignDocument: true, phone: DUTCH }} />);
    expect(ticked()).toBe(true);
    await tap(button('account.safety.sendPhoneCode'));
    await typeInto(field('#idd-phone-code'), '123456');
    await tap(button('account.id.open.cta'));
    expect(open).toHaveBeenLastCalledWith({ register: 'shop', nationalId: BSN, foreignDocument: true, phone: DUTCH });
  });

  it('asking staff to move an account off a Dutch number: asked under the old number’s country', async () => {
    const ask = vi.fn(async () => ({ error: BSN_REFUSED }));
    await show(<TroubleSheet open onClose={() => undefined} api={recoveryApi({ askStaff: ask })} />);
    await tap(row('account.trouble.staff'));
    await typeInto(field('#staff-old'), DUTCH);
    await typeInto(field('#staff-new'), KENYAN);
    await tap(button('account.safety.sendPhoneCode'));
    await typeInto(field('#staff-phone-code'), '123456');
    await typeInto(field('#staff-id'), BSN);
    // The old number is Dutch: asked at once, before anything is sent.
    expect(text()).toContain(t('common.idNumber.noBsn'));
    expect(tick()).not.toBeNull();
    expect(ticked()).toBe(false);
    await tap(button('account.move.cta'));
    expect(ask).toHaveBeenLastCalledWith({ oldPhone: DUTCH, newPhone: KENYAN, nationalId: BSN });
    await tap(tick());
    await tap(button('account.move.cta'));
    expect(ask).toHaveBeenLastCalledWith({ oldPhone: DUTCH, newPhone: KENYAN, nationalId: BSN, foreignDocument: true });
  });

  it('getting back in by email: the country is the server’s to know, so the question comes with its refusal', async () => {
    const recover = vi
      .fn()
      .mockResolvedValueOnce({ error: refused('FIELD_REQUIRED', { field: 'nationalId' }) })
      .mockResolvedValueOnce({ error: BSN_REFUSED })
      .mockResolvedValue({ error: refused('INVALID_INPUT', { field: 'nationalId' }) });
    await show(<TroubleSheet open onClose={() => undefined} api={recoveryApi({ recover })} />);
    await tap(row('account.trouble.gone'));
    await typeInto(field('#gone-email'), 'amos@example.com');
    await tap(button('account.safety.sendCode'));
    await typeInto(field('#gone-code'), '654321');
    await typeInto(field('#gone-phone'), KENYAN);
    await tap(button('account.safety.sendPhoneCode'));
    await typeInto(field('#gone-phone-code'), '123456');
    await typeInto(field('#gone-pin'), '48261');
    await tap(button('account.trouble.goneCta'));
    // The account has an ID on record: asked for it, with nothing yet about another country.
    await typeInto(field('#gone-id'), BSN);
    expect(tick()).toBeNull();
    await tap(button('account.trouble.goneCta'));
    expect(recover).toHaveBeenLastCalledWith(expect.objectContaining({ nationalId: BSN }));
    expect(recover.mock.lastCall?.[0]).not.toHaveProperty('foreignDocument');
    // Refused as a BSN: now it asks, and the answer goes with the number.
    await tap(tick());
    await tap(button('account.trouble.goneCta'));
    expect(recover).toHaveBeenLastCalledWith(expect.objectContaining({ nationalId: BSN, foreignDocument: true }));
  });

  it('the holder’s own number, where theirs is asked under Dutch law', async () => {
    const status: DisputeStatus = { reference: 'ID-HOLD-0001', side: 'holder', register: 'driver', state: 'answering', openedAt: '2026-12-05T08:00:00.000Z', photos: [], sent: false, idCountry: 'NL' };
    const disputes = { status: vi.fn(async () => ({ data: status })), photo: vi.fn(), send: vi.fn(), withdraw: vi.fn(), appoint: vi.fn() } as unknown as IdDisputeApi;
    const ownId = vi.fn(async (_nationalId: string, _opts?: { foreignDocument?: boolean }): Promise<Result<{ saved: boolean }>> => ({ data: null, error: refused('INVALID_INPUT', { field: 'nationalId' }), status: 400 }));
    await show(<IdDisputeCase api={disputes} reference="ID-HOLD-0001" initial={status} ownId={ownId} />);
    await tap(button('account.id.own.open'));
    await typeInto(field('#id-own'), BSN);
    expect(text()).toContain(t('common.idNumber.noBsn'));
    expect(ticked()).toBe(false);
    await tap(button('account.id.own.cta'));
    expect(ownId).toHaveBeenLastCalledWith(BSN, {});
    await tap(tick());
    await tap(button('account.id.own.cta'));
    expect(ownId).toHaveBeenLastCalledWith(BSN, { foreignDocument: true });
  });

  it('the signed-in account sends the holder’s own number as given, and "from another country" only once said', async () => {
    const sent: Array<{ path: string; body: unknown }> = [];
    const client = {
      request: (fn: (raw: { POST: (path: string, init: { body: unknown }) => unknown }) => unknown) =>
        fn({ POST: (path, init) => (sent.push({ path, body: init.body }), Promise.resolve({ data: { saved: true }, error: undefined, response: new Response(null, { status: 200 }) })) }),
    } as unknown as SbgClient;
    let account: AccountApi | undefined;
    function Probe() {
      account = useAccount(client, false);
      return null;
    }
    await show(<Probe />);
    await act(async () => {
      await account!.ownId(BSN);
      await account!.ownId(BSN, { foreignDocument: true });
    });
    expect(sent).toEqual([
      { path: '/v1/sbg/account/id-disputes/own-id', body: { nationalId: BSN } },
      { path: '/v1/sbg/account/id-disputes/own-id', body: { nationalId: BSN, foreignDocument: true } },
    ]);
  });
});
