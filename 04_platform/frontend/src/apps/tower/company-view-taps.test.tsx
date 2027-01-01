// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import { ConsolePhoneNav, ConsoleRail } from './ConsoleNav';
import { COMPANY_SCREENS, SCREEN_META, companyGroupsFor } from './nav';
import { openCompanyOf, waitingAt, waitingFor, type HappeningFacts } from './companyView';
import { runTowerApp, settle, standInServer } from './hookHarness';
import { clearCreds } from './api';
import { CompaniesScreen } from './screens/CompaniesScreen';
import { CHANGES_SHOWN, CompanyHappeningScreen } from './screens/CompanyHappeningScreen';
import { CompanyPeopleScreen } from './screens/CompanyPeopleScreen';
import { RatesScreen } from './screens/RatesScreen';
import type { Screen, TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-25 — ONE COMPANY, OPENED, WITH A SIDEBAR OF ITS OWN (the owner: "Why under rates and tax. I propose that opening 1
 * new company would come with it's own sidebar and show everything related to what is happening."). Who can sign in for a
 * company sat at the foot of "Rates & tax", behind a chooser, and only for a trading company of ours. Tapped through here:
 * a company's card has one way in; the sidebar becomes that company's pages with the way back first; its people have a
 * page for every kind of company and for its own administrator; what waits on somebody there is said, each line opening
 * the page it is seen to on; and the console keeps ONE open company, whichever page opened it.
 */
const KE = { entityId: 'ent_ke', name: 'Kilima Logistics', kind: 'sister' as const, jurisdiction: 'KE', currency: 'KES', status: 'active' as const };
const PARTNER = { entityId: 'ent_pt', name: 'Pwani Carriers', kind: 'partner' as const, jurisdiction: 'KE', currency: 'KES', status: 'active' as const };
const GROUP = { entityId: 'ent_grp', name: 'SeeBuyGet Group', kind: 'group' as const };
const EVERY: Screen[] = [...COMPANY_SCREENS, 'companies', 'ledger', 'network', 'staff'];
const label = (s: Screen) => t(SCREEN_META[s].labelKey);

let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
});
const text = () => host.textContent ?? '';
const button = (words: string) => [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim() === words) as HTMLButtonElement | undefined;
const staffWho = (roles: string[]) => ({ mode: 'operator', name: 'Amina Otieno', named: true, roles, countries: ['*'] });

describe('a company’s own sidebar', () => {
  const links = () => [...host.querySelectorAll('.cons__railitem')].map((b) => b.textContent?.trim() ?? '');
  const rail = (kind: 'group' | 'sister' | 'partner', screen: Screen, back = true) => {
    const onGo = vi.fn();
    const onBack = back ? vi.fn() : undefined;
    act(() => {
      render(<ConsoleRail groups={companyGroupsFor(EVERY, kind)} screen={screen} counts={{}} onGo={onGo} company={{ name: 'Kilima Logistics', backLabel: label('companies'), onBack, head: <b class="twr-railco__name">Kilima Logistics</b> }} />, host);
    });
    return { onGo, onBack };
  };

  it('the way back first, the company named, then every page of it at once — nothing behind a fold', async () => {
    const { onGo, onBack } = rail('sister', 'cohappening');
    expect(host.querySelectorAll('.cons__railfold').length).toBe(0);
    expect(links()).toEqual([label('companies'), ...COMPANY_SCREENS.map(label)]);
    expect(host.querySelector('nav')?.getAttribute('aria-label')).toBe('Kilima Logistics');
    expect(host.querySelector('.twr-railco__name')?.textContent).toBe('Kilima Logistics');
    // The way back is told apart from the pages, and is no page: it is never the one marked as open.
    const back = host.querySelector<HTMLButtonElement>('.twr-railback')!;
    expect(back.textContent?.trim()).toBe(label('companies'));
    expect(back.getAttribute('aria-current')).toBeNull();
    expect(host.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe(label('cohappening'));
    await act(() => tap(back));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onGo).not.toHaveBeenCalled();
    const people = [...host.querySelectorAll<HTMLButtonElement>('.cons__railitem')].find((b) => b.textContent?.trim() === label('copeople'))!;
    await act(() => tap(people));
    expect(onGo).toHaveBeenCalledWith('copeople');
  });

  it('a partner’s and the mother company’s pages are their own: fewer, and their people among them', () => {
    rail('partner', 'copeople');
    expect(links()).toEqual([label('companies'), label('cohappening'), label('copeople'), label('company'), label('rates'), label('zones'), label('money')]);
    rail('group', 'copeople');
    expect(links()).toEqual([label('companies'), label('cohappening'), label('copeople'), label('money')]);
  });

  it('somebody with nowhere to go back to is offered no way back', () => {
    rail('sister', 'money', false);
    expect(host.querySelector('.twr-railback')).toBeNull();
    expect(links()).toEqual(COMPANY_SCREENS.map(label));
  });

  it('on a narrow screen the bar’s first place is the way back', async () => {
    const onGo = vi.fn();
    const onBack = vi.fn();
    act(() => {
      render(<ConsolePhoneNav groups={companyGroupsFor(EVERY, 'group')} screen="cohappening" counts={{}} onGo={onGo} company={{ name: 'SeeBuyGet Group', backLabel: label('companies'), onBack }} />, host);
    });
    const places = [...host.querySelectorAll<HTMLButtonElement>('.bnav button')];
    expect(places.map((b) => b.getAttribute('aria-label'))).toEqual([label('companies'), label('cohappening'), label('copeople'), label('money')]);
    await act(() => tap(places[0]));
    expect(onBack).toHaveBeenCalledTimes(1);
    await act(() => tap(places[2]));
    expect(onGo).toHaveBeenCalledWith('copeople');
  });
});

describe('the companies: one way in to each', () => {
  const pricing = { lanes: [] };
  const books = { entityId: 'x', integrity: { balanced: true, drift: 0 }, coverage: { currency: 'KES', held: 5, lent: 0, owed: 1, cover: 4 } };
  const stateFor = (roles: string[]) =>
    ({
      who: staffWho(roles),
      entities: [GROUP, KE, PARTNER],
      companies: [GROUP, KE, PARTNER].map((entity) => ({ entity, pricing: roles.includes('admin') ? pricing : null, books: roles.includes('money') ? books : null })),
      expiring: null, catalogue: null, done: null, queueError: null, loading: false,
    }) as unknown as TowerState;
  const draw = async (roles: string[]) => {
    const actions = { enterCompany: vi.fn(async () => undefined), openCompany: vi.fn(), go: vi.fn(), chooseEntity: vi.fn() } as unknown as TowerActions;
    await act(async () => render(<CompaniesScreen state={stateFor(roles)} actions={actions} />, host));
    return actions;
  };

  it('each card opens its company with one button, the mother company too — and no button opens one page of it', async () => {
    const actions = await draw(['admin', 'money']);
    const cards = [...host.querySelectorAll('.twr-card')];
    expect(cards).toHaveLength(3);
    for (const [i, entity] of [GROUP, KE, PARTNER].entries()) {
      const buttons = [...cards[i].querySelectorAll('button')].map((b) => b.textContent?.trim());
      expect(buttons, entity.name).toEqual([t('tower.companies.open', { name: entity.name })]);
    }
    await act(() => tap(button(t('tower.companies.open', { name: PARTNER.name }))!));
    expect(actions.enterCompany).toHaveBeenCalledWith('ent_pt');
    expect(actions.chooseEntity).not.toHaveBeenCalled();
    expect(actions.go).not.toHaveBeenCalled();
  });

  it('somebody who holds neither administration nor the money is shown neither, never “could not be read” — and is offered no company to create', async () => {
    await draw(['vetting']);
    expect(text()).not.toContain(t('tower.companies.noPricing'));
    expect(text()).not.toContain(t('tower.companies.noBooks'));
    expect(text()).not.toContain(t('tower.companies.createTitle'));
    expect(button(t('tower.companies.open', { name: KE.name }))).toBeTruthy();
    await act(async () => render(null, host));
    await draw(['admin']);
    expect(text()).toContain(t('tower.companies.createTitle'));
    expect(text()).not.toContain(t('tower.companies.noBooks'));
  });
});

describe('people and sign-ins, a page of every company', () => {
  const admin = { adminId: 'adm_1', name: 'Wanjiru Kamau', email: 'wanjiru@example.test', createdAt: '2026-12-01T08:00:00.000Z' };
  const never = () => new Promise(() => undefined);
  const actionsFor = () =>
    ({
      client: () => ({ api: new Proxy({ partnerMembers: async () => ({ data: { items: [], joined: 0 }, error: null }) } as Record<string, unknown>, { get: (o, k: string) => o[k] ?? never }), client: { sbg: { request: never } } }),
      addAdmin: vi.fn(async () => undefined),
      revokeAdmin: vi.fn(async () => undefined),
      dismissNewAdmin: vi.fn(),
      go: vi.fn(),
    }) as unknown as TowerActions;
  const stateFor = (entity: typeof KE | typeof PARTNER | typeof GROUP | null, who: unknown, admins: unknown[] | null = [admin]) =>
    ({ who, entities: entity ? [entity] : [], entityId: entity?.entityId ?? null, admins, saveError: null, newAdmin: null, busyId: null, catalogue: null }) as unknown as TowerState;
  const draw = async (state: TowerState, actions = actionsFor()) => {
    await act(async () => render(<CompanyPeopleScreen state={state} actions={actions} />, host));
    await act(async () => void (await new Promise((r) => setTimeout(r, 10))));
    return actions;
  };
  const type = async (input: HTMLInputElement, value: string) => {
    await act(async () => {
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('for a company of ours, a local partner and the mother company alike: the list open, and somebody added from it', async () => {
    for (const entity of [KE, PARTNER, GROUP]) {
      const actions = await draw(stateFor(entity, staffWho(['admin'])));
      expect(host.querySelector('h1.cons__title')?.textContent, entity.name).toBe(label('copeople'));
      expect(host.querySelector('.cons__lede')?.textContent).toBe(t('tower.copeople.lede'));
      // Open without a tap: the list is the page.
      expect(text()).toContain('Wanjiru Kamau');
      await act(() => tap(button(t('tower.admins.add'))!));
      const [name, email] = [...host.querySelectorAll<HTMLInputElement>('input.cinput')];
      await type(name, 'Daniel Kiptoo');
      await type(email, 'daniel@example.test');
      await act(() => tap(button(t('tower.admins.create'))!));
      expect(actions.addAdmin, entity.name).toHaveBeenCalledWith(entity.entityId, 'daniel@example.test', 'Daniel Kiptoo');
      await act(() => tap(button(t('tower.admins.revoke'))!));
      expect(actions.revokeAdmin).toHaveBeenCalledWith(entity.entityId, 'adm_1');
      await act(async () => render(null, host));
    }
  });

  it('a partner’s people in the Partner app are on its page too, and on no other company’s', async () => {
    await draw(stateFor(PARTNER, staffWho(['admin'])));
    expect(text()).toContain(t('tower.partner.people.title'));
    await act(async () => render(null, host));
    await draw(stateFor(KE, staffWho(['admin'])));
    expect(text()).not.toContain(t('tower.partner.people.title'));
  });

  it('a company’s own administrator adds a colleague here; what is staff’s alone is not shown to them', async () => {
    const actions = await draw(stateFor(KE, { mode: 'company', name: 'Wanjiru Kamau', entityId: 'ent_ke' }));
    expect(host.querySelector('.cons__lede')?.textContent).toBe(t('tower.copeople.ledeOwn'));
    expect(button(t('tower.admins.add'))).toBeTruthy();
    expect(text()).not.toContain(t('tower.admins.staffOnly'));
    expect(button(t('tower.staff.title'))).toBeUndefined();
    expect(actions.go).not.toHaveBeenCalled();
  });

  it('says where SeeBuyGet’s own staff are kept, to whoever keeps them', async () => {
    const actions = await draw(stateFor(KE, staffWho(['admin'])));
    await act(() => tap(button(t('tower.staff.title'))!));
    expect(actions.go).toHaveBeenCalledWith('staff');
  });

  it('no company open: said, with the way to the companies — never the people of the company looked at before', async () => {
    const actions = await draw(stateFor(null, staffWho(['admin'])));
    expect(text()).toContain(t('tower.co.none.title'));
    expect(text()).not.toContain('Wanjiru Kamau');
    await act(() => tap(button(label('companies'))!));
    expect(actions.go).toHaveBeenCalledWith('companies');
  });
});

describe('what is on which page', () => {
  const read = (f: string) => readFileSync(`src/apps/tower/screens/${f}`, 'utf8');

  it('Rates & tax holds no sign-ins and no chooser; the rules for shops, hubs and carriers are a page of their own', async () => {
    const rates = read('RatesScreen.tsx');
    expect(rates).not.toMatch(/Administrators|LoginsTakenAway|EntityPicker|tower\.rates\.pickSister/);
    expect(rates).toContain("part === 'rules'");
    // Drawn with no company open, either part says so and draws no table of some other company's.
    const state = { who: staffWho(['admin']), entities: [], entityId: null, pricing: null, error: null } as unknown as TowerState;
    const actions = { go: vi.fn(), client: () => null } as unknown as TowerActions;
    for (const part of ['prices', 'rules'] as const) {
      await act(async () => render(<RatesScreen state={state} actions={actions} part={part} />, host));
      expect(text(), part).toContain(t('tower.co.none.title'));
      expect(host.querySelector('table')).toBeNull();
      await act(async () => render(null, host));
    }
  });

  it('one company’s money page holds no chooser and nothing of the network’s; its record holds no chooser and no money', () => {
    const money = read('MoneyScreen.tsx');
    expect(money).not.toMatch(/EntityPicker|NetworkLedger|ClosedFleetsHeld/);
    for (const fold of ['PartnerOwedFold', 'PartnerStatementsFold', 'PartnerChecksFold', 'PartnerPaymentFold']) expect(money, fold).toContain(`<${fold} `);
    const record = read('CompanyRecordScreen.tsx');
    expect(record).not.toMatch(/tower\.company\.choose|PartnerOwedFold|PartnerStatementsFold|PartnerChecksFold|PartnerPaymentFold|PartnerPeopleFold/);
    const ledger = read('LedgerScreen.tsx');
    expect(ledger).toContain('<NetworkLedger state={state} />');
    expect(ledger).toContain('<ClosedFleetsHeld ');
  });

  it('zones, zone prices and the hubs’ density are of the company that is open, with no chooser of their own', () => {
    for (const f of ['ZonesScreen.tsx', 'ZonePricesScreen.tsx', 'HubDensityScreen.tsx']) {
      const src = read(f);
      expect(src, f).not.toContain('tower.zones.choose');
      expect(src, f).toContain('const entityId = sisters.find((s) => s.entityId === state.entityId)?.entityId ?? null;');
    }
  });
});

describe('what waits on somebody at a company', () => {
  const view = {
    entity: { ...KE, status: 'draft' as const },
    readiness: { entityId: 'ent_ke', ready: false, items: [{ key: 'a', met: true, label: 'a' }, { key: 'b', met: false, label: 'b' }, { key: 'c', met: false, label: 'c' }], warnings: [{ key: 'w', met: false, label: 'w' }, { key: 'x', met: true, label: 'x' }] },
    expiring: [{ lapsed: true, daysLeft: -2 }, { lapsed: false, daysLeft: 9 }, { lapsed: false, daysLeft: 3 }, { lapsed: false, daysLeft: 40 }],
    reports: [{ state: 'open' }, { state: 'dismissed' }],
  } as unknown as HappeningFacts['view'];
  const short = { entityId: 'ent_ke', integrity: { balanced: false, drift: 12 }, coverage: { currency: 'KES', held: 100, lent: 0, owed: 350, cover: -250 } };
  const payouts = [{ payoutId: 'p1', status: 'requested' }, { payoutId: 'p2', status: 'submitted' }, { payoutId: 'p3', status: 'settled' }, { payoutId: 'p4', status: 'failed' }];
  const all: HappeningFacts = { view, admins: [], takeOuts: 2, books: short, payouts, staff: true };

  it('says each thing once, in the order a company is read: can it work, can anybody sign in, then its money — each with its page', () => {
    const lines = waitingAt(all, t);
    expect(lines.map((l) => [l.key, l.tone, l.page])).toEqual([
      ['notReady', 'warn', 'company'],
      ['lapsed', 'bad', 'company'],
      ['lapsing', 'warn', 'company'],
      ['reports', 'warn', 'company'],
      ['warnings', 'warn', 'company'],
      ['nobody', 'warn', 'copeople'],
      ['drift', 'bad', 'money'],
      ['short', 'bad', 'money'],
      ['takeOuts', 'warn', 'money'],
      ['payouts', 'warn', 'money'],
    ]);
    const said = Object.fromEntries(lines.map((l) => [l.key, l.text]));
    expect(said.notReady).toBe(t('tower.happening.w.notReady', { met: 1, total: 3 }));
    expect(said.lapsed).toBe(t('tower.happening.w.lapsed', { n: 1 }));
    expect(said.lapsing).toBe(t('tower.happening.w.lapsing', { n: 2 }));
    expect(said.reports).toBe(t('tower.happening.w.reports', { n: 1 }));
    expect(said.warnings).toBe(t('tower.happening.w.warnings', { n: 1 }));
    expect(said.nobody).toBe(t('tower.admins.fold.none'));
    expect(said.short).toBe(t('tower.happening.w.short', { amount: '250.00 KES' }));
    expect(said.takeOuts).toBe(t('tower.happening.w.takeOuts', { n: 2 }));
    // Raised and not sent, sent and not said to be paid: two. A paid one and a failed one wait on nobody.
    expect(said.payouts).toBe(t('tower.happening.w.payouts', { n: 2 }));
  });

  it('says nothing from what was not read, and nothing where nothing waits', () => {
    expect(waitingAt({ view: null, admins: null, takeOuts: null, books: null, payouts: null, staff: true }, t)).toEqual([]);
    const fine: HappeningFacts = {
      view: { entity: KE, readiness: { entityId: 'ent_ke', ready: true, items: [{ key: 'a', met: true, label: 'a' }] }, expiring: [{ lapsed: false, daysLeft: 200 }], reports: [] } as unknown as HappeningFacts['view'],
      admins: [{}, { revokedAt: '2026-12-01T00:00:00.000Z' }],
      takeOuts: 0,
      books: { entityId: 'ent_ke', integrity: { balanced: true, drift: 0 }, coverage: { currency: 'KES', held: 5, lent: 0, owed: 5, cover: 0 } },
      payouts: [{ payoutId: 'p3', status: 'settled' }],
      staff: true,
    };
    expect(waitingAt(fine, t)).toEqual([]);
    // Every sign-in taken away is nobody able to sign in.
    expect(waitingAt({ ...fine, admins: [{ revokedAt: '2026-12-01T00:00:00.000Z' }] }, t).map((l) => l.key)).toEqual(['nobody']);
  });

  it('a company switched on is not asked for its list again; one that settles in no money is not asked what it holds', () => {
    const on = { ...all, view: { ...view!, entity: KE } };
    expect(waitingAt(on, t).map((l) => l.key)).not.toContain('notReady');
    const noMoney = { ...all, books: { ...short, coverage: { ...short.coverage, currency: '' } } };
    const keys = waitingAt(noMoney, t).map((l) => l.key);
    expect(keys).toContain('drift');
    expect(keys).not.toContain('short');
  });

  it('a company’s own administrator is told of no payout step: those are staff’s to press', () => {
    expect(waitingAt({ ...all, staff: false }, t).map((l) => l.key)).not.toContain('payouts');
  });

  it('a line is said only to somebody who can open its page', () => {
    const lines = waitingAt(all, t);
    expect(waitingFor(lines, (page) => page === 'money').map((l) => l.key)).toEqual(['drift', 'short', 'takeOuts', 'payouts']);
    expect(waitingFor(lines, () => false)).toEqual([]);
  });

  it('the company that is open is the one the list names, and none while the list is unread', () => {
    expect(openCompanyOf({ entities: [GROUP, KE], entityId: 'ent_ke' })?.name).toBe('Kilima Logistics');
    expect(openCompanyOf({ entities: null, entityId: 'ent_ke' })).toBeNull();
    expect(openCompanyOf({ entities: [GROUP], entityId: 'ent_ke' })).toBeNull();
  });
});

describe('the page a company opens on', () => {
  const change = (i: number) => ({ at: `2026-12-${String(10 + i).padStart(2, '0')}T09:00:00.000Z`, by: 'Amina Otieno', byStaff: true, what: `Field ${i}`, from: '', to: `Value ${i}` });
  const record = {
    entity: { ...KE, status: 'draft' },
    keeper: 'staff',
    record: {},
    readiness: { entityId: 'ent_ke', ready: false, items: [{ key: 'a', met: true, label: 'a' }, { key: 'b', met: false, label: 'b' }] },
    documents: [], obligations: [], lapses: [], expiring: [], reports: [],
    changes: Array.from({ length: CHANGES_SHOWN + 3 }, (_, i) => change(i)),
  };
  const books = { entityId: 'ent_ke', integrity: { balanced: false, drift: 12 }, coverage: { currency: 'KES', held: 100, lent: 0, owed: 40, cover: 60 } };
  const draw = async (over: { roles?: string[]; reply?: unknown; reaches?: (page: Screen) => boolean; admins?: unknown[] | null; sound?: boolean; never?: boolean; kind?: string } = {}) => {
    const companyRecord = over.never ? vi.fn(() => new Promise<never>(() => undefined)) : vi.fn(async () => over.reply ?? { data: record, error: null });
    const shopTakeOutsWaiting = vi.fn(async () => ({ data: [{}, {}, {}], error: null }));
    const actions = { client: () => ({ api: { companyRecord, shopTakeOutsWaiting } }), enterCompany: vi.fn(async () => undefined), go: vi.fn() } as unknown as TowerActions;
    const state = { who: staffWho(over.roles ?? ['admin', 'money']), entities: [{ ...KE, status: 'draft', ...(over.kind ? { kind: over.kind } : {}) }], entityId: 'ent_ke', admins: over.admins === undefined ? [] : over.admins, books: over.sound ? { ...books, integrity: { balanced: true, drift: 0 } } : books, payouts: [], catalogue: null, readAt: 1 } as unknown as TowerState;
    await act(async () => render(<CompanyHappeningScreen state={state} actions={actions} reaches={over.reaches ?? (() => true)} />, host));
    await act(async () => void (await new Promise((r) => setTimeout(r, 10))));
    return { actions, companyRecord, shopTakeOutsWaiting };
  };
  const waiting = () => [...host.querySelectorAll('[data-waiting]')].map((r) => r.getAttribute('data-waiting'));

  it('what waits, each line with the page it opens; what the company is; its money; what changed lately', async () => {
    const { actions, companyRecord } = await draw();
    expect(companyRecord).toHaveBeenCalledWith('ent_ke');
    expect(host.querySelector('h1.cons__title')?.textContent).toBe(label('cohappening'));
    expect(host.querySelector('.cons__lede')?.textContent).toBe(t('tower.happening.lede', { name: 'Kilima Logistics' }));
    expect(waiting()).toEqual(['notReady', 'nobody', 'drift', 'takeOuts']);
    // Every table says what its columns are.
    for (const table of host.querySelectorAll('table')) expect(table.querySelectorAll('thead th').length).toBe(2);
    const row = host.querySelector('[data-waiting="nobody"]')!;
    expect(row.textContent).toContain(t('tower.admins.fold.none'));
    const open = row.querySelector('button')!;
    expect(open.textContent?.trim()).toBe(label('copeople'));
    await act(() => tap(open));
    expect(actions.enterCompany).toHaveBeenCalledWith('ent_ke', 'copeople');
    // What it is, in words: its kind, country, money, state and who keeps its record.
    expect(text()).toContain(t('tower.company.kind.sister'));
    expect(text()).toContain('Kenya');
    expect(text()).toContain(t('tower.company.status.draft'));
    expect(text()).toContain(t('common.seeBuyGetStaff'));
    // Its money, in its own money.
    expect(text()).toContain('100.00 KES');
    expect(text()).toContain(t('tower.companies.drift', { drift: 12 }));
    // The last changes only, with the way to the rest.
    expect(text()).toContain('Field 0: Value 0');
    expect(text()).toContain(`Field ${CHANGES_SHOWN - 1}: Value ${CHANGES_SHOWN - 1}`);
    expect(text()).not.toContain(`Field ${CHANGES_SHOWN}: `);
    const panels = [...host.querySelectorAll('.cons__panel')];
    const changes = panels.find((p) => p.querySelector('.cons__panelt')?.textContent === t('tower.happening.changes.title'))!;
    await act(() => tap(changes.querySelector('.cons__panelhead button') as HTMLButtonElement));
    expect(actions.enterCompany).toHaveBeenCalledWith('ent_ke', 'company');
  });

  // 2027-01-01 — it said "Nobody can sign in yet" right above "Signed in to the Partner app: Done".
  it('a partner’s people sign in to the Partner app: nobody is said to be missing as an administrator of it', async () => {
    await draw({ kind: 'partner', roles: ['vetting'] });
    expect(waiting()).not.toContain('nobody');
    expect(text()).not.toContain(t('tower.admins.fold.none'));
  });

  it('a line whose page this person cannot open is not said to them, and nobody is shown figures that are another role’s', async () => {
    const { shopTakeOutsWaiting } = await draw({ roles: ['vetting'], reaches: (page) => page === 'company', admins: null });
    expect(waiting()).toEqual(['notReady']);
    // The take-outs are read for whoever keeps the money, and for nobody else.
    expect(shopTakeOutsWaiting).not.toHaveBeenCalled();
    expect(text()).not.toContain(t('tower.happening.money.title'));
    expect(text()).not.toContain(t('tower.admins.fold.none'));
  });

  it('a record that could not be read is said, never “nothing waits”', async () => {
    await draw({ reply: { data: null, error: { code: 'NETWORK', status: 0, title: 'NETWORK', detail: '', retryable: true } }, admins: [{}] });
    expect(text()).toContain(t('tower.happening.failed'));
    expect(text()).not.toContain(t('tower.happening.loading'));
    // What else is known still waits, said under it.
    expect(waiting()).toContain('drift');
  });

  it('with nothing else known to wait, a record that could not be read still never says “nothing waits”', async () => {
    await draw({ reply: { data: null, error: { code: 'NETWORK', status: 0, title: 'NETWORK', detail: '', retryable: true } }, admins: [{}], sound: true, roles: ['admin'] });
    expect(text()).toContain(t('tower.happening.failed'));
    expect(waiting()).toEqual([]);
    expect(text()).not.toContain(t('tower.happening.waiting.none'));
  });

  it('while the record is being read it says so, never “nothing waits”', async () => {
    await draw({ never: true, admins: [{}], sound: true, roles: ['admin'] });
    expect(text()).toContain(t('tower.happening.loading'));
    expect(text()).not.toContain(t('tower.happening.waiting.none'));
    expect(text()).not.toContain(t('tower.happening.failed'));
  });
});

describe('the console keeps one open company', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
  });
  afterEach(() => {
    clearCreds();
    vi.unstubAllGlobals();
  });
  const UG = { entityId: 'ent_ug', name: 'SeeBuyGet Uganda', kind: 'sister', jurisdiction: 'UG', currency: 'UGX' };
  const server = () =>
    standInServer({
      entities: { data: [GROUP, KE, UG] },
      pricing: (id: string) => ({ data: { entityId: id, name: id, kind: 'sister', currency: 'KES', lanes: [] } }),
      rateImpact: { data: null },
      admins: (id: string) => ({ data: { items: [{ adminId: `adm_${id}`, name: 'Wanjiru Kamau', email: 'w@example.test' }] } }),
      books: (id: string) => ({ data: { entityId: id, integrity: { balanced: true, drift: 0 }, coverage: { currency: 'KES', held: 1, lent: 0, owed: 0, cover: 1 } } }),
      payouts: { data: { items: [] } },
      funding: { data: { items: [], unmatched: [], held: [] } },
      finance: { data: { floats: [], todayFees: [], recentLedger: [] } },
    });

  it('opening a company lands on what is happening there, with its record, terms, people and money all of that one company', async () => {
    const s = server();
    const app = await runTowerApp(s);
    await settle();
    s.clear();
    await app.act((a) => a.enterCompany('ent_ug'));
    await settle();
    expect(app.state).toMatchObject({ screen: 'cohappening', entityId: 'ent_ug', companyId: 'ent_ug', pricing: { entityId: 'ent_ug' }, books: { entityId: 'ent_ug' }, admins: [{ adminId: 'adm_ent_ug' }] });
    expect(s.called('pricing')).toEqual([['ent_ug']]);
    expect(s.called('admins')).toEqual([['ent_ug']]);
    // Another page of the same company: the page changes, nothing is read again.
    s.clear();
    await app.act((a) => a.enterCompany('ent_ug', 'money'));
    await settle();
    expect(app.state).toMatchObject({ screen: 'money', entityId: 'ent_ug', companyId: 'ent_ug' });
    expect(s.called('pricing')).toEqual([]);
    expect(s.called('books')).toEqual([]);
    await app.stop();
  });

  it('going back to the companies keeps the company that was open; opening a record opens that company', async () => {
    const s = server();
    const app = await runTowerApp(s);
    await settle();
    await app.act((a) => a.enterCompany('ent_ug'));
    await settle();
    // The list is read again there: the first company of ours was put back, so every page changed company.
    await app.act((a) => a.go('companies'));
    await settle();
    expect(app.state).toMatchObject({ screen: 'companies', entityId: 'ent_ug', companyId: 'ent_ug' });
    // A record opened from a list of papers: the company it is of is the open one, terms and money with it.
    s.clear();
    await app.act((a) => a.openCompany('ent_ke'));
    await settle();
    expect(app.state).toMatchObject({ screen: 'company', entityId: 'ent_ke', companyId: 'ent_ke', pricing: { entityId: 'ent_ke' }, admins: [{ adminId: 'adm_ent_ke' }] });
    expect(s.called('pricing')).toEqual([['ent_ke']]);
    await app.stop();
  });

  it('one company’s sign-ins are never left under another’s name while the other is read', async () => {
    const s = server();
    const app = await runTowerApp(s);
    await settle();
    await app.act((a) => a.enterCompany('ent_ke'));
    await settle();
    expect(app.state.admins).toEqual([{ adminId: 'adm_ent_ke', name: 'Wanjiru Kamau', email: 'w@example.test' }]);
    // The other company's read does not come back: nothing of the first is on the screen meanwhile.
    s.answers.pricing = () => new Promise(() => undefined);
    void app.actions.enterCompany('ent_ug');
    await settle();
    expect(app.state).toMatchObject({ entityId: 'ent_ug', admins: null, pricing: null });
    await app.stop();
  });
});
