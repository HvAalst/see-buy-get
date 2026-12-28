// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { tap, withText } from '../../../shared/taps';
import { heldInvitation, keepInvitation } from '../../../shared/invitation';
import '../english';
import type { CarrierAsk, Contract, ordersApi } from '../orders';
import { ContractsCard } from './OrdersScreen';

/*
 * 2026-12-28 — A CONTRACT BY LINK, IN THE FLEET APP, tapped through (the owner: "build the invitation link both directions"). A
 * business's link opened on this phone: whose it is, and one tap to the contract form with the name in it; saved, it is offered to
 * that business in its app. A contract nobody asked for: saved, and its link stands ready to send. The code of a telephone call, typed.
 */
const UNTIL = '2027-01-27T10:00:00.000Z';
const CODE = 'ABCDEFGHJK';
const ask: CarrierAsk = { inviteId: 'cin_1', entityId: 'ent_unga', name: 'Unga Mills' } as CarrierAsk;
const contract = (over: Partial<Contract> = {}): Contract => ({ contractId: 'ctr_1', fleetName: 'Rift Haulage', status: 'active', shipper: { name: 'Unga Mills' }, createdAt: '2026-12-28T10:00:00.000Z', ...over }) as Contract;

function server(first: { asks?: CarrierAsk[] } = {}) {
  const calls: Array<[string, unknown]> = [];
  let asks = first.asks ?? [];
  const answer = <T,>(data: T) => Promise.resolve({ data, error: null, status: 200 });
  const api = {
    asks: () => answer({ items: asks }),
    useInvitation: (code: string) => {
      calls.push(['use', code]);
      asks = [ask];
      return answer(ask);
    },
    createContract: (body: { shipperName: string; askedBy?: string }) => {
      calls.push(['create', body]);
      if (body.askedBy) asks = [];
      return answer(contract({ shipper: { name: body.shipperName, ...(body.askedBy ? { offeredTo: body.askedBy } : {}) } as Contract['shipper'] }));
    },
    invite: (id: string) => {
      calls.push(['invite', id]);
      return answer({ contract: contract(), code: 'KLMNP-QRSTU', expiresAt: UNTIL });
    },
  } as unknown as ReturnType<typeof ordersApi>;
  return { api, calls };
}

let host: HTMLElement;
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));
const show = async (api: ReturnType<typeof ordersApi>, contracts: Contract[] = []) => {
  await act(async () => render(<ContractsCard api={api} contracts={contracts} onChanged={async () => undefined} />, host));
  await settle();
};
const button = (words: string) => withText(document.body, 'button', words);
const type = (id: string, value: string) =>
  act(async () => {
    const el = document.getElementById(id) as HTMLInputElement;
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
const box = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value;

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ kind: 'carrier', state: 'open', from: 'Unga Mills', to: 'Rift Haulage', until: UNTIL }), { status: 200 }));
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('a business’s link opened on this phone', () => {
  it('says whose it is; one tap opens the form with the name in it, and the contract is offered in that business’s app', async () => {
    keepInvitation('carrier', CODE);
    const { api, calls } = server();
    await show(api);
    const card = host.querySelector('[data-held]')!;
    expect(card.textContent).toContain(t('account.invitation.carrier', { from: 'Unga Mills' }));
    // Nothing is taken up by only opening the page: a person with two fleets chooses which one this is for.
    expect(calls).toEqual([]);
    await tap(withText(card, 'button', t('fleet.contracts.recordFor', { name: 'Unga Mills' })));
    await settle();
    expect(calls).toEqual([['use', CODE]]);
    expect([host.querySelector('[data-held]'), heldInvitation('carrier'), box('c-shipper')]).toEqual([null, null, 'Unga Mills']);
    // The one whose form is open is not asked about a second time.
    expect(host.querySelector('[data-asked]')).toBeNull();
    await type('c-ref', 'RH-77');
    await tap(button(t('fleet.contracts.offerCta')));
    await settle();
    expect(calls[1]).toEqual(['create', { shipperName: 'Unga Mills', reference: 'RH-77', askedBy: 'ent_unga' }]);
    // Offered in its app: there is no link to send.
    expect(calls).toHaveLength(2);
    expect(document.querySelector('.invited__code')).toBeNull();
  });
  it('is put away with "Not now", and nothing is taken up', async () => {
    keepInvitation('carrier', CODE);
    const { api, calls } = server();
    await show(api);
    await tap(button(t('account.invitation.later')));
    expect([host.querySelector('[data-held]'), heldInvitation('carrier'), calls]).toEqual([null, null, []]);
  });
  it('a business that asked and has no contract yet stands here until it has', async () => {
    const { api } = server({ asks: [ask] });
    await show(api);
    expect(host.querySelector('[data-asked=ent_unga]')!.textContent).toContain(t('fleet.contracts.askWaits'));
    await tap(button(t('fleet.contracts.recordFor', { name: 'Unga Mills' })));
    expect(box('c-shipper')).toBe('Unga Mills');
  });
  it('the code of a telephone call, or the whole link pasted, does the same', async () => {
    const { api, calls } = server();
    await show(api);
    await tap(button(t('fleet.contracts.haveCode')));
    expect((button(t('fleet.contracts.codeCta')) as HTMLButtonElement).disabled).toBe(true);
    await type('c-code', 'https://seebuyget.com/invitation/?code=abcde-fghjk');
    await act(async () => void document.getElementById('c-code')!.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await settle();
    expect(calls).toEqual([['use', CODE]]);
    expect(box('c-shipper')).toBe('Unga Mills');
  });
});

describe('a contract nobody asked for', () => {
  it('is saved, and its link stands ready to send at once', async () => {
    const { api, calls } = server();
    await show(api);
    await tap(button(t('fleet.contracts.newCta')));
    await type('c-shipper', 'Unga Mills');
    await tap(button(t('fleet.contracts.saveCta')));
    await settle();
    expect(calls).toEqual([
      ['create', { shipperName: 'Unga Mills' }],
      ['invite', 'ctr_1'],
    ]);
    const said = document.body.textContent ?? '';
    expect(said).toContain(t('fleet.contracts.linkTitle', { shipper: 'Unga Mills' }));
    expect(said).toContain('/invitation/?code=KLMNP-QRSTU');
    expect(document.querySelector('.invited__code')!.textContent).toBe('KLMNP-QRSTU');
  });
  it('one not linked yet can be sent its link, or a new one', async () => {
    const { api, calls } = server();
    await show(api, [contract(), contract({ contractId: 'ctr_2', shipper: { name: 'Nakuru Feeds' } as Contract['shipper'], inviteExpiresAt: UNTIL })]);
    await tap(button(t('fleet.contracts.sendLink')));
    await settle();
    await tap(button(t('common.close')));
    await tap(button(t('fleet.contracts.newLink')));
    expect(calls).toEqual([
      ['invite', 'ctr_1'],
      ['invite', 'ctr_2'],
    ]);
  });
});
