// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { tap, withText } from '../../../shared/taps';
import { DepotsScreen, type DepotRegister, type DepotRow } from './DepotsScreen';
import type { GateMove, StockLine } from './YardGate';
import type { Arrival } from './YardArrivals';

/*
 * 2026-12-02 — A PROFESSIONAL YARD, part 1, TAPPED THROUGH (the owner: "professionalise the yard"). The yard gates a box
 * in with its type, line and state; sees it in its stock by type; gates it out with who took it; and reads its gate
 * book. A visitor opening the yard sees the counts by type and never a container number.
 */
const YARD = 'ent_yard';
const STOCK: StockLine[] = [{ typeCode: '45G1', typeLabel: '40ft, 2.896 m — general purpose (passive vents)', line: 'Maersk', sound: 2, damaged: 1, repair: 0, unstated: 0 }];
const MOVE: GateMove = {
  id: 'gm_1',
  dir: 'in',
  containerNo: 'CSQU3054383',
  at: '2026-12-01T08:15:00.000Z',
  by: 'Gate',
  typeCode: '45G1',
  line: 'Maersk',
  condition: 'sound',
  truckPlate: 'KCA 123X',
  party: 'Kilindini Hauliers',
  photoRefs: [],
};
const register = (over: Partial<DepotRegister> = {}): DepotRegister => ({
  entityId: YARD,
  placeLabel: 'Athi River empty yard',
  country: 'KE',
  closed: false,
  said: [],
  derived: [],
  inbound: [],
  inBoth: 0,
  basis: 'Two sources, kept apart.',
  status: 'stated',
  visits: [],
  stock: [],
  gate: [],
  ...over,
});
const row = (over: Partial<DepotRow> = {}): DepotRow => ({
  entityId: YARD,
  placeLabel: 'Athi River empty yard',
  country: 'KE',
  saidAt: '2026-11-20T08:00:00.000Z',
  saidBy: 'Amina',
  saidCount: 3,
  derivedCount: 0,
  inboundCount: 0,
  basis: 'Two sources, kept apart.',
  status: 'stated',
  visits: [],
  ...over,
});
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const type = async (el: Element | null, value: string, event = 'input') => {
  await act(async () => {
    (el as HTMLInputElement).value = value;
    el!.dispatchEvent(new Event(event, { bubbles: true }));
  });
};

/** Choose from one of the console's pickers: open it, tap the row with this name. */
const pick = async (holder: Element | null, name: string) => {
  await tap(holder!.querySelector('.cselect__btn'));
  await tap([...document.querySelectorAll('button.crow')].find((b) => b.querySelector('.crow__name')?.textContent === name));
};

function standIn(over: Record<string, unknown>) {
  const api = {
    countryCatalogue: async () => ({ data: { items: [{ code: 'KE', name: 'Kenya' }] } }),
    findDepots: async () => ({ data: { items: [row()] } }),
    depotRegister: async () => ({ data: register() }),
    contactCard: async () => ({ error: { title: 'Not found' } }),
    containerTypes: async () => ({ data: { items: [{ code: '45G1', label: '40ft high cube' }, { code: '22G1', label: '20ft' }] } }),
    yardArrivals: async () => ({ data: { items: [] } }),
    myArrivals: async () => ({ data: { items: [] } }),
    depotGateBook: async () => ({ data: { month: '2026-12', months: ['2026-12'], moves: [] } }),
    uploadMedia: vi.fn(),
    ...over,
  };
  return { api, client: () => ({ api }) };
}

describe('a yard’s gate and its stock by type', () => {
  let host: HTMLElement;
  const mount = async (who: { name: string; entityId?: string }, api: ReturnType<typeof standIn>) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<DepotsScreen state={{ who: { mode: who.entityId ? 'company' : 'operator', ...who } }} actions={{ client: api.client as never }} />, host);
    });
    await settle();
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });

  it('the yard gates a box in: nothing is sent before a state is said, then the type, line, state and truck go as typed', async () => {
    let held = register();
    const depotGate = vi.fn(async (_id: string, _dir: string, body: Record<string, unknown>) => {
      held = register({ said: [{ containerNo: String(body.containerNo), typeCode: '45G1', typeLabel: '40ft high cube', line: 'Maersk', condition: 'sound', at: '2026-12-01T08:15:00.000Z', by: 'Amina' }], stock: STOCK, gate: [MOVE] });
      return { data: held };
    });
    const api = standIn({ depotRegister: async () => ({ data: held }), depotGate });
    await mount({ name: 'Amina', entityId: YARD }, api);
    expect(document.querySelector('[data-gate-book]')?.textContent).toContain(t('tower.depots.gateBookNone'));

    await tap(withText(document, 'button.cdo .cdo__t', t('tower.depots.gateIn'))?.closest('button'));
    const form = document.querySelector('.sheet [data-gate-form="in"]')!;
    await type(form.querySelector('[data-gate="containerNo"]'), 'csqu3054383');
    const save = form.querySelector('[data-gate-save]') as HTMLButtonElement;
    // No state said: the button does nothing.
    expect(save.disabled).toBe(true);
    await tap(save);
    expect(depotGate).not.toHaveBeenCalled();

    await pick(form.querySelector('[data-gate="typeCode"]'), '45G1');
    await type(form.querySelector('[data-gate="line"]'), ' Maersk ');
    await type(form.querySelector('[data-gate="truckPlate"]'), 'KCA 123X');
    await type(form.querySelector('[data-gate="party"]'), 'Kilindini Hauliers');
    await tap(form.querySelector('[data-condition="sound"]'));
    await tap(document.querySelector('.sheet [data-gate-save]'));
    await settle();
    expect(depotGate).toHaveBeenCalledTimes(1);
    expect(depotGate).toHaveBeenCalledWith(YARD, 'in', { containerNo: 'CSQU3054383', typeCode: '45G1', line: 'Maersk', condition: 'sound', truckPlate: 'KCA 123X', party: 'Kilindini Hauliers', by: 'Amina' });

    // The sheet closed; the box stands in the list with its type and state, the stock counts it, the book has the move.
    expect(document.querySelector('.sheet [data-gate-form]')).toBeNull();
    const box = document.querySelector('[data-yard-box="CSQU3054383"]')!;
    expect(box.textContent).toContain('45G1');
    expect(box.textContent).toContain('Maersk');
    expect(box.textContent).toContain(t('tower.depots.cond.sound'));
    const stock = document.querySelector('[data-yard-stock]')!;
    expect(stock.textContent).toContain(t('tower.depots.stock.sound', { n: 2 }));
    expect(stock.textContent).toContain(t('tower.depots.stock.damaged', { n: 1 }));
    expect(stock.textContent).not.toContain(t('tower.depots.stock.repair', { n: 0 }));
    const book = document.querySelector('[data-gate-book] [data-gate-move="in"]')!;
    expect(book.textContent).toContain('CSQU3054383');
    expect(book.textContent).toContain(t('tower.depots.gateTruck', { plate: 'KCA 123X' }));
    expect(book.textContent).toContain(t('tower.depots.gateFrom', { party: 'Kilindini Hauliers' }));
  });

  it('a refusal at the gate is shown in the server’s own words, in the sheet, and the sheet stays', async () => {
    // A refusal as the client gives it: the server's code and status with its sentence (2026-12-08: said through refusalSentence).
    const depotGate = vi.fn(async () => ({ error: { code: 'CONFLICT', status: 409, title: 'Conflict', detail: 'CSQU3054383 is already listed as standing in this yard', retryable: false } }));
    await mount({ name: 'Amina', entityId: YARD }, standIn({ depotGate }));
    await tap(withText(document, 'button.cdo .cdo__t', t('tower.depots.gateIn'))?.closest('button'));
    const form = document.querySelector('.sheet [data-gate-form="in"]')!;
    await type(form.querySelector('[data-gate="containerNo"]'), 'CSQU3054383');
    await tap(form.querySelector('[data-condition="damaged"]'));
    await tap(form.querySelector('[data-gate-save]'));
    await settle();
    const still = document.querySelector('.sheet [data-gate-form="in"]')!;
    expect(still.textContent).toContain('CSQU3054383 is already listed as standing in this yard');
  });

  it('gate out asks only the gate’s own facts for the box tapped, and a correction is not a move through the gate', async () => {
    const said = [{ containerNo: 'CSQU3054383', typeCode: '45G1', line: 'Maersk', condition: 'sound' as const, position: 'C-12', at: '2026-12-01T08:15:00.000Z', by: 'Amina' }];
    const depotGate = vi.fn(async () => ({ data: register() }));
    const depotBoxHere = vi.fn(async () => ({ data: register({ said }) }));
    const api = standIn({ depotRegister: async () => ({ data: register({ said, gate: [MOVE] }) }), depotGate, depotBoxHere });
    await mount({ name: 'Amina', entityId: YARD }, api);

    await tap(document.querySelector('[data-yard-box="CSQU3054383"] [data-box-out]'));
    const out = document.querySelector('.sheet [data-gate-form="out"]')!;
    // What the box is travels from its entry: no type, line or position is asked again.
    expect(out.querySelector('[data-gate="typeCode"]')).toBeNull();
    expect(out.querySelector('[data-gate="line"]')).toBeNull();
    expect(out.textContent).toContain('CSQU3054383');
    await type(out.querySelector('[data-gate="party"]'), 'Rift Valley Hauliers');
    await tap(out.querySelector('[data-condition="damaged"]'));
    await tap(out.querySelector('[data-gate-save]'));
    await settle();
    expect(depotGate).toHaveBeenCalledWith(YARD, 'out', { containerNo: 'CSQU3054383', condition: 'damaged', party: 'Rift Valley Hauliers', by: 'Amina' });
    expect(document.querySelector('.sheet [data-gate-form]')).toBeNull();

    await tap(document.querySelector('[data-yard-box="CSQU3054383"] [data-box-fix]'));
    const fix = document.querySelector('.sheet [data-yard-fix]')!;
    await tap(fix.querySelector('[data-condition="repair"]'));
    await tap(fix.querySelector('[data-fix-save]'));
    await settle();
    expect(depotBoxHere).toHaveBeenCalledWith(YARD, { containerNo: 'CSQU3054383', position: 'C-12', condition: 'repair', by: 'Amina' });
    expect(depotGate).toHaveBeenCalledTimes(1);
  });

  it('a visitor sees what the yard holds by type and state — counts, and never a container number — and can ask for a type', async () => {
    const findDepots = vi.fn(async () => ({ data: { items: [row({ stock: STOCK, profile: { lines: ['Maersk', 'MSC'], services: ['repair'], lifting: [], trade: ['sells'] } })] } }));
    await mount({ name: 'Juma', entityId: 'ent_haulier' }, standIn({ depotRegister: async () => ({ error: { title: 'Not found' } }), findDepots }));
    await pick(document.querySelector('[data-find-type]'), '45G1');
    await settle();
    expect(findDepots).toHaveBeenLastCalledWith(undefined, undefined, '45G1', undefined, undefined);
    await pick(document.querySelector('[data-find-service]'), t('tower.depots.svc.repair'));
    await settle();
    expect(findDepots).toHaveBeenLastCalledWith(undefined, undefined, '45G1', undefined, 'repair');

    await tap(withText(document, 'button.ctbl__pick','Athi River empty yard')?.closest('button'));
    await settle();
    const stock = document.querySelector('.sheet [data-yard-stock]')!;
    expect(stock.textContent).toContain('45G1');
    expect(stock.textContent).toContain('Maersk');
    expect(stock.textContent).toContain(t('tower.depots.stock.sound', { n: 2 }));
    expect(document.querySelector('.sheet')?.textContent).not.toMatch(/[A-Z]{4}\d{7}/);
    // What the yard says it offers, and nothing for a kind it said nothing about.
    const offers = document.querySelector('.sheet [data-yard-offers]')!;
    expect(offers.textContent).toContain('Maersk, MSC');
    expect(offers.textContent).toContain(t('tower.depots.svc.repair'));
    expect(offers.textContent).toContain(t('tower.depots.trade.sells'));
    expect(offers.textContent).not.toContain(t('tower.depots.o.lifting'));
    // The gate and its book are the yard's own: a visitor is shown neither.
    expect(document.querySelector('[data-gate-book]')).toBeNull();
    expect(document.querySelector('[data-box-out]')).toBeNull();
  });

  /*
   * 2026-12-08 — the staff-names sweep, yards: the server hands the yard no name of staff and anybody else no person's name at
   * all. Where staff stood in, the yard reads "SeeBuyGet staff" in its own language; its own people stay named.
   */
  it('the yard reads its own people by name, and "SeeBuyGet staff" where staff said a box or moved one through the gate', async () => {
    const said = [
      { containerNo: 'CSQU3054383', at: '2026-12-01T08:15:00.000Z', by: 'Gate' },
      { containerNo: 'TGHU7654320', at: '2026-12-01T09:00:00.000Z', byStaff: true },
    ];
    const gate: GateMove[] = [{ ...MOVE, id: 'gm_2', containerNo: 'TGHU7654320', by: undefined, byStaff: true }, MOVE];
    await mount({ name: 'Gate', entityId: YARD }, standIn({ depotRegister: async () => ({ data: register({ said, gate }) }) }));
    const staffBox = document.querySelector('[data-yard-box="TGHU7654320"]')!;
    expect(staffBox.textContent).toContain(t('tower.depots.saidBy', { by: t('common.seeBuyGetStaff'), d: '2026-12-01' }));
    expect(document.querySelector('[data-yard-box="CSQU3054383"]')!.textContent).toContain(t('tower.depots.saidBy', { by: 'Gate', d: '2026-12-01' }));
    const moves = [...document.querySelectorAll('[data-gate-book] [data-gate-move]')].map((m) => m.textContent ?? '');
    expect(moves[0]).toContain(t('tower.depots.gateLine', { d: '2026-12-01 08:15', by: t('common.seeBuyGetStaff') }));
    expect(moves[1]).toContain(t('tower.depots.gateLine', { d: '2026-12-01 08:15', by: 'Gate' }));
    expect(document.body.textContent).not.toContain('undefined');
  });

  it('another company opening a yard reads who listed it by side — "SeeBuyGet staff", or the yard itself — and never a person', async () => {
    const findDepots = async () => ({ data: { items: [row({ saidBy: undefined, saidByStaff: true }), row({ entityId: 'ent_other', placeLabel: 'Mombasa Road Yard', saidBy: undefined })] } });
    await mount({ name: 'Juma', entityId: 'ent_haulier' }, standIn({ depotRegister: async () => ({ error: { title: 'Not found' } }), findDepots }));
    await tap(withText(document, 'button.ctbl__pick','Athi River empty yard')?.closest('button'));
    await settle();
    expect(document.querySelector('.sheet')?.textContent).toContain(t('tower.depots.rowSaidBy', { by: t('common.seeBuyGetStaff'), d: '2026-11-20' }));
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
    await mount({ name: 'Juma', entityId: 'ent_haulier' }, standIn({ depotRegister: async () => ({ error: { title: 'Not found' } }), findDepots }));
    await tap(withText(document, 'button.ctbl__pick','Mombasa Road Yard')?.closest('button'));
    await settle();
    expect(document.querySelector('.sheet')?.textContent).toContain(t('tower.depots.rowSaidBy', { by: 'Mombasa Road Yard', d: '2026-11-20' }));
    expect(document.querySelector('.sheet')?.textContent).not.toContain('undefined');
  });

  it('the yard says what it offers: choices turn on and off, the lines are split at the commas, and the whole profile is sent', async () => {
    let held = register({ profile: { lines: ['Maersk'], services: ['repair'], lifting: [], trade: [] } });
    const depotProfile = vi.fn(async (_id: string, body: { lines: string[]; services: string[]; lifting: string[]; trade: string[] }) => {
      held = register({ profile: body });
      return { data: held };
    });
    await mount({ name: 'Amina', entityId: YARD }, standIn({ depotRegister: async () => ({ data: held }), depotProfile }));
    expect(document.querySelector('[data-yard-offers]')?.textContent).toContain(t('tower.depots.svc.repair'));

    await tap(withText(document, 'button.cdo .cdo__t', t('tower.depots.offersEdit'))?.closest('button'));
    const form = document.querySelector('.sheet [data-yard-profile]')!;
    // What it already offers is shown as chosen.
    expect(form.querySelector('[data-offer="services:repair"]')?.getAttribute('aria-pressed')).toBe('true');
    expect((form.querySelector('[data-offer-lines]') as HTMLInputElement).value).toBe('Maersk');
    await tap(form.querySelector('[data-offer="services:repair"]'));
    await tap(form.querySelector('[data-offer="services:cleaning"]'));
    await tap(form.querySelector('[data-offer="lifting:reach_stacker"]'));
    await tap(form.querySelector('[data-offer="trade:buys"]'));
    await type(form.querySelector('[data-offer-lines]'), 'Maersk, CMA CGM ,, MSC');
    await tap(form.querySelector('[data-offer-save]'));
    await settle();
    expect(depotProfile).toHaveBeenCalledTimes(1);
    expect(depotProfile).toHaveBeenCalledWith(YARD, { lines: ['Maersk', 'CMA CGM', 'MSC'], services: ['cleaning'], lifting: ['reach_stacker'], trade: ['buys'], by: 'Amina' });
    expect(document.querySelector('.sheet [data-yard-profile]')).toBeNull();
    const offers = document.querySelector('[data-yard-offers]')!;
    expect(offers.textContent).toContain(t('tower.depots.svc.cleaning'));
    expect(offers.textContent).not.toContain(t('tower.depots.svc.repair'));
    expect(offers.textContent).toContain(t('tower.depots.lift.reach_stacker'));
  });

  const ARRIVAL: Arrival = { id: 'arr_1', yardId: YARD, yardLabel: 'Athi River empty yard', byId: 'ent_haulier', byName: 'Kilindini Hauliers', purpose: 'collect', typeCode: '45G1', releaseRef: 'REL-7781', truckPlate: 'KCA 123X', at: '2026-12-05T06:30:00.000Z', state: 'asked' };

  it('the yard sees who is coming and answers: yes in one tap; no asks for its reason first; an accepted visit is ticked off', async () => {
    let items: Arrival[] = [ARRIVAL, { ...ARRIVAL, id: 'arr_2', byName: 'Rift Valley Hauliers', truckPlate: 'KDA 7' }];
    const answerArrival = vi.fn(async (_y: string, id: string, body: { accept: boolean; reason?: string }) => {
      items = items.map((a) => (a.id === id ? { ...a, state: body.accept ? 'accepted' : 'declined', ...(body.reason ? { reason: body.reason } : {}) } : a));
      return { data: items.find((a) => a.id === id) };
    });
    const arrivalDone = vi.fn(async (_y: string, id: string) => {
      items = items.map((a) => (a.id === id ? { ...a, state: 'done' } : a));
      return { data: items.find((a) => a.id === id) };
    });
    await mount({ name: 'Amina', entityId: YARD }, standIn({ yardArrivals: async () => ({ data: { items } }), answerArrival, arrivalDone }));
    const row = (id: string) => document.querySelector(`[data-yard-arrivals] [data-arrival="${id}"]`)!;
    expect(row('arr_1').textContent).toContain('Kilindini Hauliers');
    expect(row('arr_1').textContent).toContain(t('tower.depots.arr.ref', { ref: 'REL-7781' }));
    expect(row('arr_1').textContent).toContain(t('tower.depots.arr.state.asked'));
    // Not yet answered: nothing to tick off.
    expect(row('arr_1').querySelector('[data-arrival-done]')).toBeNull();

    await tap(row('arr_1').querySelector('[data-arrival-accept]'));
    await settle();
    expect(answerArrival).toHaveBeenCalledWith(YARD, 'arr_1', { accept: true, by: 'Amina' });
    expect(row('arr_1').textContent).toContain(t('tower.depots.arr.state.accepted'));
    expect(row('arr_1').querySelector('[data-arrival-accept]')).toBeNull();

    // A no is two taps: the first opens the reason and sends nothing.
    await tap(row('arr_2').querySelector('[data-arrival-decline]'));
    expect(answerArrival).toHaveBeenCalledTimes(1);
    await type(row('arr_2').querySelector('[data-arrival-reason]'), ' No 45G1 left this week ');
    await tap(row('arr_2').querySelector('[data-arrival-decline-save]'));
    await settle();
    expect(answerArrival).toHaveBeenLastCalledWith(YARD, 'arr_2', { accept: false, reason: 'No 45G1 left this week', by: 'Amina' });
    expect(row('arr_2').textContent).toContain(t('tower.depots.arr.reason', { reason: 'No 45G1 left this week' }));
    expect(row('arr_2').querySelector('[data-arrival-done]')).toBeNull();

    await tap(row('arr_1').querySelector('[data-arrival-done]'));
    await settle();
    expect(arrivalDone).toHaveBeenCalledWith(YARD, 'arr_1');
    expect(row('arr_1').textContent).toContain(t('tower.depots.arr.state.done'));
    expect(row('arr_1').querySelector('[data-arrival-done]')).toBeNull();
  });

  it('a company announces a visit from the yard’s sheet and reads the answer there; the yard’s own sheet offers no such form', async () => {
    let mine: Arrival[] = [{ ...ARRIVAL, id: 'arr_else', yardId: 'ent_far', yardLabel: 'Mombasa Road Yard' }];
    const announceArrival = vi.fn(async (_y: string, body: Record<string, unknown>) => {
      mine = [...mine, { ...ARRIVAL, ...(body as Partial<Arrival>), id: 'arr_new', state: 'asked' }];
      return { data: mine[1] };
    });
    const cancelArrival = vi.fn(async () => {
      mine = mine.map((a) => (a.id === 'arr_new' ? { ...a, state: 'cancelled' } : a));
      return { data: {} };
    });
    const api = standIn({ depotRegister: async () => ({ error: { title: 'Not found' } }), myArrivals: async () => ({ data: { items: mine } }), announceArrival, cancelArrival });
    await mount({ name: 'Juma', entityId: 'ent_haulier' }, api);
    // A company that keeps no yard is shown no list of visits to answer.
    expect(document.querySelector('[data-yard-arrivals]')).toBeNull();
    await tap(withText(document, 'button.ctbl__pick','Athi River empty yard')?.closest('button'));
    await settle();
    const form = () => document.querySelector('.sheet [data-yard-announce]')!;
    // What it announced at another yard is not shown on this one.
    expect(form().querySelector('[data-my-arrivals]')).toBeNull();
    const send = () => form().querySelector('[data-arr-send]') as HTMLButtonElement;
    expect(send().disabled).toBe(true);
    await tap(form().querySelector('[data-purpose="return"]'));
    await type(form().querySelector('[data-arr="truckPlate"]'), 'KBZ 9');
    expect(send().disabled).toBe(true);
    await type(form().querySelector('[data-arr="at"]'), '2026-12-05T09:30');
    await pick(form().querySelector('[data-arr="typeCode"]'), '22G1');
    await tap(send());
    await settle();
    expect(announceArrival).toHaveBeenCalledWith(YARD, { purpose: 'return', typeCode: '22G1', truckPlate: 'KBZ 9', at: new Date('2026-12-05T09:30').toISOString() });
    expect(form().textContent).toContain(t('tower.depots.arr.sent'));
    const row = form().querySelector('[data-my-arrivals] [data-arrival="arr_new"]')!;
    expect(row.textContent).toContain(t('tower.depots.arr.state.asked'));
    await tap(row.querySelector('[data-arrival-cancel]'));
    await settle();
    expect(cancelArrival).toHaveBeenCalledWith('arr_new');
    expect(form().querySelector('[data-arrival="arr_new"] [data-arrival-cancel]')).toBeNull();
  });

  it('the yard, opening its own entry in the finder, is offered no form to announce a visit to itself', async () => {
    await mount({ name: 'Amina', entityId: YARD }, standIn({}));
    await tap(withText(document, 'button.cfold .cons__panelt', t('tower.depots.findTitle'))?.closest('button'));
    await settle();
    await tap(withText(document, 'button.ctbl__pick','Athi River empty yard')?.closest('button'));
    await settle();
    expect(document.querySelector('.sheet')).not.toBeNull();
    expect(document.querySelector('.sheet [data-yard-announce]')).toBeNull();
  });

  it('an accepted visit is gated straight from the list: the truck and driver are filled in, the kind asked for is offered, and the move carries the visit', async () => {
    const said = [
      { containerNo: 'CSQU3054383', typeCode: '45G1', condition: 'sound' as const, at: '2026-12-01T08:15:00.000Z', by: 'Amina' },
      { containerNo: 'TGHU7654320', typeCode: '22G1', condition: 'sound' as const, at: '2026-12-01T08:15:00.000Z', by: 'Amina' },
    ];
    const items: Arrival[] = [
      { ...ARRIVAL, state: 'accepted', driverName: 'Juma' },
      { ...ARRIVAL, id: 'arr_back', purpose: 'return', state: 'accepted', truckPlate: 'KDA 7', typeCode: '22G1', releaseRef: undefined },
      { ...ARRIVAL, id: 'arr_wait' },
    ];
    const depotGate = vi.fn(async () => ({ data: register({ said }) }));
    await mount({ name: 'Amina', entityId: YARD }, standIn({ depotRegister: async () => ({ data: register({ said }) }), yardArrivals: async () => ({ data: { items } }), depotGate }));
    const row = (id: string) => document.querySelector(`[data-yard-arrivals] [data-arrival="${id}"]`)!;
    // A visit the yard has not accepted cannot be gated for.
    expect(row('arr_wait').querySelector('[data-arrival-gate]')).toBeNull();
    expect(row('arr_1').querySelector('[data-arrival-gate]')?.textContent).toContain(t('tower.depots.arr.gateOut'));
    expect(row('arr_back').querySelector('[data-arrival-gate]')?.textContent).toContain(t('tower.depots.arr.gateIn'));

    // To collect: first which container leaves — of the kind asked for — and only then the gate's own facts.
    await tap(row('arr_1').querySelector('[data-arrival-gate]'));
    const sheet = () => document.querySelector('.sheet [data-gate-for="arr_1"]')!;
    expect(sheet().querySelector('[data-gate-form]')).toBeNull();
    await tap(sheet().querySelector('[data-gate-box] .cselect__btn'));
    const offered = [...document.querySelectorAll('button.crow .crow__name')].map((n) => n.textContent);
    expect(offered).toContain('CSQU3054383');
    expect(offered).not.toContain('TGHU7654320');
    await tap([...document.querySelectorAll('button.crow')].find((b) => b.querySelector('.crow__name')?.textContent === 'CSQU3054383'));
    const out = sheet().querySelector('[data-gate-form="out"]')!;
    expect((out.querySelector('[data-gate="truckPlate"]') as HTMLInputElement).value).toBe('KCA 123X');
    expect((out.querySelector('[data-gate="driverName"]') as HTMLInputElement).value).toBe('Juma');
    expect((out.querySelector('[data-gate="party"]') as HTMLInputElement).value).toBe('Kilindini Hauliers');
    // The release reference the haulier gave is already in the note: nobody types it twice.
    expect((out.querySelector('[data-gate="note"]') as HTMLInputElement).value).toBe(t('tower.depots.arr.refNote', { ref: 'REL-7781' }));
    await tap(out.querySelector('[data-condition="sound"]'));
    await tap(out.querySelector('[data-gate-save]'));
    await settle();
    expect(depotGate).toHaveBeenCalledWith(YARD, 'out', { containerNo: 'CSQU3054383', condition: 'sound', truckPlate: 'KCA 123X', driverName: 'Juma', party: 'Kilindini Hauliers', note: t('tower.depots.arr.refNote', { ref: 'REL-7781' }), arrivalId: 'arr_1', by: 'Amina' });
    expect(document.querySelector('.sheet [data-gate-for]')).toBeNull();

    // To return: the gate-in form at once, with the kind and the truck the haulier named.
    await tap(row('arr_back').querySelector('[data-arrival-gate]'));
    const inn = document.querySelector('.sheet [data-gate-for="arr_back"] [data-gate-form="in"]')!;
    expect(document.querySelector('.sheet [data-gate-for="arr_back"] [data-gate-box]')).toBeNull();
    await type(inn.querySelector('[data-gate="containerNo"]'), 'MSCU1234566');
    await tap(inn.querySelector('[data-condition="damaged"]'));
    await tap(inn.querySelector('[data-gate-save]'));
    await settle();
    expect(depotGate).toHaveBeenLastCalledWith(YARD, 'in', { containerNo: 'MSCU1234566', typeCode: '22G1', condition: 'damaged', truckPlate: 'KDA 7', party: 'Kilindini Hauliers', arrivalId: 'arr_back', by: 'Amina' });
  });

  it('a visit that collects from a yard with nothing standing says so and offers no gate form; a kind the yard does not hold offers every container', async () => {
    const accepted: Arrival[] = [{ ...ARRIVAL, state: 'accepted', typeCode: '42G1' }];
    await mount({ name: 'Amina', entityId: YARD }, standIn({ yardArrivals: async () => ({ data: { items: accepted } }) }));
    await tap(document.querySelector('[data-arrival="arr_1"] [data-arrival-gate]'));
    const empty = document.querySelector('.sheet [data-gate-for="arr_1"]')!;
    expect(empty.textContent).toContain(t('tower.depots.arr.pickBoxNone'));
    expect(empty.querySelector('[data-gate-form]')).toBeNull();
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';

    const said = [{ containerNo: 'TGHU7654320', typeCode: '22G1', condition: 'sound' as const, at: '2026-12-01T08:15:00.000Z', by: 'Amina' }];
    await mount({ name: 'Amina', entityId: YARD }, standIn({ depotRegister: async () => ({ data: register({ said }) }), yardArrivals: async () => ({ data: { items: accepted } }) }));
    await tap(document.querySelector('[data-arrival="arr_1"] [data-arrival-gate]'));
    await tap(document.querySelector('.sheet [data-gate-box] .cselect__btn'));
    expect([...document.querySelectorAll('button.crow .crow__name')].map((n) => n.textContent)).toContain('TGHU7654320');
  });

  it('a time outside the hours the yard gave is said before the visit is announced, and it can still be announced', async () => {
    const contact = { phone: '+254 712 345 678', visitDays: ['mon', 'tue', 'wed', 'thu', 'fri'], visitFrom: '08:00', visitTo: '17:00', saidAt: '', saidBy: '', basis: '' };
    const announceArrival = vi.fn(async () => ({ data: {} }));
    const api = standIn({ depotRegister: async () => ({ error: { title: 'Not found' } }), findDepots: async () => ({ data: { items: [row({ contact: contact as never })] } }), announceArrival });
    await mount({ name: 'Juma', entityId: 'ent_haulier' }, api);
    await tap(withText(document, 'button.ctbl__pick','Athi River empty yard')?.closest('button'));
    await settle();
    const form = () => document.querySelector('.sheet [data-yard-announce]')!;
    expect(form().querySelector('[data-arr-outside]')).toBeNull();
    // A Friday inside the hours: nothing is said.
    await type(form().querySelector('[data-arr="at"]'), '2026-12-04T09:30');
    expect(form().querySelector('[data-arr-outside]')).toBeNull();
    // The same Friday, after closing: the hours are said.
    await type(form().querySelector('[data-arr="at"]'), '2026-12-04T19:00');
    expect(form().querySelector('[data-arr-outside]')?.textContent).toBe(t('tower.depots.arr.outside.hours', { from: '08:00', to: '17:00' }));
    // A Saturday: the yard receives nobody.
    await type(form().querySelector('[data-arr="at"]'), '2026-12-05T10:00');
    expect(form().querySelector('[data-arr-outside]')?.textContent).toBe(t('tower.depots.arr.outside.closed'));
    // Said, never refused: the visit still goes.
    await tap(form().querySelector('[data-purpose="collect"]'));
    await type(form().querySelector('[data-arr="truckPlate"]'), 'KBZ 9');
    await tap(form().querySelector('[data-arr-send]'));
    await settle();
    expect(announceArrival).toHaveBeenCalledTimes(1);
  });

  it('the yard’s own list marks a visit still ahead whose time is outside its hours, and no other', async () => {
    const contact = { phone: '+254 712 345 678', visitDays: ['mon', 'tue', 'wed', 'thu', 'fri'], visitFrom: '08:00', visitTo: '17:00', saidAt: '', saidBy: '', basis: '' };
    // Times as the yard's own clock reads them, whatever clock the test runs on.
    const at = (local: string) => new Date(local).toISOString();
    const items: Arrival[] = [
      { ...ARRIVAL, id: 'arr_sat', at: at('2026-12-05T10:00') },
      { ...ARRIVAL, id: 'arr_late', state: 'accepted', at: at('2026-12-04T19:00') },
      { ...ARRIVAL, id: 'arr_ok', at: at('2026-12-04T10:00') },
      // Half an hour after closing on the yard's clock — which a clock an hour behind would read as open.
      { ...ARRIVAL, id: 'arr_edge', at: at('2026-12-04T17:30') },
      { ...ARRIVAL, id: 'arr_been', state: 'done', at: at('2026-12-05T10:00') },
      { ...ARRIVAL, id: 'arr_missed', missed: true, at: at('2026-12-05T10:00') },
    ];
    await mount({ name: 'Amina', entityId: YARD }, standIn({ depotRegister: async () => ({ data: register({ contact: contact as never }) }), yardArrivals: async () => ({ data: { items } }) }));
    const mark = (id: string) => document.querySelector(`[data-yard-arrivals] [data-arrival="${id}"] [data-arrival-outside]`);
    expect(mark('arr_sat')?.textContent).toBe(t('tower.depots.arr.outsideYours'));
    expect(mark('arr_late')?.textContent).toBe(t('tower.depots.arr.outsideYours'));
    expect(mark('arr_ok')).toBeNull();
    expect(mark('arr_edge')?.textContent).toBe(t('tower.depots.arr.outsideYours'));
    expect(mark('arr_been')).toBeNull();
    expect(mark('arr_missed')).toBeNull();
    // Said, and the answer is still the yard's: the visit outside the hours can be accepted.
    expect(document.querySelector('[data-arrival="arr_sat"] [data-arrival-accept]')).not.toBeNull();
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';

    // A yard that gave no hours has nothing to judge by, and marks nothing.
    await mount({ name: 'Amina', entityId: YARD }, standIn({ yardArrivals: async () => ({ data: { items } }) }));
    expect(document.querySelector('[data-arrival="arr_sat"]')).not.toBeNull();
    expect(document.querySelector('[data-arrival-outside]')).toBeNull();
  });

  it('the gate book goes out as a file: the whole month read again, one row a move, and a cell that begins like a formula kept as text', async () => {
    const whole: GateMove[] = [MOVE, { ...MOVE, id: 'gm_2', dir: 'out', containerNo: 'TGHU7654320', condition: 'damaged', party: '=Rift, Valley', note: 'Dented "left" door', photoRefs: ['med_1'] }];
    const depotGateBook = vi.fn(async (_y: string, month?: string) => ({ data: { month: month ?? '2026-12', months: ['2026-12', '2026-11'], moves: month === '2026-11' ? [] : whole } }));
    const made: Blob[] = [];
    const before = URL.createObjectURL;
    URL.createObjectURL = ((b: Blob) => (made.push(b), 'blob:gate')) as never;
    try {
      // The page shows only the latest move; the file carries the month.
      await mount({ name: 'Amina', entityId: YARD }, standIn({ depotRegister: async () => ({ data: register({ gate: [MOVE] }) }), depotGateBook }));
      const button = () => document.querySelector('[data-gate-book] [data-gate-download]')!;
      expect(button().textContent).toBe(t('tower.depots.gateDownload', { month: '2026-12' }));
      await tap(button());
      await settle();
      expect(depotGateBook).toHaveBeenLastCalledWith(YARD, '2026-12');
      expect(made).toHaveLength(1);
      const text = await made[0].text();
      const lines = text.replace(/^\uFEFF/, '').split('\r\n');
      expect(lines).toHaveLength(3);
      // Every column under its own heading, in the order the book is read.
      expect(lines[0]).toBe(
        ['tower.depots.csv.when', 'tower.depots.csv.dir', 'tower.depots.f.containerNo', 'tower.depots.f.type', 'tower.depots.f.line', 'tower.depots.f.condition', 'tower.depots.f.truck', 'tower.depots.f.driver', 'tower.depots.csv.party', 'tower.depots.csv.note', 'tower.depots.csv.by', 'tower.depots.csv.photos']
          .map((k) => t(k as never))
          .join(','),
      );
      expect(lines[1]).toBe(['2026-12-01T08:15:00.000Z', t('tower.depots.gate.in'), 'CSQU3054383', '45G1', 'Maersk', t('tower.depots.cond.sound'), 'KCA 123X', '', 'Kilindini Hauliers', '', 'Gate', '0'].join(','));
      expect(lines[2].endsWith(`"'=Rift, Valley","Dented ""left"" door",Gate,1`)).toBe(true);
      expect(lines[1]).toContain('CSQU3054383');
      expect(lines[1]).toContain(t('tower.depots.gate.in'));
      expect(lines[1]).toContain(t('tower.depots.cond.sound'));
      expect(lines[2]).toContain('TGHU7654320');
      expect(lines[2]).toContain(`"'=Rift, Valley"`);
      expect(lines[2]).toContain('"Dented ""left"" door"');
      // The month chosen is the month downloaded.
      await pick(document.querySelector('[data-gate-month]'), '2026-11');
      await settle();
      expect(button().textContent).toBe(t('tower.depots.gateDownload', { month: '2026-11' }));
      await tap(button());
      await settle();
      expect(depotGateBook).toHaveBeenLastCalledWith(YARD, '2026-11');
      expect((await made[1].text()).replace(/^\uFEFF/, '').split('\r\n')).toHaveLength(1);
    } finally {
      URL.createObjectURL = before;
    }
  });

  it('a yard with no move through its gate is offered no file', async () => {
    await mount({ name: 'Amina', entityId: YARD }, standIn({ depotGateBook: async () => ({ data: { month: '2026-12', months: [], moves: [] } }) }));
    expect(document.querySelector('[data-gate-book]')).not.toBeNull();
    expect(document.querySelector('[data-gate-download]')).toBeNull();
  });
});
