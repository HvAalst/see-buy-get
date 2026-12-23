// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import './agent/english';
import './mdp/english';
import './vendor/english';
import './driver/english';
import './business/english';
import { t } from '../shared/i18n';
import { tap, withText } from '../shared/taps';
import { Papers } from './agent/screens/HomeScreen';
import { ParcelsScreen } from './business/screens/ParcelsScreen';
import { StartShiftSheet } from './driver/screens/StartShiftSheet';
import { HubPapers } from './mdp/screens/HomeScreen';
import { TopUpSheet } from './vendor/screens/OrdersScreen';

/*
 * 2026-12-23 — INVOICE DETAILS FIRST, WHERE EACH APP STARTS PAID WORK OR PAYS IN (shared/InvoiceDetailsFirst.tsx is held in its own test):
 * a courier's start sheet, never a fleet's driver's; a shop's and a hub's papers sheet; the Store app's top-up asks the address in the
 * sheet and hands it on; the Business app takes an owner to its details and tells anybody else whose it is.
 */
type Ask = { path: string; params?: unknown };
function aServer(answers: Record<string, () => { data?: unknown; error?: unknown }>) {
  const asked: Ask[] = [];
  const answer = async (path: string, o?: { params?: unknown }) => {
    asked.push({ path, params: o?.params });
    const key = Object.keys(answers).find((k) => path.includes(k));
    return key ? answers[key]() : { error: { code: 'NETWORK', status: 0, detail: '' } };
  };
  const client = { GET: answer, POST: answer };
  return { asked, sbg: { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never };
}
const lacking = { data: { on: true, invoices: [], details: { name: 'X', editable: true, missing: ['address', 'vat_number'], needed: true } } };
const complete = { data: { on: true, invoices: [], details: { name: 'X', editable: true, missing: [], needed: false } } };

describe('invoice details first, in each app', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });
  const mount = async (node: preact.ComponentChildren) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(node, host));
  };
  const form = () => document.querySelector('[data-details-first] form');
  const save = async () => act(async () => void form()!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  const type = (sel: string, value: string) =>
    act(async () => {
      const el = document.querySelector<HTMLInputElement>(sel)!;
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });

  const driverState = (over: Record<string, unknown> = {}) => ({ driver: { did: 'did:glos:courier', ...over }, vehicles: [{ vehicleId: 'veh_1', plate: 'NL-01-AB', vehicleClass: 'van', capacityKg: 900, busy: false }], legs: [], trips: [], form: { vehicleQr: '', vehicleCheck: '' }, vehicle: null, busy: null }) as never;

  it('a courier: asked before the steps; saved, the steps begin', async () => {
    const { asked, sbg } = aServer({ '/details': () => ({ data: complete.data.details }), 'self-billing': () => lacking });
    await mount(<StartShiftSheet open onClose={() => undefined} state={driverState()} actions={{} as never} sbg={sbg} />);
    expect(asked[0].params).toEqual({ path: { kind: 'courier', id: 'did:glos:courier' } });
    expect(form()).not.toBeNull();
    expect(document.querySelector('[data-start-steps]')).toBeNull();
    await save();
    expect(form()).toBeNull();
    expect(document.querySelector('[data-step="vehicle"]')).not.toBeNull();
  });

  it('a fleet’s driver is never asked: it is the fleet that is paid', async () => {
    const { asked, sbg } = aServer({ 'self-billing': () => lacking });
    await mount(<StartShiftSheet open onClose={() => undefined} state={driverState({ managerDid: 'did:glos:fleet' })} actions={{} as never} sbg={sbg} />);
    expect(asked).toEqual([]);
    expect(document.querySelector('[data-start-steps]')).not.toBeNull();
  });

  it('refused at the start for it (not read before): asked then, the vehicle and the step kept, the old refusal not said again', async () => {
    let view: { data?: unknown; error?: unknown } = { error: { code: 'NETWORK', status: 0, detail: '' } };
    const { sbg } = aServer({ '/details': () => ({ data: complete.data.details }), 'self-billing': () => view });
    const refusal = { code: 'INVOICE_DETAILS_NEEDED', status: 409, detail: 'Fill in what your invoices carry first. Still missing: address.' };
    const startShift = vi.fn(async (): Promise<unknown> => refusal);
    await mount(<StartShiftSheet open onClose={() => undefined} state={driverState()} actions={{ startShift } as never} sbg={sbg} />);
    await tap([...document.querySelectorAll('button.row')].find((b) => b.textContent?.includes('NL-01-AB')));
    await tap(withText(document, 'button', t('common.next')));
    await tap(withText(document, 'button', t('common.next')));
    await type('#shift-pin', '135790'.slice(0, document.querySelector<HTMLInputElement>('#shift-pin')!.maxLength));
    view = lacking;
    await tap(withText(document, 'button', t('driver.home.startShift')));
    expect(startShift).toHaveBeenCalledTimes(1);
    expect(form()).not.toBeNull();
    await save();
    expect(document.querySelector('[data-step="start"]')).not.toBeNull();
    expect(document.body.textContent).not.toContain(refusal.detail);
  });

  it('a shop and a hub: the papers sheet asks them first, then the papers', async () => {
    const actions = { unsentPapers: async () => ({}), uploadPaper: async () => 'm', sendPapers: async () => true } as never;
    for (const [node, kind, id, send, submit] of [
      [(sbg: never) => <Papers state={{ agent: { did: 'did:glos:shop', status: 'DRAFT', country: 'NL' }, busy: null, error: null } as never} actions={actions} onSetUp={() => undefined} sbg={sbg} />, 'shop', 'did:glos:shop', t('agent.papers.send'), t('agent.papers.submit')],
      [(sbg: never) => <HubPapers state={{ hub: { mdpId: 'mdp_1', did: 'did:glos:hub', country: 'NL' }, staff: null, busy: null, error: null } as never} actions={actions} sbg={sbg} />, 'hub', 'mdp_1', t('mdp.papers.send'), t('mdp.papers.submit')],
    ] as const) {
      const { asked, sbg } = aServer({ '/details': () => ({ data: complete.data.details }), 'self-billing': () => lacking });
      await mount(node(sbg));
      expect(asked[0].params).toEqual({ path: { kind, id } });
      await tap(withText(document, 'button', send));
      expect(form()).not.toBeNull();
      expect(withText(document, 'button', submit)).toBeUndefined();
      await save();
      expect(withText(document, 'button', submit)).not.toBeUndefined();
      await act(async () => render(null, host));
      host.remove();
      document.body.innerHTML = '';
    }
  });

  it('a store: its address in the top-up sheet, once, and handed on with the payment; not asked where there is one', async () => {
    const topUp = vi.fn(async () => undefined);
    const state = (needs: boolean) => ({ vendor: { currency: 'EUR' }, funding: null, topUpTerms: null, topUpNeedsPhone: false, topUpNeedsAddress: needs, busy: null }) as never;
    await mount(<TopUpSheet open onClose={() => undefined} state={state(true)} actions={{ topUp } as never} />);
    expect(document.body.textContent).toContain(t('vendor.topup.addressHint'));
    const pay = () => [...document.querySelectorAll('button')].find((b) => /EUR|€/.test(b.textContent ?? ''))!;
    expect(pay().disabled).toBe(true);
    await type('#vtopup-address', '  Oudegracht 10, Utrecht ');
    expect(pay().disabled).toBe(false);
    await tap(pay());
    expect(topUp).toHaveBeenCalledWith(100, undefined, 'Oudegracht 10, Utrecht');
    await act(async () => render(<TopUpSheet open onClose={() => undefined} state={state(false)} actions={{ topUp } as never} />, host));
    expect(document.querySelector('#vtopup-address')).toBeNull();
    await tap(pay());
    expect(topUp).toHaveBeenLastCalledWith(100, undefined, undefined);
    // Kept with the store before the payment is asked for, so a payment refused after it asks it no more.
    const hook = readFileSync('src/apps/vendor/useVendorApp.ts', 'utf8');
    expect(hook.indexOf('client.api.update(creds.vendorId, { address })')).toBeGreaterThan(0);
    expect(hook.indexOf('client.api.update(creds.vendorId, { address })')).toBeLessThan(hook.indexOf('client.api.topUp(creds.vendorId, amount, phone)'));
  });

  it('a business: an owner is taken to its details, anybody else is told whose it is, and nobody is offered the top-up', async () => {
    const account = { open: true, canOpen: true, balance: 0, company: { name: 'SeeBuyGet Nederland', currency: 'EUR' }, sent: 0, unpaid: 0, moving: 0 };
    const at = async (role: string, addressNeeded: boolean) => {
      const { sbg } = aServer({ 'parcels/account': () => ({ data: { ...account, ...(addressNeeded ? { addressNeeded } : {}) } }) });
      const onGo = vi.fn();
      await mount(<ParcelsScreen business={{ entityId: 'ent_biz', name: 'Bakkerij', country: 'NL', activities: ['shipper'], you: { role } } as never} client={{ client: { sbg }, api: {} } as never} onGo={onGo} />);
      return onGo;
    };
    const clear = async () => {
      await act(async () => render(null, host));
      host.remove();
    };
    const onGo = await at('owner', true);
    expect(host.textContent).toContain(t('business.parcels.addressFirst'));
    expect(withText(host, 'button', t('business.parcels.topUp'))).toBeUndefined();
    await tap(withText(host, 'button', t('business.parcels.addressGo')));
    expect(onGo).toHaveBeenCalledWith('details');
    await clear();
    await at('finance', true);
    expect(host.textContent).toContain(t('business.parcels.addressOwner'));
    expect(withText(host, 'button', t('business.parcels.addressGo'))).toBeUndefined();
    expect(withText(host, 'button', t('business.parcels.topUp'))).toBeUndefined();
    await clear();
    await at('owner', false);
    expect(withText(host, 'button', t('business.parcels.topUp'))).not.toBeUndefined();
    expect(host.textContent).not.toContain(t('business.parcels.addressFirst'));
  });

  it('the fleet’s first screen says it, above the rest', () => {
    const src = readFileSync('src/apps/fleet/screens/DashboardScreen.tsx', 'utf8');
    expect(src.indexOf('<FleetDetailsFirst sbg={sbg ?? null} did={state.manager?.did} />')).toBeGreaterThan(0);
    expect(src.indexOf('<FleetDetailsFirst')).toBeLessThan(src.indexOf('<div class="tiles'));
  });
});
