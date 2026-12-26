// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgClient } from '../../lib/sbg';
import type { FormStore } from '../../shared/keptForm';
import { practiceRun } from '../../shared/learn/practice-boot';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { BusinessView } from './api';
import { begunForms } from './begunForms';
import './english';
import { SignUpBusiness } from './screens/ChooseScreen';
import { InvoiceEditor } from './screens/LoadPapers';
import { SendForm } from './screens/ParcelsScreen';
import { TradeScreen } from './screens/TradeScreen';

/*
 * 2026-12-26 — THE BUSINESS APP'S LONG FORMS ARE NOT LOST (the owner: "Fix the weaknesses, also for the business app"): an import or an export,
 * a parcel and a load's invoice, begun and not sent, are kept by our server for whoever typed them (begunForms.ts) — nothing of them on
 * the device. Signing a business up, before there is one to keep it for, is kept on the phone as every sign-up is.
 */
vi.mock('../../shared/learn/practice-boot', async (original) => ({ ...(await original<typeof import('../../shared/learn/practice-boot')>()), practiceRun: vi.fn(() => null) }));
vi.mock('../../lib/sbg', async (original) => ({
  ...(await original<typeof import('../../lib/sbg')>()),
  publicRequest: vi.fn(async () => ({ data: { items: [{ code: 'KE', name: 'Kenya' }, { code: 'NL', name: 'Netherlands' }] }, error: null })),
}));

/** Our server, as this person's forms see it: one shelf, whatever computer or phone asks. */
function shelf(): FormStore & { on: Map<string, unknown>; log: string[] } {
  const on = new Map<string, unknown>();
  const log: string[] = [];
  return {
    on,
    log,
    wait: 0,
    read: async (kind) => (log.push(`read ${kind}`), on.get(kind) ?? null),
    keep: (kind, form) => void (log.push(`keep ${kind}`), on.set(kind, form)),
    drop: (kind) => void (log.push(`drop ${kind}`), on.delete(kind)),
  };
}

let host: HTMLElement;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  host = document.createElement('div');
  document.body.append(host);
  window.scrollTo = vi.fn() as never;
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});
const pause = (ms = 20) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));
const close = () => act(async () => render(null, host));
const fill = (el: HTMLInputElement, value: string) =>
  act(async () => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
const field = (label: string) => [...document.body.querySelectorAll('.cfield')].find((x) => x.querySelector('.cfield__label')?.textContent === label)!.querySelector('input') as HTMLInputElement;
const said = () => (document.body.textContent ?? '').includes(t('common.kept.title'));

describe('kept by our server', () => {
  const ask = (answers: Record<string, unknown> = {}) => {
    const calls: Array<[string, string, unknown]> = [];
    const verb = (name: string) => async (path: string, init: { params: { path: { kind: string } }; body?: unknown }) => {
      calls.push([name, path.replace('{kind}', init.params.path.kind), init.body]);
      return { data: answers[name] ?? {} };
    };
    const raw = { GET: verb('GET'), PUT: verb('PUT'), DELETE: verb('DELETE') };
    const request = vi.fn(async (fn: (c: never) => Promise<unknown>) => fn(raw as never));
    return { calls, request, store: () => begunForms({ request } as unknown as SbgClient)! };
  };

  it('read, kept and dropped by its kind; nothing there is nothing', async () => {
    const { calls, store } = ask({ GET: { begun: { form: { what: 'maize' }, at: 'x' } } });
    expect(await store().read('trade')).toEqual({ what: 'maize' });
    store().keep('trade', { what: 'beans' });
    store().drop('trade');
    await pause();
    expect(calls).toEqual([
      ['GET', '/v1/sbg/business/me/begun/trade', undefined],
      ['PUT', '/v1/sbg/business/me/begun/trade', { form: { what: 'beans' } }],
      ['DELETE', '/v1/sbg/business/me/begun/trade', undefined],
    ]);
    expect(await ask().store().read('trade')).toBeNull();
  });

  it('says nothing when it does not work, and is not there in a practice round', async () => {
    const store = begunForms({ request: async () => Promise.reject(new Error('no signal')) } as unknown as SbgClient)!;
    expect(() => store.keep('trade', {})).not.toThrow();
    expect(() => store.drop('trade')).not.toThrow();
    await pause();
    vi.mocked(practiceRun).mockReturnValueOnce({} as never);
    expect(begunForms({} as never)).toBeNull();
  });
});

describe('an import or an export', () => {
  const business = { entityId: 'ent_kudu', name: 'Kudu Traders', country: 'KE', activities: ['shipper'], you: { name: 'Amina', role: 'owner' } } as unknown as BusinessView;
  const nothing = async () => ({ data: { items: [] }, error: null });
  const draw = async (begun: FormStore) => {
    const client = { begun, exports: { list: nothing }, api: { imports: nothing, containerTypes: nothing, sites: async () => ({ data: { sites: [] }, error: null }) } };
    await act(async () => render(<TradeScreen business={business} client={client as never} asked={null} onAsked={() => undefined} />, host));
    await pause();
    await tap(host.querySelector('.biz-plus'));
    await pause();
  };

  it('is there again on another device, said so with one "Start again", which empties it everywhere', async () => {
    const server = shelf();
    await draw(server);
    expect(said()).toBe(false);
    await fill(field(t('business.exports.f.goods')), 'Green coffee');
    await pause();
    await close();
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);

    await draw(server);
    expect(field(t('business.exports.f.goods')).value).toBe('Green coffee');
    expect(said()).toBe(true);
    const again = [...document.body.querySelectorAll('button')].filter((b) => (b.textContent ?? '').trim() === t('business.trade.startAgain'));
    expect(again).toHaveLength(1);
    await tap(again[0]);
    await pause();
    expect(said()).toBe(false);
    expect(server.on.size).toBe(0);
  });

  it('opened and only looked at, nothing is written', async () => {
    const server = shelf();
    await draw(server);
    await pause();
    expect(server.log).toEqual(['read trade']);
  });
});

describe('a parcel', () => {
  const draw = async (server: FormStore, send = vi.fn(async () => ({ data: null, error: { code: 'X', status: 400, title: 'No', detail: 'No room there today.', retryable: false } }) as never)) => {
    const api = { price: async () => ({ data: null, error: null }), send } as never;
    const onCancel = vi.fn();
    await act(async () => render(<SendForm api={api} begun={server} shops={[]} toShops={[]} country="KE" places={[]} collection={null as never} balance={0 as never} onSent={vi.fn()} onCancel={onCancel} />, host));
    await pause();
    return { onCancel };
  };

  it('is there again, and gone when it is left on purpose', async () => {
    const server = shelf();
    await draw(server);
    await fill(field(t('business.parcels.f.reference')), 'PO-7781');
    await pause();
    await close();
    const { onCancel } = await draw(server);
    expect(field(t('business.parcels.f.reference')).value).toBe('PO-7781');
    expect(said()).toBe(true);
    await tap(withText(host, 'button', t('business.parcels.cancel')));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(server.on.size).toBe(0);
  });
});

describe('a load’s invoice', () => {
  const draw = async (server: FormStore, freightId: string) => {
    const client = { begun: server, writeInvoice: vi.fn() };
    await act(async () => render(<InvoiceEditor client={client as never} row={{ freightId, weightKg: 800 } as never} view={{} as never} origin="KE" onCancel={vi.fn()} onSigned={vi.fn()} />, host));
    await pause();
  };

  it('is that load’s and no other’s', async () => {
    const server = shelf();
    await draw(server, 'frt_1');
    const number = () => host.querySelector<HTMLInputElement>('#inv-number')!;
    await fill(number(), 'INV-2026-7');
    await pause();
    await close();
    await draw(server, 'frt_2');
    expect([number().value, said()]).toEqual(['', false]);
    await close();
    await draw(server, 'frt_1');
    expect([number().value, said()]).toEqual(['INV-2026-7', true]);
  });
});

describe('signing a business up', () => {
  const state = { phase: 'choose', phone: '+254712000000', phoneKnown: true, busy: false, error: null, businesses: [], invitations: [], business: null };
  const actions = new Proxy({ readAgreement: async () => ({ data: { needed: false } }), businessClient: () => null } as Record<string, unknown>, { get: (o, k: string) => o[k] ?? vi.fn(async () => undefined) });
  const draw = async (onCancel?: () => void) => {
    await act(async () => render(<SignUpBusiness state={state as never} actions={actions as never} onCancel={onCancel} />, host));
    await pause();
  };
  const name = () => field(t('business.new.name'));

  it('is on this phone, for the person signed in, until it is signed up or left', async () => {
    await draw();
    await fill(name(), 'Kudu Traders Ltd');
    await pause(350);
    expect(Object.keys(localStorage).filter((k) => k.startsWith('sbg-form:business:'))).toHaveLength(1);
    await close();
    const leave = vi.fn();
    await draw(leave);
    expect(name().value).toBe('Kudu Traders Ltd');
    expect(said()).toBe(true);
    await tap(withText(host, 'button', t('common.kept.again')));
    expect([name().value, said()]).toEqual(['', false]);
    expect(Object.keys(localStorage).filter((k) => k.startsWith('sbg-form:'))).toEqual([]);
  });
});
