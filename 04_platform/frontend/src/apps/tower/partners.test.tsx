// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { cash } from '../../shared/money';
import { tap, withText } from '../../shared/taps';
import { pausesSaid, type CarrierAccounts } from './carriers';
import { runTowerApp, standInServer } from './hookHarness';
import { companyTags } from './money';
import { applicationsAnswered, applicationsOpen, provable, reasonReady, type PartnerApplication } from './partners';
import { CarrierWeeksFold } from './screens/CarrierWeeksFold';
import { PartnerApplicationsFold } from './screens/PartnerApplicationsFold';
import { PartnerHoldFold } from './screens/PartnerHoldFold';

/*
 * 2026-12-26 — PARTNERS, KEPT BY OUR STAFF (the owner: "I recommend that staff can put the partner activities on hold", "the weaknesses
 * should be fixed"). Held to here: a hold is put on and lifted by one, never without why, and only by whoever checks papers; the proof of
 * a payment is put on record only where one was denied, with what was seen; and a company that applied is taken on in one tap or told
 * why not, counted for whoever may answer it and nobody else.
 */
const tt = t as never;
let host: HTMLElement;
afterEach(() => {
  if (host) render(null, host);
  document.body.innerHTML = '';
});
const flush = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));
const draw = async (node: ComponentChildren) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => render(node, host));
  await flush();
};
const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
const fieldOf = (label: string) => withText(host, '.cfield__label', label)!.closest('label')!.querySelector('input, textarea') as HTMLInputElement;
const typeInto = async (el: HTMLInputElement, value: string) =>
  act(async () => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
const openFold = async () => {
  const head = host.querySelector('button[aria-expanded="false"], summary');
  if (head) await tap(head);
};
const refusal = { error: { code: 'INVALID_STATE', status: 400, title: 'Refused', detail: 'It is on hold already.', retryable: false } };

describe('a partner on hold', () => {
  const entity = (over: object = {}) => ({ entityId: 'nile', name: 'Nile Couriers', kind: 'partner', status: 'active', ...over }) as never;
  const fold = (over: object = {}, may = true, answer: unknown = { data: {} }) => {
    const api = { holdPartner: vi.fn(async (_id: string, _body: unknown) => answer), liftPartnerHold: vi.fn(async (_id: string, _body: unknown) => answer) };
    const onChanged = vi.fn();
    return { api, onChanged, node: <PartnerHoldFold entity={entity(over)} api={api as never} may={may} by="Amina Otieno" onChanged={onChanged} /> };
  };

  it('put on at once by one, with why — not before the reason says something', async () => {
    const f = fold();
    await draw(f.node);
    if (!button('tower.partnerHold.now')) await openFold();
    expect(button('tower.partnerHold.now')!.disabled).toBe(true);
    await typeInto(fieldOf(t('tower.partnerHold.f.reason')), ' too few ');
    expect(button('tower.partnerHold.now')!.disabled).toBe(true);
    await typeInto(fieldOf(t('tower.partnerHold.f.reason')), ' Two shops say it asked them for money ');
    await tap(button('tower.partnerHold.now'));
    expect(f.api.holdPartner.mock.calls).toEqual([['nile', { reason: 'Two shops say it asked them for money', by: 'Amina Otieno' }]]);
    expect(f.onChanged).toHaveBeenCalledTimes(1);
  });

  it('on hold it opens by itself: since when, by whom, why; let go on by one, what was settled being optional', async () => {
    const held = { hold: { at: '2026-12-26T08:00:00Z', reason: 'Two shops say it asked them for money', by: 'Amina Otieno' } };
    const f = fold(held);
    await draw(f.node);
    for (const said of ['Two shops say it asked them for money', 'Amina Otieno', t('tower.partnerHold.what')]) expect(host.textContent).toContain(said);
    expect(button('tower.partnerHold.now')).toBeUndefined();
    await tap(button('tower.partnerHold.lift'));
    expect(f.api.liftPartnerHold.mock.calls).toEqual([['nile', { by: 'Amina Otieno' }]]);
  });

  it('whoever does not check papers reads it and has no button; a draft has nothing to hold', async () => {
    const f = fold({}, false);
    await draw(f.node);
    await openFold();
    expect(host.textContent).toContain(t('tower.partnerHold.vetting'));
    expect(host.querySelector('.cbtn--danger, textarea')).toBeNull();
    render(null, host);
    await draw(fold({ status: 'draft' }).node);
    expect(host.textContent).toBe('');
  });

  it('refused: said, and the record is not read again as if it had worked', async () => {
    const f = fold({}, true, refusal);
    await draw(f.node);
    if (!button('tower.partnerHold.now')) await openFold();
    await typeInto(fieldOf(t('tower.partnerHold.f.reason')), 'Two shops say it asked them for money');
    await tap(button('tower.partnerHold.now'));
    expect(host.querySelector('.cerr')).not.toBeNull();
    expect(f.onChanged).not.toHaveBeenCalled();
  });

  it('is a tag beside the company in the list, and each reason a carrier sells nothing new reads in words', () => {
    expect(companyTags({ kind: 'partner', status: 'active', warnings: [], hold: { at: 'x', reason: 'y' } } as never).map((x) => x.key)).toContain('tower.companies.onHold');
    expect(companyTags({ kind: 'partner', status: 'active', warnings: [] } as never).map((x) => x.key)).not.toContain('tower.companies.onHold');
    expect(pausesSaid(['hold', 'denied'], tt)).toBe(`${t('tower.sells.pause.hold')} ${t('tower.sells.pause.denied')}`);
  });

  it('stands on the company’s own record for our staff, for partners only', () => {
    const screen = readFileSync(join('src', 'apps/tower/screens/CompanyRecordScreen.tsx'), 'utf8');
    expect(screen).toContain("view.entity.kind === 'partner' && reader === 'operator' && client ? (\n            <PartnerHoldFold".replace('\n', screen.includes('\r\n') ? '\r\n' : '\n'));
  });
});

describe('the proof of a payment', () => {
  const pay = (over: object = {}) => ({ settlementId: 's1', state: 'not_received', from: 'carrier', amount: 600, currency: 'UGX', reference: 'MM-5', ...over }) as never;

  it('only a carrier’s own payment that was denied, or said a third time and unanswered', () => {
    expect([provable(pay()), provable(pay({ state: 'said', again: 2 })), provable(pay({ state: 'said', again: 1 })), provable(pay({ state: 'received' })), provable(pay({ from: 'shop' })), provable(null)]).toEqual([true, true, false, false, false, false]);
    expect([reasonReady('          x'), reasonReady('ten letters')]).toEqual([false, true]);
  });

  const sum = (over = {}) => ({ amount: 0, steps: 0, earned: 0, cash: 0, ...over });
  const accounts = (open?: unknown): CarrierAccounts =>
    ({ currency: 'UGX', payDays: 7, toPay: 0, toPayHands: 0, cashOut: 0, overdue: 0, overdueHands: 0, history: [], hands: [{ carrierEntityId: 'nile', carrierName: 'Nile Couriers', payeeId: 'did:driver', payeeKind: 'driver', name: 'Okello', currency: 'UGX', due: sum(), running: sum(), ...(open ? { open } : {}) }] }) as never;
  const api = (answer: unknown = { data: {} }) => ({
    carrierPermit: vi.fn(async () => ({ data: { entityId: 'nile', state: 'given', sells: false, pauses: ['denied'], missing: [], possible: true } })),
    carrierAccounts: vi.fn(async () => ({ data: accounts(pay()) })),
    carrierFees: vi.fn(async () => ({ data: { currency: 'UGX', feePct: 8, counting: 0, parcels: 0, waiting: 0, unpaid: 0, invoices: [] } })),
    carrierPaymentProven: vi.fn(async (_id: string, _s: string, _body: unknown) => answer),
  });

  it('put on record with what was seen, and the weeks are read again', async () => {
    const a = api();
    await draw(<CarrierWeeksFold entityId="nile" api={a as never} />);
    await flush();
    const saw = t('tower.sells.proof.saw', { name: 'Okello', amount: cash(600, 'UGX'), reference: 'MM-5' });
    expect(button('tower.sells.proof.keep')!.disabled).toBe(true);
    await typeInto(fieldOf(saw), 'Its bank statement of 21 December');
    await tap(button('tower.sells.proof.keep'));
    expect(a.carrierPaymentProven.mock.calls.map((c) => [c[0], c[1], (c[2] as { reason: string }).reason])).toEqual([['nile', 's1', 'Its bank statement of 21 December']]);
    expect(a.carrierAccounts).toHaveBeenCalledTimes(2);
  });

  it('refused: said, with what was typed still there', async () => {
    const a = api(refusal);
    await draw(<CarrierWeeksFold entityId="nile" api={a as never} />);
    await flush();
    const saw = t('tower.sells.proof.saw', { name: 'Okello', amount: cash(600, 'UGX'), reference: 'MM-5' });
    await typeInto(fieldOf(saw), 'Its bank statement of 21 December');
    await tap(button('tower.sells.proof.keep'));
    expect(host.querySelector('.cerr')).not.toBeNull();
    expect(a.carrierAccounts).toHaveBeenCalledTimes(1);
    expect(fieldOf(saw).value).toBe('Its bank statement of 21 December');
  });
});

describe('companies that applied', () => {
  const one = (over: Partial<PartnerApplication> = {}): PartnerApplication => ({ reference: 'SBG-APP-1', company: 'Nile Couriers', country: 'UG', contact: 'Grace A.', email: 'grace@nile.example', phone: '+256 700 000001', about: 'Two vans between Kampala and Jinja.', at: '2026-12-25T08:00:00Z', state: 'open', ...over });
  const list = (...items: PartnerApplication[]) => ({ items, keptDays: 180 });

  it('those that wait first, the longest waiting on top; then those answered, the last one first', () => {
    const all = list(one({ reference: 'b', at: '2026-12-26T08:00:00Z' }), one({ reference: 'a' }), one({ reference: 'c', state: 'not_now', decidedAt: '2026-12-20T08:00:00Z' }), one({ reference: 'd', state: 'taken_on', decidedAt: '2026-12-22T08:00:00Z' }));
    expect(applicationsOpen(all).map((a) => a.reference)).toEqual(['a', 'b']);
    expect(applicationsAnswered(all).map((a) => a.reference)).toEqual(['d', 'c']);
    expect(applicationsOpen(null)).toEqual([]);
  });

  const fold = (items: PartnerApplication[], may = true, answer: unknown = { data: {} }) => {
    const api = { decidePartnerApplication: vi.fn(async (_r: string, _b: unknown) => answer) };
    const onChanged = vi.fn();
    const onCompany = vi.fn();
    return { api, onChanged, onCompany, node: <PartnerApplicationsFold list={list(...items)} api={api as never} may={may} by="Amina Otieno" onChanged={onChanged} onCompany={onCompany} /> };
  };

  it('the first that waits is open: what it does, whom to call; gone on with in one tap', async () => {
    const f = fold([one()]);
    await draw(f.node);
    for (const said of ['Two vans between Kampala and Jinja.', 'Grace A.', 'Uganda', t('tower.applied.takeOnHint')]) expect(host.textContent).toContain(said);
    expect([...host.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['tel:+256700000001', 'mailto:grace@nile.example']);
    await tap(button('tower.applied.takeOn'));
    expect(f.api.decidePartnerApplication.mock.calls).toEqual([['SBG-APP-1', { takeOn: true, by: 'Amina Otieno' }]]);
    expect(f.onChanged).toHaveBeenCalledTimes(1);
  });

  it('not now only with why, in words the company reads', async () => {
    const f = fold([one()]);
    await draw(f.node);
    await tap(button('tower.applied.notNow'));
    expect(button('tower.applied.sendNo')!.disabled).toBe(true);
    await typeInto(fieldOf(t('tower.applied.f.why')), 'We have a partner in Uganda already');
    await tap(button('tower.applied.sendNo'));
    expect(f.api.decidePartnerApplication.mock.calls).toEqual([['SBG-APP-1', { takeOn: false, note: 'We have a partner in Uganda already', by: 'Amina Otieno' }]]);
  });

  it('answered: no button to answer it again, and the company it became one tap away', async () => {
    const f = fold([one({ state: 'taken_on', decidedAt: '2026-12-26T09:00:00Z', decidedBy: 'Brian K.', entityId: 'nile-couriers' })]);
    await draw(f.node);
    await openFold();
    if (!button('tower.applied.record')) await tap(host.querySelector('tbody tr button, tbody tr'));
    expect(host.textContent).toContain('Brian K.');
    expect(button('tower.applied.takeOn')).toBeUndefined();
    await tap(button('tower.applied.record'));
    expect(f.onCompany).toHaveBeenCalledWith('nile-couriers');
  });

  it('whoever may not make a company reads it, and is told who answers; none at all is no fold', async () => {
    await draw(fold([one()], false).node);
    expect(host.textContent).toContain(t('tower.applied.adminOnly'));
    expect(button('tower.applied.takeOn')).toBeUndefined();
    render(null, host);
    await draw(fold([]).node);
    expect(host.textContent).toBe('');
  });

  it('counted beside The companies for whoever may answer, read at the start for them only, and again once one is answered', async () => {
    const answers = () => ({ partnerApplications: { data: list(one(), one({ reference: 'x', state: 'not_now' })) } });
    const server = standInServer(answers());
    const app = await runTowerApp(server, { roles: ['admin'] });
    expect(server.called('partnerApplications')).toHaveLength(1);
    expect(applicationsOpen(app.state.partnerApplications)).toHaveLength(1);
    const read = server.called('entities').length;
    await app.act((a) => a.applicationsChanged(true));
    expect(server.called('partnerApplications')).toHaveLength(2);
    // One gone on with is a company now: the list of companies is read again with it.
    expect(server.called('entities').length).toBe(read + 1);
    await app.stop();
    const other = standInServer(answers());
    const reader = await runTowerApp(other, { roles: ['support'] });
    expect(other.called('partnerApplications')).toEqual([]);
    await reader.stop();
    expect(readFileSync(join('src', 'apps/tower/app.tsx'), 'utf8')).toContain("isOperator && holds(staffRoles, 'admin') ? { companies: applicationsOpen(state.partnerApplications).length || null } : {}");
  });
});

it('the hold’s inside draws with nothing typed', () => {
  expect(renderToString(<PartnerHoldFold entity={{ entityId: 'n', name: 'N', status: 'active' } as never} api={{} as never} may onChanged={() => undefined} />)).toContain(t('tower.partnerHold.title'));
});
