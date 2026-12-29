// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import { CasesScreen } from './screens/CasesScreen';
import { stamp, standardStamps } from './stamp';
import type { CaseEvent, CaseNumber, CaseReach, FlagCaseRow } from './cases';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-28 — WHO TO CALL ABOUT A CASE, TAPPED THROUGH (the owner, on a load that had not arrived: "we need a shortcut to the driver
 * information here and a way to take action. otherwise we observe only and we are powerless"). Everybody here is made up.
 */
const at = (h: number) => new Date(Date.UTC(2026, 11, 28, h, 0)).toISOString();
const CASE: FlagCaseRow = { caseId: 'case_9', kind: 'Load_Not_Arrived', subject: 'FRT-TEST1', detail: '27 hours past the time', severity: 'high', state: 'open', openedAt: at(8), openHours: 3, history: [{ at: at(8), act: 'opened' }] };
const REACH: CaseReach = {
  parties: [
    { party: 'driver', name: 'Okello', line: 'DRV-1 · UBB 1Q', held: true, opens: { kind: 'drivers', ref: 'did:okello' }, atWork: { state: 'on', since: at(5) }, takesNotices: true },
    { party: 'office', name: 'Kilima', held: true },
    { party: 'sender', name: '', held: false },
  ],
  load: { freightId: 'frt_1', code: 'FRT-TEST1', status: 'in_transit', from: 'Ntinda', to: 'Entebbe', takenOverAt: at(6), plate: 'UBB 1Q', expectedAt: at(7), askedAt: at(9) },
  opens: { kind: 'loads', ref: 'FRT-TEST1' },
  canAsk: true,
  canSay: true,
};

let host: HTMLElement;
let row: FlagCaseRow;
let reach: CaseReach;
let number: CaseNumber | { code: string; status: number };
let refuse: boolean;
const acts: string[] = [];
const opened: string[] = [];
const step = (e: Partial<CaseEvent>, over: Partial<FlagCaseRow> = {}): FlagCaseRow => (row = { ...row, state: 'taken', owner: { name: 'Amina' }, ...over, history: [...row.history, { at: at(10), act: 'note', by: 'Amina', ...e } as CaseEvent] });

const client = {
  api: {
    caseReach: async () => (acts.push('read'), { data: reach }),
    loadNotePage: async () => ({ data: '<html></html>' }),
  },
};
const actions = {
  client: () => client,
  caseFilter: () => undefined,
  refresh: async () => undefined,
  caseNumber: async (_id: string, party: string, of?: string) => {
    acts.push(`number ${party}${of ? ` ${of}` : ''}`);
    if (!('party' in number)) return number;
    return { ...number, case: step({ act: 'number', party: number.party, who: number.name }) };
  },
  caseAct: async (_id: string, what: string, body?: object) => {
    acts.push(`${what} ${JSON.stringify(body ?? {})}`);
    if (refuse) return null;
    return what === 'driver-said' && (body as { said: string }).said !== 'delivered' ? step({ act: 'driver_said', party: 'driver', who: 'Okello', said: 'today' }, { state: 'cleared', owner: undefined, closedAt: at(10) }) : step({ act: 'no_answer', party: 'driver', who: 'Okello' });
  },
} as unknown as TowerActions;

async function show(over: Partial<TowerState> = {}, screens = ['papers', 'network', 'support']) {
  // As the console's own list is after it is read again: the case as it now is, or gone from the live ones.
  const state = { cases: row.state === 'cleared' ? [] : [row], casesTotal: 1, casesWaiting: 1, caseKinds: null, caseWhich: 'live', caseKind: null, caseBusy: null, caseError: null, lostParcels: null, loading: false, ...over } as TowerState;
  await act(async () => {
    render(<CasesScreen state={state} actions={actions} onOpen={(o) => opened.push(`${o.kind} ${o.ref}`)} canOpen={(o) => screens.includes(o.kind === 'drivers' ? 'papers' : 'support')} />, host);
  });
}
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
let shown: [Partial<TowerState>, string[] | undefined] = [{}, undefined];
async function openCase(over: Partial<TowerState> = {}, screens?: string[]) {
  shown = [over, screens];
  await show(over, screens);
  await tap(host.querySelector('.twr-queue button.ctbl__lead'));
  await settle();
}
const panel = () => host.querySelector('[data-case-reach]')!;
const button = (words: string) => [...host.querySelectorAll('[data-case-reach] button')].find((b) => b.textContent === words) as HTMLButtonElement | undefined;
async function press(words: string) {
  await tap(button(words));
  await settle();
  // Every act reads the list again (useTowerApp).
  await show(...shown);
  await settle();
}

beforeEach(() => {
  standardStamps();
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.startsWith('(min-width'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
  host = document.createElement('div');
  document.body.appendChild(host);
  row = CASE;
  reach = REACH;
  number = { party: 'driver', name: 'Okello', held: true, phone: '+256 700 111 222' };
  refuse = false;
  acts.length = 0;
  opened.length = 0;
});
afterEach(async () => {
  await act(async () => {
    render(null, host);
  });
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  standardStamps(false);
});

describe('who to call about a case', () => {
  it('names each of them with their part, says whether the driver is at work, and shows no number until it is asked for', async () => {
    await openCase();
    const rows = [...panel().querySelectorAll('tbody tr')].map((r) => r.textContent!);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain(t('tower.reach.party.driver'));
    expect(rows[0]).toContain('DRV-1 · UBB 1Q');
    expect(rows[0]).toContain(t('tower.reach.work.on', { when: stamp(at(5)) }));
    expect(rows[1]).toContain('Kilima');
    // A person who sends for themselves: no name, no number, and why.
    expect(rows[2]).toContain(t('tower.reach.person'));
    expect(rows[2]).toContain(t('tower.reach.noNumberPerson'));
    expect(panel().querySelector('a[href^="tel:"]')).toBeNull();
    expect(acts).toEqual(['read']);
    // The load as staff need it before they call.
    const facts = panel().querySelector('[data-reach-load]')!.textContent!;
    expect(facts).toContain('Ntinda → Entebbe');
    expect(facts).toContain(stamp(at(9)));
  });

  it('comes before what happened: the acts are not at the end of a history that grows', async () => {
    await openCase();
    const order = [...host.querySelectorAll('[data-case-facts], [data-case-reach], [data-case-moments]')].map((e) => Object.keys((e as HTMLElement).dataset)[0]);
    expect(order).toEqual(['caseFacts', 'caseReach', 'caseMoments']);
  });

  it('one tap shows the number, to read and to call, and the case is the reader’s with the look-up in its history', async () => {
    await openCase();
    await press(t('tower.reach.show'));
    expect(acts).toContain('number driver');
    expect(panel().querySelector('bdi')!.textContent).toBe('+256 700 111 222');
    expect(panel().querySelector('a[href^="tel:"]')!.getAttribute('href')).toBe('tel:+256700111222');
    expect(host.querySelector('[data-case-facts]')!.textContent).toContain('Amina');
    expect(host.querySelector('[data-case-moments]')!.textContent).toContain('Amina looked up the number of Okello');
  });

  it('after the call, one tap says what the driver said: a time ends the case and takes the number off the screen', async () => {
    await openCase();
    expect(button(t('tower.reach.said.today'))).toBeUndefined();
    await press(t('tower.reach.show'));
    await press(t('tower.reach.said.today'));
    expect(acts).toContain('driver-said {"said":"today"}');
    expect(panel().querySelector('[data-reach-done]')!.textContent).toBe(t('tower.reach.done.time'));
    expect(panel().textContent).not.toContain('700 111 222');
    // Over: nothing more to press but the papers and the records.
    expect(button(t('tower.reach.show'))).toBeUndefined();
    expect(button(t('tower.reach.ask'))).toBeUndefined();
    expect(button(t('tower.reach.note'))).toBeDefined();
  });

  it('“delivered already” asks the driver to record it, and the case stays; nobody answering is kept', async () => {
    await openCase();
    await press(t('tower.reach.show'));
    await press(t('tower.reach.said.delivered'));
    expect(acts).toContain('driver-said {"said":"delivered"}');
    expect(panel().querySelector('[data-reach-done]')!.textContent).toBe(t('tower.reach.done.delivered', { name: 'Okello' }));
    await press(t('tower.reach.noAnswer'));
    expect(acts).toContain('no-answer {"party":"driver"}');
    expect(panel().querySelector('[data-reach-done]')!.textContent).toBe(t('tower.reach.done.noAnswer'));
  });

  it('asks the driver in the app — not again within the half hour — and says so where no notice would be heard', async () => {
    await openCase();
    expect(panel().textContent).toContain(t('tower.reach.askHint', { name: 'Okello' }));
    reach = { ...REACH, canAsk: false, askAgainAt: at(11) };
    await press(t('tower.reach.ask'));
    expect(acts).toContain('ask-driver {}');
    expect(button(t('tower.reach.ask'))!.disabled).toBe(true);
    expect(panel().textContent).toContain(t('tower.reach.askedAgain', { when: stamp(at(11)) }));
  });

  it('a driver whose phone takes no notices from us: call', async () => {
    reach = { ...REACH, parties: [{ ...REACH.parties[0], takesNotices: false, atWork: { state: 'off', since: at(4) } }] };
    await openCase();
    expect(panel().textContent).toContain(t('tower.reach.askUnheard', { name: 'Okello' }));
    expect(panel().textContent).toContain(t('tower.reach.work.off', { when: stamp(at(4)) }));
  });

  it('opens the load and the courier’s papers, for somebody who is offered those screens', async () => {
    await openCase();
    await press(t('tower.reach.openLoad'));
    await press(t('tower.reach.openDriver', { name: 'Okello' }));
    expect(opened).toEqual(['loads FRT-TEST1', 'drivers did:okello']);
  });

  it('a screen this person is not offered has no button to it', async () => {
    await openCase({}, ['support']);
    expect(button(t('tower.reach.openLoad'))).toBeDefined();
    expect(button(t('tower.reach.openDriver', { name: 'Okello' }))).toBeUndefined();
  });

  it('what the server refuses is said where it was pressed, and nothing is said to be kept', async () => {
    refuse = true;
    await openCase({ caseError: 'Asked a moment ago' });
    await press(t('tower.reach.ask'));
    expect(panel().querySelector('[role="alert"]')!.textContent).toContain('Asked a moment ago');
    expect(panel().querySelector('[data-reach-done]')).toBeNull();
  });

  it('a parcel’s case: its shops to call, with only “No answer” after it — a time is asked of a late load alone', async () => {
    reach = { parties: [{ party: 'shop_from', name: 'Shop Alfa', held: true, opens: { kind: 'shops', ref: 'Shop Alfa' } }], opens: { kind: 'parcels', ref: 'SBG-1' }, canAsk: false, canSay: false };
    number = { party: 'shop_from', name: 'Shop Alfa', held: true, phone: '+256700333444' };
    await openCase();
    await press(t('tower.reach.show'));
    expect([...panel().querySelectorAll('[data-reach-said] button')].map((b) => b.textContent)).toEqual([t('tower.reach.noAnswer')]);
    expect(button(t('tower.reach.openParcel'))).toBeDefined();
    expect(button(t('tower.reach.note'))).toBeUndefined();
    expect(button(t('tower.reach.ask'))).toBeUndefined();
  });

  it('a load no driver takes: the fleets that could carry it, each with its own number, and what the sender alone can change', async () => {
    row = { ...CASE, kind: 'Load_Not_Taken', severity: 'medium' };
    reach = {
      parties: [{ party: 'sender', name: 'Duka', held: true }],
      load: { freightId: 'frt_1', code: 'FRT-TEST1', status: 'available', from: 'Ntinda', to: 'Entebbe', offeredSince: at(3), pickupAt: at(20), what: 'Maize', weightKg: 900, most: 5000, currency: 'KES', driversNamePrice: true },
      opens: { kind: 'loads', ref: 'FRT-TEST1' },
      fleets: [
        { did: 'did:near', name: 'Karibu', vehicles: 2, atWork: 1, km: 4, held: true },
        { did: 'did:far', name: 'Mbali', vehicles: 1, atWork: 0, held: true },
        { did: 'did:none', name: 'Kimya', vehicles: 1, atWork: 0, km: 90, held: false },
      ],
      moreFleets: 3,
      canAsk: false,
      canSay: false,
    };
    number = { party: 'fleet', of: 'did:near', name: 'Karibu', held: true, phone: '+256 700 555 666' };
    await openCase();
    const fleets = () => [...panel().querySelectorAll('[data-reach-fleets] tbody tr')];
    expect(fleets()).toHaveLength(3);
    expect(fleets()[0].textContent).toContain(`${t('tower.reach.fleets.fit', { n: 2 })} · ${t('tower.reach.fleets.out', { n: 1 })}`);
    expect(fleets()[0].textContent).toContain(t('tower.reach.fleets.km', { km: 4 }));
    expect(fleets()[1].textContent).not.toContain(t('tower.reach.fleets.out', { n: 0 }));
    expect(fleets()[2].textContent).toContain(t('tower.reach.noNumber'));
    expect(panel().textContent).toContain(t('tower.reach.fleets.price', { code: 'FRT-TEST1' }));
    expect(panel().textContent).toContain(t('tower.reach.fleets.more', { n: 3 }));
    expect(panel().textContent).toContain(t('tower.reach.senderDoes'));
    const facts = panel().querySelector('[data-reach-load]')!.textContent!;
    expect(facts).toContain('Maize · 900 kg');
    expect(facts).toContain('5,000');
    // Its number is this fleet's alone, and after the call "No answer" is kept for this fleet.
    await tap(fleets()[0].querySelector('button'));
    await settle();
    await show(...shown);
    await settle();
    expect(acts).toContain('number fleet did:near');
    expect(panel().querySelectorAll('a[href^="tel:"]')).toHaveLength(1);
    expect(fleets()[0].querySelector('a[href^="tel:"]')!.getAttribute('href')).toBe('tel:+256700555666');
    await press(t('tower.reach.noAnswer'));
    expect(acts).toContain('no-answer {"party":"fleet","of":"did:near"}');
    // There is no driver to ask.
    expect(button(t('tower.reach.ask'))).toBeUndefined();
  });

  it('and where no fleet of that country fits it, that is said', async () => {
    row = { ...CASE, kind: 'Load_Not_Taken', severity: 'medium' };
    reach = { parties: [{ party: 'sender', name: '', held: false }], load: { freightId: 'frt_1', code: 'FRT-TEST1', status: 'available', from: 'Ntinda', to: 'Entebbe', offeredSince: at(3) }, canAsk: false, canSay: false };
    await openCase();
    expect(panel().textContent).toContain(t('tower.reach.fleets.none'));
    expect(panel().textContent).toContain(t('tower.reach.noNumberSender'));
    expect(panel().querySelector('[data-reach-load]')!.textContent).toContain(t('tower.reach.load.rate'));
  });

  it('a case with nobody to call has no such part', async () => {
    reach = { parties: [], canAsk: false, canSay: false };
    await openCase();
    expect(host.querySelector('[data-case-reach]')).toBeNull();
  });
});
