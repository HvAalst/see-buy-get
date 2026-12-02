// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { tap, withText } from '../../../shared/taps';
import { DepotsScreen, type DepotRegister, type DepotRow } from './DepotsScreen';
import type { GateMove, StockLine } from './YardGate';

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

function standIn(over: Record<string, unknown>) {
  const api = {
    countryCatalogue: async () => ({ data: { items: [{ code: 'KE', name: 'Kenya' }] } }),
    findDepots: async () => ({ data: { items: [row()] } }),
    depotRegister: async () => ({ data: register() }),
    contactCard: async () => ({ error: { title: 'Not found' } }),
    containerTypes: async () => ({ data: { items: [{ code: '45G1', label: '40ft high cube' }, { code: '22G1', label: '20ft' }] } }),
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

    await type(form.querySelector('[data-gate="typeCode"]'), '45G1', 'change');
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
    const depotGate = vi.fn(async () => ({ error: { detail: 'CSQU3054383 is already listed as standing in this yard' } }));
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
    await type(document.querySelector('[data-find-type]'), '45G1', 'change');
    await settle();
    expect(findDepots).toHaveBeenLastCalledWith(undefined, undefined, '45G1', undefined, undefined);
    await type(document.querySelector('[data-find-service]'), 'repair', 'change');
    await settle();
    expect(findDepots).toHaveBeenLastCalledWith(undefined, undefined, '45G1', undefined, 'repair');

    await tap(withText(document, '.crow__name', 'Athi River empty yard')?.closest('button'));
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
});
