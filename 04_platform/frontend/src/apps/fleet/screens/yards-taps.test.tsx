// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { tap } from '../../../shared/taps';
import { listedBy, yardCall, type Yard, type YardsApi } from '../yards';
import { YardsCard } from './YardsCard';

/*
 * 2026-12-02 — YARDS IN THE FLEET APP, TAPPED THROUGH (the owner: "fix the weaknesses as recommended"). A haulier finds
 * a yard, rings it by a button, and — having driven there and found nothing — says so, beside the yard's own words.
 */
const yard = (over: Partial<Yard> = {}): Yard => ({
  entityId: 'ent_yard',
  placeLabel: 'Athi River empty yard',
  country: 'KE',
  saidAt: '2026-11-20T08:00:00.000Z',
  saidBy: 'Amina',
  saidCount: 4,
  inboundCount: 1,
  status: 'stated',
  visits: [],
  contact: { phone: '+254 712 345 678' },
  ...over,
});
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

describe('yards with empty containers, in the Fleet app', () => {
  let host: HTMLElement;
  const mount = async (given: Pick<YardsApi, 'list' | 'visit'> & Partial<YardsApi>) => {
    const api = given as YardsApi;
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<YardsCard sbg={null} api={api} />, host);
    });
    await settle();
  };
  afterEach(async () => {
    if (!host) return;
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });

  it('the number to ring is a link a phone dials, and nothing where the yard gave none', () => {
    expect(yardCall(yard())).toBe('tel:+254712345678');
    expect(yardCall(yard({ contact: {} }))).toBeNull();
    expect(yardCall(yard({ contact: { phone: 'ask' } }))).toBeNull();
  });

  // 2026-12-08 — the staff-names sweep, yards: a fleet is handed no person's name, so the sheet says who listed it by side.
  it('says a yard staff listed was listed by SeeBuyGet staff, and any other by the yard itself — never a person', async () => {
    expect(listedBy(yard({ saidBy: undefined, saidByStaff: true }), t)).toBe(t('common.seeBuyGetStaff'));
    expect(t('common.seeBuyGetStaff')).toBe('SeeBuyGet staff');
    expect(listedBy(yard({ saidBy: undefined }), t)).toBe('Athi River empty yard');
    await mount({ list: async () => ({ data: [yard({ saidBy: undefined, saidByStaff: true }), yard({ entityId: 'ent_other', placeLabel: 'Mombasa Road Yard', saidBy: undefined })] }) as never, visit: vi.fn() as never });
    await tap(document.querySelector('[data-yard="ent_yard"]'));
    expect(document.querySelector('.sheet')!.textContent).toContain(t('fleet.yards.saidBy', { by: t('common.seeBuyGetStaff'), d: '2026-11-20' }));
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
    await mount({ list: async () => ({ data: [yard({ entityId: 'ent_other', placeLabel: 'Mombasa Road Yard', saidBy: undefined })] }) as never, visit: vi.fn() as never });
    await tap(document.querySelector('[data-yard="ent_other"]'));
    expect(document.querySelector('.sheet')!.textContent).toContain(t('fleet.yards.saidBy', { by: 'Mombasa Road Yard', d: '2026-11-20' }));
  });

  it('lists the yards, opens one with a button that rings it, and never prints the number', async () => {
    await mount({ list: async () => ({ data: [yard(), yard({ entityId: 'ent_other', placeLabel: 'Mombasa Road Yard', status: 'questioned' })] }) as never, visit: vi.fn() as never });
    const rows = [...document.querySelectorAll('[data-yard]')];
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain(t('fleet.yards.counts', { said: 4, inbound: 1 }));
    // A yard a visitor has questioned says so in the list, before anybody drives there.
    expect(rows[0].textContent).not.toContain(t('fleet.yards.questioned'));
    expect(rows[1].textContent).toContain(t('fleet.yards.questioned'));

    await tap(rows[0]);
    const sheet = document.querySelector('.sheet')!;
    expect(sheet.querySelector('[data-yard-call]')?.getAttribute('href')).toBe('tel:+254712345678');
    expect(sheet.textContent).toContain(t('fleet.yards.call'));
    expect(sheet.textContent).not.toContain('712');
    expect(sheet.textContent).toContain(t('fleet.yards.visitNone'));
  });

  it('a fleet that found nothing says so: once, with its note, and sees it beside the yard’s words', async () => {
    const visit = vi.fn(async (_id: string, body: { found: 'nothing' | 'closed'; note?: string }) => ({
      data: yard({ status: 'questioned', visits: [{ byId: 'did:fleet', byName: 'Rift Valley Hauliers', found: body.found, note: body.note, at: '2026-12-02T09:00:00.000Z' }] }),
    }));
    await mount({ list: async () => ({ data: [yard()] }) as never, visit: visit as never });
    await tap(document.querySelector('[data-yard="ent_yard"]'));
    const save = () => [...document.querySelectorAll('.sheet button')].find((b) => b.textContent?.trim() === t('fleet.yards.save')) as HTMLButtonElement;
    // Nothing goes on an entry before the fleet has said what it found.
    await tap(save());
    expect(visit).not.toHaveBeenCalled();

    await tap(document.querySelector('.sheet [data-found="nothing"]'));
    const note = document.querySelector('.sheet [data-visit-note]') as HTMLInputElement;
    await act(async () => {
      note.value = '  Gate man said none since Friday ';
      note.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await tap(save());
    await settle();
    expect(visit).toHaveBeenCalledTimes(1);
    expect(visit).toHaveBeenCalledWith('ent_yard', { found: 'nothing', note: 'Gate man said none since Friday' });

    const sheet = document.querySelector('.sheet')!;
    expect(sheet.querySelector('[data-yard-visits]')?.textContent).toContain(t('fleet.yards.visit.nothing', { by: 'Rift Valley Hauliers', d: '2026-12-02' }));
    expect(sheet.textContent).toContain(t('fleet.yards.saved'));
    // And the list behind it now says the entry is questioned.
    expect(document.querySelector('[data-yard="ent_yard"]')?.textContent).toContain(t('fleet.yards.questioned'));
  });

  it('a refusal is shown, and nothing is claimed as recorded', async () => {
    await mount({ list: async () => ({ data: [yard()] }) as never, visit: (async () => ({ error: { code: 'INVALID_STATE', title: 'Not now', detail: 'That yard has said it no longer holds empties', status: 400 } })) as never });
    await tap(document.querySelector('[data-yard="ent_yard"]'));
    await tap(document.querySelector('.sheet [data-found="closed"]'));
    await tap([...document.querySelectorAll('.sheet button')].find((b) => b.textContent?.trim() === t('fleet.yards.save')));
    await settle();
    const sheet = document.querySelector('.sheet')!;
    expect(sheet.textContent).toContain('That yard has said it no longer holds empties');
    expect(sheet.textContent).not.toContain(t('fleet.yards.saved'));
  });

  it('a fleet that found empties says so, and the entry is not marked as questioned', async () => {
    const visit = vi.fn(async (_id: string, body: { found: string; note?: string }) => ({
      data: yard({ status: 'stated', visits: [{ byId: 'did:fleet', byName: 'Rift Valley Hauliers', found: body.found as 'empties', at: '2026-12-02T09:00:00.000Z' }] }),
    }));
    await mount({ list: async () => ({ data: [yard()] }) as never, visit: visit as never });
    await tap(document.querySelector('[data-yard="ent_yard"]'));
    const choice = document.querySelector('.sheet [data-found="empties"]')!;
    expect(choice.textContent).toContain(t('fleet.yards.found.empties'));
    await tap(choice);
    await tap([...document.querySelectorAll('.sheet button')].find((b) => b.textContent?.trim() === t('fleet.yards.save')));
    await settle();
    expect(visit).toHaveBeenCalledWith('ent_yard', { found: 'empties' });
    expect(document.querySelector('.sheet [data-yard-visits]')?.textContent).toContain(t('fleet.yards.visit.empties', { by: 'Rift Valley Hauliers', d: '2026-12-02' }));
    expect(document.querySelector('[data-yard="ent_yard"]')?.textContent).not.toContain(t('fleet.yards.questioned'));
  });

  it('a yard shows what it holds by type and state — counts, never a container number', async () => {
    const stock = [{ typeCode: '45G1', typeLabel: '40ft high cube', line: 'Maersk', sound: 2, damaged: 1, repair: 0, unstated: 0 }];
    await mount({ list: async () => ({ data: [yard({ stock, profile: { lines: ['Maersk'], services: ['repair'], lifting: ['forklift'], trade: [] } })] }) as never, visit: vi.fn() as never });
    await tap(document.querySelector('[data-yard="ent_yard"]'));
    const lines = document.querySelector('.sheet [data-yard-stock]')!;
    expect(lines.textContent).toContain('45G1 · 40ft high cube');
    expect(lines.textContent).toContain(t('fleet.yards.stock.sound', { n: 2 }));
    expect(lines.textContent).toContain(t('fleet.yards.stock.damaged', { n: 1 }));
    expect(lines.textContent).not.toContain(t('fleet.yards.stock.repair', { n: 0 }));
    expect(lines.textContent).toContain('Maersk');
    expect(document.querySelector('.sheet')?.textContent).not.toMatch(/[A-Z]{4}\d{7}/);
    // What the yard says it offers; a kind it said nothing about has no line.
    const offers = document.querySelector('.sheet [data-yard-offers]')!;
    expect(offers.textContent).toContain(t('fleet.yards.svc.repair'));
    expect(offers.textContent).toContain(t('fleet.yards.lift.forklift'));
    expect(offers.textContent).not.toContain(t('fleet.yards.o.trade'));
  });

  it('an answered account is shown as answered, and no yard at all is said in words', async () => {
    await mount({ list: async () => ({ data: [yard({ status: 'confirmed', answered90: 2, visits: [{ byId: 'x', byName: 'Kilindini Hauliers', found: 'closed', at: '2026-12-01T09:00:00.000Z', answeredAt: '2026-12-02T07:00:00.000Z' }] })] }) as never, visit: vi.fn() as never });
    await tap(document.querySelector('[data-yard="ent_yard"]'));
    const visits = document.querySelector('.sheet [data-yard-visits]')!;
    expect(visits.textContent).toContain(t('fleet.yards.visit.closed', { by: 'Kilindini Hauliers', d: '2026-12-01' }));
    expect(visits.textContent).toContain(t('fleet.yards.visitAnswered', { d: '2026-12-02' }));
    expect(visits.textContent).not.toContain(t('fleet.yards.visitOld'));
    // How often the yard answered, as a count.
    expect(document.querySelector('.sheet [data-yard-answered]')?.textContent).toBe(t('fleet.yards.answered90', { n: 2 }));
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';

    // An account older than twenty days is shown as no longer counted.
    await mount({ list: async () => ({ data: [yard({ visits: [{ byId: 'x', byName: 'Kilindini Hauliers', found: 'nothing', at: '2026-11-01T09:00:00.000Z', old: true }] })] }) as never, visit: vi.fn() as never });
    expect(document.querySelector('[data-yard="ent_yard"]')?.textContent).not.toContain(t('fleet.yards.questioned'));
    await tap(document.querySelector('[data-yard="ent_yard"]'));
    expect(document.querySelector('.sheet [data-yard-visits]')?.textContent).toContain(t('fleet.yards.visitOld'));
    // A yard that answered nothing shows no count at all.
    expect(document.querySelector('.sheet [data-yard-answered]')).toBeNull();
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';

    await mount({ list: async () => ({ data: [] }) as never, visit: vi.fn() as never });
    expect(host.textContent).toContain(t('fleet.yards.none'));
    expect(document.querySelector('[data-yard]')).toBeNull();
  });

  it('a fleet announces a visit: nothing is sent before a purpose, a truck and a time are given; then the yard’s answer shows', async () => {
    let mine: Array<Record<string, unknown>> = [];
    const announce = vi.fn(async (_id: string, body: Record<string, unknown>) => {
      mine = [{ id: 'arr_1', yardId: 'ent_yard', yardLabel: 'Athi River empty yard', state: 'asked', ...body }];
      return { data: mine[0] };
    });
    const cancel = vi.fn(async () => {
      mine = [{ ...mine[0], state: 'cancelled' }];
      return { data: mine[0] };
    });
    const stock = [{ typeCode: '45G1', typeLabel: '40ft high cube', sound: 2, damaged: 0, repair: 0, unstated: 0 }];
    await mount({ list: async () => ({ data: [yard({ stock })] }) as never, visit: vi.fn() as never, mine: (async () => ({ data: mine })) as never, announce: announce as never, cancel: cancel as never });
    await tap(document.querySelector('[data-yard="ent_yard"]'));
    const form = () => document.querySelector('.sheet [data-yard-announce]')!;
    const send = () => form().querySelector('[data-arr-send] button') as HTMLButtonElement;
    const type = async (name: string, value: string, event = 'input') => {
      await act(async () => {
        const el = form().querySelector(`[data-arr="${name}"]`) as HTMLInputElement;
        el.value = value;
        el.dispatchEvent(new Event(event, { bubbles: true }));
      });
    };
    expect(send().disabled).toBe(true);
    await tap(form().querySelector('[data-purpose="collect"]'));
    await type('truckPlate', ' kca 123x ');
    expect(send().disabled).toBe(true);
    await tap(send());
    expect(announce).not.toHaveBeenCalled();
    // The kinds offered are the ones this yard says it holds.
    expect([...form().querySelectorAll('[data-arr="typeCode"] option')].map((o) => (o as HTMLOptionElement).value)).toEqual(['', '45G1']);
    await type('typeCode', '45G1', 'change');
    await type('releaseRef', 'REL-7781');
    await type('at', '2026-12-05T09:30');
    await tap(send());
    await settle();
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('ent_yard', { purpose: 'collect', typeCode: '45G1', releaseRef: 'REL-7781', truckPlate: 'kca 123x', at: new Date('2026-12-05T09:30').toISOString() });
    expect(form().textContent).toContain(t('fleet.yards.arr.sent'));
    const row = form().querySelector('[data-my-arrivals] [data-arrival="arr_1"]')!;
    expect(row.textContent).toContain(t('fleet.yards.arr.state.asked'));
    expect(row.textContent).toContain(t('fleet.yards.arr.purpose.collect'));

    // Its own visit, called off while it is ahead; after that there is nothing left to call off.
    await tap(row.querySelector('[data-arrival-cancel]'));
    await settle();
    expect(cancel).toHaveBeenCalledWith('arr_1');
    const after = form().querySelector('[data-my-arrivals] [data-arrival="arr_1"]')!;
    expect(after.textContent).toContain(t('fleet.yards.arr.state.cancelled'));
    expect(after.querySelector('[data-arrival-cancel]')).toBeNull();
  });

  it('a declined visit shows the yard’s reason, a visit at another yard is not shown here, and a refusal is said in the server’s words', async () => {
    const mine = [
      { id: 'arr_no', yardId: 'ent_yard', yardLabel: 'Athi River empty yard', purpose: 'collect', truckPlate: 'KCA 1', at: '2026-12-05T09:30:00.000Z', state: 'declined', reason: 'No 45G1 left this week' },
      { id: 'arr_else', yardId: 'ent_other', yardLabel: 'Mombasa Road Yard', purpose: 'return', truckPlate: 'KCA 2', at: '2026-12-06T09:30:00.000Z', state: 'accepted' },
      { id: 'arr_late', yardId: 'ent_yard', yardLabel: 'Athi River empty yard', purpose: 'return', truckPlate: 'KCA 3', at: '2026-11-20T09:30:00.000Z', state: 'accepted', missed: true },
    ];
    const announce = vi.fn(async () => ({ error: { code: 'VALIDATION_FAILED', title: 'Not now', detail: 'That time has already passed', status: 400 } }));
    await mount({ list: async () => ({ data: [yard()] }) as never, visit: vi.fn() as never, mine: (async () => ({ data: mine })) as never, announce: announce as never, cancel: vi.fn() as never });
    await tap(document.querySelector('[data-yard="ent_yard"]'));
    const list = document.querySelector('.sheet [data-my-arrivals]')!;
    expect(list.querySelectorAll('[data-arrival]')).toHaveLength(2);
    expect(list.querySelector('[data-arrival="arr_no"]')?.textContent).toContain(t('fleet.yards.arr.reason', { reason: 'No 45G1 left this week' }));
    expect(list.querySelector('[data-arrival="arr_no"] [data-arrival-cancel]')).toBeNull();
    // Accepted, its time long past and never ticked off: said as missed, with nothing left to call off.
    expect(list.querySelector('[data-arrival="arr_late"]')?.textContent).toContain(t('fleet.yards.arr.state.missed'));
    expect(list.querySelector('[data-arrival="arr_late"] [data-arrival-cancel]')).toBeNull();
    // A yard that lists no kinds offers no kind to choose.
    expect(document.querySelector('.sheet [data-arr="typeCode"]')).toBeNull();

    const form = document.querySelector('.sheet [data-yard-announce]')!;
    await tap(form.querySelector('[data-purpose="return"]'));
    for (const [name, value] of [['truckPlate', 'KCA 9'], ['at', '2026-11-01T09:30']]) {
      await act(async () => {
        const el = form.querySelector(`[data-arr="${name}"]`) as HTMLInputElement;
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }
    await tap(form.querySelector('[data-arr-send] button'));
    await settle();
    expect(document.querySelector('.sheet [data-yard-announce]')?.textContent).toContain('That time has already passed');
    expect(document.querySelector('.sheet [data-yard-announce]')?.textContent).not.toContain(t('fleet.yards.arr.sent'));
  });

  it('a time outside the hours the yard gave is said before the visit is announced; a yard that gave no hours says nothing', async () => {
    const hours = { phone: '+254 712 345 678', visitDays: ['mon', 'tue', 'wed', 'thu', 'fri'], visitFrom: '08:00', visitTo: '17:00' };
    await mount({ list: async () => ({ data: [yard({ contact: hours }), yard({ entityId: 'ent_plain', placeLabel: 'Mombasa Road Yard' })] }) as never, visit: vi.fn() as never });
    const typeAt = async (value: string) => {
      await act(async () => {
        const el = document.querySelector('.sheet [data-arr="at"]') as HTMLInputElement;
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
    };
    await tap(document.querySelector('[data-yard="ent_yard"]'));
    await typeAt('2026-12-04T09:30');
    expect(document.querySelector('.sheet [data-arr-outside]')).toBeNull();
    await typeAt('2026-12-04T07:00');
    expect(document.querySelector('.sheet [data-arr-outside]')?.textContent).toBe(t('fleet.yards.arr.outside.hours', { from: '08:00', to: '17:00' }));
    await typeAt('2026-12-06T10:00');
    expect(document.querySelector('.sheet [data-arr-outside]')?.textContent).toBe(t('fleet.yards.arr.outside.closed'));
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';

    await mount({ list: async () => ({ data: [yard()] }) as never, visit: vi.fn() as never });
    await tap(document.querySelector('[data-yard="ent_yard"]'));
    await typeAt('2026-12-06T03:00');
    expect(document.querySelector('.sheet [data-arr-outside]')).toBeNull();
  });
});
