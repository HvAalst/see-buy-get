// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { formatDate, t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { heldInvitation, keepInvitation } from '../../shared/invitation';
import './english';
import type { BusinessClient, BusinessView, CarrierInvite, MemberRole } from './api';
import { ContractsScreen } from './screens/ContractsScreen';
import type { BusinessActions } from './useBusinessApp';

/*
 * 2026-12-28 — A CONTRACT BY LINK, IN THE BUSINESS APP, tapped through (the owner: "build the invitation link both directions"). A
 * business makes an invitation for its carrier and gets a link to send, with the letters to read out; each invitation says whose turn
 * it is; one is taken back. A business our staff did not check yet is told so, with the way to its papers. And a contract that came
 * with a carrier's link stands on top, whose it is, for an owner to accept with one tap.
 */
const UNTIL = '2027-01-27T10:00:00.000Z';
const CODE = 'ABCDEFGHJK';
const invite = (over: Partial<CarrierInvite> = {}): CarrierInvite => ({ inviteId: 'cin_1', carrierName: 'Rift Haulage', code: 'ABCDE-FGHJK', state: 'sent', createdAt: '2026-12-28T10:00:00.000Z', createdBy: 'Wanjiku', expiresAt: UNTIL, ...over });

function server(first: { items?: CarrierInvite[]; mayInvite?: boolean } = {}) {
  const calls: string[] = [];
  let items = first.items ?? [];
  const answer = <T,>(data: T) => Promise.resolve({ data, error: null, status: 200 });
  const client = {
    api: { chooseFromDirectory: () => answer({ items: [] }) },
    contracts: () => answer({ items: [], offers: [] }),
    carrierInvites: () => answer({ items, mayInvite: first.mayInvite ?? true }),
    inviteCarrier: (carrierName: string) => {
      calls.push(`invite ${carrierName}`);
      const made = invite({ inviteId: `cin_${items.length + 1}`, carrierName });
      items = [made, ...items];
      return answer(made);
    },
    withdrawCarrierInvite: (id: string) => {
      calls.push(`withdraw ${id}`);
      items = items.filter((i) => i.inviteId !== id);
      return answer({ withdrawn: true });
    },
    linkContract: (code: string) => {
      calls.push(`link ${code}`);
      return answer({ contractId: 'ctr_1', fleetName: 'Rift Haulage' });
    },
  } as unknown as BusinessClient;
  return { client, calls };
}
const held = (body: Record<string, unknown> | null) =>
  vi.stubGlobal('fetch', async () => (body ? new Response(JSON.stringify({ kind: 'contract', state: 'open', from: 'Rift Haulage', to: 'Unga Mills', until: UNTIL, reference: 'RH-77', startsOn: '2027-01-01', ...body }), { status: 200 }) : new Response('{}', { status: 404 })));

let host: HTMLElement;
const went: string[] = [];
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));
const show = async (client: BusinessClient, role: MemberRole = 'owner') => {
  const business = { name: 'Unga Mills', country: 'KE', activities: ['shipper'], you: { role } } as unknown as BusinessView;
  await act(async () => render(<ContractsScreen business={business} actions={{ go: (s: string) => void went.push(s) } as unknown as BusinessActions} client={client} />, host));
  await settle();
};
const text = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
const button = (words: string) => withText(document.body, 'button', words);
const panel = () => host.querySelector('#invite');

beforeEach(() => {
  localStorage.clear();
  went.length = 0;
  held(null);
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('a business invites its carrier', () => {
  it('types the name, and gets the link, the letters to read out and until when — with nothing sent by us', async () => {
    const { client, calls } = server();
    await show(client);
    expect((button(t('business.invite.cta')) as HTMLButtonElement).disabled).toBe(true);
    const box = panel()!.querySelector('input')!;
    await act(async () => {
      box.value = '  Rift Haulage ';
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => void panel()!.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await settle();
    expect(calls).toEqual(['invite Rift Haulage']);
    expect(text()).toContain(t('business.invite.sheetTitle', { name: 'Rift Haulage' }));
    expect(text()).toContain('/invitation/?code=ABCDE-FGHJK');
    expect(document.querySelector('.invited__code')!.textContent).toBe('ABCDE-FGHJK');
    expect(text()).toContain(t('account.invitation.until', { date: formatDate(UNTIL) }));
    expect(text()).toContain(t('account.share.channel.whatsapp'));
    await tap(button(t('common.close')));
    // And it stands in the list, with whose turn it is, to be shown again or taken back.
    expect(panel()!.textContent).toContain(t('business.invite.sentNext', { name: 'Rift Haulage', date: formatDate(UNTIL) }));
    await tap(button(t('business.invite.again')));
    expect(document.querySelector('.invited__code')!.textContent).toBe('ABCDE-FGHJK');
    await tap(button(t('common.close')));
    await tap(button(t('business.invite.takeBack')));
    expect(calls[calls.length - 1]).toBe('withdraw cin_1');
    expect(panel()!.querySelector('[data-invite]')).toBeNull();
  });
  it('says for each whose turn it is, in words, by the fleet’s own name once it came; the link is offered only while it still works', async () => {
    const states = ['sent', 'papers', 'checking', 'ready', 'ended'] as const;
    const { client } = server({ items: states.map((state) => invite({ inviteId: `cin_${state}`, state, ...(state === 'sent' || state === 'ended' ? {} : { fleetName: 'Rift Haulage Ltd' }) })) });
    await show(client);
    for (const state of states) {
      const row = panel()!.querySelector(`[data-invite=${state}]`)!;
      const name = state === 'sent' || state === 'ended' ? 'Rift Haulage' : 'Rift Haulage Ltd';
      expect(row.querySelector('.crow__name')!.textContent).toBe(name);
      expect(row.querySelector('.ctag')!.textContent).toBe(t(`business.invite.${state}`));
      expect(row.textContent).toContain(t(`business.invite.${state}Next`, { name, date: formatDate(UNTIL) }));
      expect([state, [...row.querySelectorAll('button')].map((b) => b.textContent)]).toEqual([state, state === 'sent' ? [t('business.invite.again'), t('business.invite.takeBack')] : state === 'ended' ? [t('business.invite.clear')] : []]);
    }
  });
  it('not checked by our staff yet: no form, but why, and the way to its papers', async () => {
    const { client } = server({ mayInvite: false });
    await show(client);
    expect(panel()!.querySelector('form')).toBeNull();
    expect(panel()!.textContent).toContain(t('business.invite.notYet'));
    await tap(button(t('business.invite.toPapers')));
    // 2026-12-29 — the papers are on the Overview; Your details has none, so the button led nowhere.
    expect(went).toEqual(['home']);
  });
  it('a viewer reads what was sent and makes none; with nothing sent, the panel is not there', async () => {
    await show(server().client, 'viewer');
    expect(panel()).toBeNull();
    await act(async () => render(null, host));
    await show(server({ items: [invite()] }).client, 'viewer');
    expect(panel()!.querySelector('form')).toBeNull();
    expect(panel()!.querySelector('[data-invite] button')).toBeNull();
  });
});

describe('a contract that came with its carrier’s link', () => {
  it('stands on top, with whose it is and its number, and one tap accepts it', async () => {
    keepInvitation('contract', CODE);
    held({});
    const { client, calls } = server();
    await show(client);
    const card = host.querySelector('#held')!;
    expect(card.textContent).toContain(t('account.invitation.contract', { from: 'Rift Haulage' }));
    expect(card.textContent).toContain('RH-77');
    await tap(card.querySelector('.cbtn--primary'));
    await settle();
    expect(calls).toEqual([`link ${CODE}`]);
    expect(text()).toContain(t('business.contracts.linked', { fleet: 'Rift Haulage' }));
    expect(host.querySelector('#held')).toBeNull();
    expect(heldInvitation('contract')).toBeNull();
  });
  it('is only shown to somebody who is no owner, and is put away with "Not now"', async () => {
    keepInvitation('contract', CODE);
    held({});
    const { client, calls } = server();
    await show(client, 'staff' as MemberRole);
    const card = host.querySelector('#held')!;
    expect(card.querySelector('.cbtn--primary')).toBeNull();
    expect(card.textContent).toContain(t('business.contracts.offerOwner'));
    await tap(withText(card, 'button', t('account.invitation.later')));
    expect([calls, host.querySelector('#held'), heldInvitation('contract')]).toEqual([[], null, null]);
  });
  it('one that was accepted or taken back since is not shown, and is let go', async () => {
    keepInvitation('contract', CODE);
    await show(server().client);
    expect([host.querySelector('#held'), heldInvitation('contract')]).toEqual([null, null]);
  });
  it('the whole link pasted where the code goes links it as the code does', async () => {
    const { client, calls } = server();
    await show(client);
    const box = host.querySelector('.biz-code') as HTMLInputElement;
    await act(async () => {
      box.value = 'https://seebuyget.com/invitation/?code=ABCDE-FGHJK';
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => void box.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await settle();
    expect(calls).toEqual([`link ${CODE}`]);
  });
});
