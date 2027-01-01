// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t, type MessageKey } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { ChecklistItemView } from './checklist';
import { takeStaffAsk } from './staffSteps';
import { LEVEL_DEFAULTS, blankRow, takesGoods, type PresenceCompany, type PresenceLevel, type PresenceProposalRow, type PresenceRow } from './presence';
import { OpenCountrySteps } from './screens/OpenCountrySteps';
import { PresenceScreen } from './screens/PresenceScreen';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-31 — OPENING A COUNTRY, STEP BY STEP, TAPPED THROUGH (OpenCountrySteps.tsx; the owner: "opening a country is next"). A small server
 * that keeps the country, and two of us: each act is seen in what comes back to the other. What walking it found is held here: a test list with
 * nobody on it, two colleagues who block each other over the terms, a country opened without a price, and several partners in one country.
 */
const AMINA = 'Amina Otieno';
const BRIAN = 'Brian Kamau';
const inForce = (item: 'unclaimed_goods' | 'criminal_record') => ({ item, state: 'done', current: { value: item === 'criminal_record' ? { asked: [] } : { keptDays: 30, notice: 'app', after: 'kept', shopDoes: 'keep' }, source: 'The law', by: BRIAN, at: '2026-12-30T08:00:00Z', mine: false }, changes: [] }) as unknown as ChecklistItemView;
const TERMS = { title: 'Terms of use · Ghana', company: 'SeeBuyGet Ghana' };

describe('opening a country, step by step', () => {
  let host: HTMLElement;
  let me: string;
  let calls: Array<[string, ...unknown[]]>;
  let row: PresenceRow;
  let proposal: (PresenceProposalRow & { by: string }) | null;
  let laws: ChecklistItemView[];
  let testers: string[];
  let staff: string[];
  let terms: string | null;
  let unmet: string[];
  let priced: boolean;
  let priceable: boolean;
  let registered: number;
  let refuse: Record<string, string>;
  let actions: TowerActions;
  let onLeave: ReturnType<typeof vi.fn>;

  const no = (detail: string) => ({ error: { code: 'INVALID_STATE', status: 409, detail, message: detail } });
  const firm = (over: Partial<PresenceCompany> = {}): PresenceCompany => ({ entityId: 'sbg-gh', name: 'SeeBuyGet Ghana', kind: 'sister', status: 'draft', ready: !unmet.length, ...over });
  const readBy = (p: typeof proposal): PresenceProposalRow[] => (p ? [{ ...p, mine: p.by === me, ...(p.publishes ? { publishes: { ...p.publishes, writtenBy: terms!, mine: terms === me } } : {}) }] : []);

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    me = AMINA;
    calls = [];
    row = blankRow('GH');
    proposal = null;
    laws = [];
    testers = [];
    staff = [AMINA, BRIAN];
    terms = null;
    unmet = [];
    priced = false;
    priceable = true;
    registered = 0;
    refuse = {};
    onLeave = vi.fn();
    const act1 = (name: string, does: (...a: never[]) => unknown) => async (...args: unknown[]) => {
      calls.push([name, ...args]);
      if (refuse[name]) return no(refuse[name]);
      return (does(...(args as never[])) as object | undefined) ?? { data: {} };
    };
    const answers: Record<string, unknown> = {
      presence: async () => ({ data: { items: row.recorded || row.companies ? [{ ...row, testers: testers.length }] : [] } }),
      presenceProposals: async () => ({ data: { items: readBy(proposal) } }),
      countryCatalogue: async () => ({ data: { items: [{ code: 'GH', name: 'Ghana', currency: 'GHS', languages: ['en'], priceable, spoken: true }] } }),
      countryChecklist: async () => ({ data: { country: 'GH', items: laws, settings: [], done: laws.length, total: 2, complete: laws.length === 2 } }),
      countryChecklists: async () => ({ data: { items: [] } }),
      presenceTesters: async () => ({ data: { testers: testers.map((name, i) => ({ phoneHash: `h-${i}`, ending: '567', name, role: 'shop', addedBy: AMINA, addedAt: '2026-12-31T08:00:00Z' })), log: [] } }),
      addPresenceTester: act1('tester', (_c: string, b: { name: string }) => void testers.push(b.name)),
      presenceImpact: async () => ({ data: { registered: { shops: registered, hubs: 0, drivers: 0, fleets: 0, vendors: 0, partners: 0, corporates: 0 } } }),
      staff: async () => ({ data: { items: staff.map((name) => ({ name, roles: ['admin'] })) } }),
      companyRecord: async (id: string) => {
        const c = row.companies?.find((x) => x.entityId === id) ?? firm();
        return { data: { entity: { ...c, entityId: id, jurisdiction: 'GH' }, record: { representatives: [], beneficialOwners: [], taxRegistrations: [], bankAccounts: [], licences: [], insurance: [], obligations: [] }, documents: [], obligations: [], lapses: [], changes: [], readiness: { ready: !unmet.length, items: unmet.map((key) => ({ key, met: false, label: key })), warnings: [] } } };
      },
      documents: async () => ({ data: { items: [{ kind: 'terms', country: 'GH', ...(terms ? { pending: { writtenBy: terms, mine: terms === me } } : {}) }] } }),
      termsDraft: async () => ({ data: {} }),
      zones: async () => ({ data: { scheduled: [], groups: [], outside: [] } }),
      priceCards: async () => ({ data: { entityId: 'sbg-gh', currency: 'GHS', settings: {}, zoneMaps: [], mode: 'fixed', pending: [], history: [], costs: [], ...(priced ? { inForce: { version: 1, kind: 'fixed', effectiveFrom: '2026-12-31T08:00:00Z' } } : {}) } }),
      setPresence: act1('ask', (_c: string, b: { level: PresenceLevel; testersOnly?: boolean; note?: string }) => {
        const opens = takesGoods(b.level) && !b.testersOnly;
        proposal = { proposalId: `p-${calls.length}`, jurisdiction: 'GH', level: b.level, gains: [], proposedBy: me, by: me, proposedAt: '2026-12-31T09:00:00Z', expiresAt: '2027-01-07T09:00:00Z', status: 'pending', ...(b.note ? { note: b.note } : {}), ...(b.testersOnly === undefined ? {} : { testersOnly: b.testersOnly }), ...(opens ? { opensToPublic: true } : {}), ...(terms && b.level === 'established' ? { publishes: TERMS } : {}) };
      }),
      declinePresence: act1('no', () => void (proposal = null)),
      approvePresence: act1('approve', () => {
        if (proposal!.publishes && terms === me) return no('Whoever wrote the terms cannot approve this');
        row = { ...row, level: proposal!.level, capabilities: { ...LEVEL_DEFAULTS[proposal!.level] }, recorded: true, testersOnly: Boolean(proposal!.testersOnly), ...(takesGoods(proposal!.level) ? { openedAt: '2026-12-31T10:00:00Z' } : {}), companies: row.companies?.map((c) => ({ ...c, status: 'active' as const })) };
        proposal = null;
        if (row.companies) terms = null;
        return undefined;
      }),
    };
    const api = new Proxy({}, { get: (_o, k) => answers[k as string] ?? (() => new Promise(() => undefined)) });
    const client = { api };
    actions = {
      client: () => client,
      go: vi.fn(),
      refresh: vi.fn(),
      open: vi.fn(),
      setPresenceForm: vi.fn(),
      chooseEntity: vi.fn(async () => undefined),
      enterCompany: vi.fn(async () => undefined),
      createCompany: vi.fn(async (kind: 'sister' | 'partner', _code: string, name: string) => {
        const made = firm({ kind, name, entityId: `new-${kind}`, ready: false });
        row = { ...row, companies: [...(row.companies ?? []), made] };
        return made.entityId;
      }),
    } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });

  const settle = (ms = 20) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const stateOf = () => ({ screen: 'presence', who: { mode: 'operator', name: me, named: true, roles: ['admin', 'vetting'] }, admins: [], newAdmin: null, adminLink: null, catalogue: [{ code: 'GH', name: 'Ghana' }, { code: 'NL', name: 'Netherlands' }], interest: [{ country: 'GH', waiting: 3 }], entities: [], busyId: null, queueError: null, saveError: null, companies: [], entityId: null }) as unknown as TowerState;
  const open = async (who = AMINA) => {
    me = who;
    await act(async () => render(null, host));
    await act(async () => render(<OpenCountrySteps state={stateOf()} actions={actions} code="GH" onLeave={onLeave} />, host));
    await settle();
  };
  const button = (words: string) => [...host.querySelectorAll('button')].find((x) => x.textContent?.trim() === words) as HTMLButtonElement | undefined;
  const press = async (words: string) => {
    const b = button(words);
    expect(b, `the button “${words}”`).toBeTruthy();
    expect(b!.disabled, `“${words}” can be pressed`).toBe(false);
    await tap(b!);
    await settle();
  };
  const type = async (el: Element | null | undefined, value: string) => {
    expect(el).toBeTruthy();
    await act(async () => {
      (el as HTMLInputElement).value = value;
      el!.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const step = async (key: MessageKey) => {
    await tap([...host.querySelectorAll('.twr-steps__item')].find((b) => b.querySelector('.twr-steps__name')?.textContent === t(key))!);
    await settle();
  };
  const here = () => host.querySelector('.twr-steps__item--here .twr-steps__name')?.textContent;
  const stateOfStep = (key: MessageKey) => [...host.querySelectorAll('.twr-steps__item')].find((b) => b.querySelector('.twr-steps__name')?.textContent === t(key))?.className.match(/item--(\w+)/)?.[1];
  const text = () => host.textContent ?? '';
  const made = (name: string) => calls.filter(([n]) => n === name);
  /** Ghana with a company of ours, everything in order but what a test changes. */
  const nearlyThere = () => {
    row = { ...blankRow('GH'), level: 'coming', capabilities: { ...LEVEL_DEFAULTS.coming }, recorded: true, companies: [firm()] };
    laws = [inForce('unclaimed_goods'), inForce('criminal_record')];
  };

  it('from nothing: how we work there is chosen first, sign-ups are asked for by one and approved by another', async () => {
    await open();
    expect(here()).toBe(t('tower.oc.country'));
    expect(text()).toContain(t('tower.oc.f.askingN', { n: 3 }));
    // Nothing is gone on with before it is said how we work there.
    expect(button(t('common.next'))).toBeUndefined();
    await tap(host.querySelectorAll('.twr-choice')[0]);
    expect(host.querySelectorAll('.twr-choice')[0].getAttribute('aria-checked')).toBe('true');
    await press(t('common.next'));
    expect(here()).toBe(t('tower.oc.signups'));
    // What it changes stands above the button, in the same five questions as everywhere, and who can approve it by name.
    for (const k of ['what', 'who', 'when', 'told', 'undo'] as const) expect(host.querySelector('.twr-before')?.textContent).toContain(t(`tower.steps.b.${k}`));
    expect(text()).toContain(t('tower.oc.d.whenBy', { names: BRIAN }));
    await type(host.querySelector('#oc-note'), 'The shops of Accra asked');
    await press(t('tower.zp.start.ask'));
    expect(made('ask')[0]).toEqual(['ask', 'GH', { level: 'coming', overrides: {}, note: 'The shops of Accra asked', by: AMINA }]);
    expect(text()).toContain(t('tower.oc.d.mine'));
    expect(stateOfStep('tower.oc.signups')).toBe('waits');
    // Whoever asked is never offered its approval.
    expect(button(t('tower.presence.approve'))).toBeUndefined();

    await open(BRIAN);
    expect(here()).toBe(t('tower.oc.signups'));
    expect(text()).toContain('The shops of Accra asked');
    await press(t('tower.presence.approve'));
    expect(stateOfStep('tower.oc.signups')).toBe('done');
    expect(text()).toContain(t('tower.oc.d.approved'));
    // Nothing done yet says how we work there: that is asked again, and the sign-ups are behind it.
    await open(AMINA);
    expect(here()).toBe(t('tower.oc.country'));
    await tap(host.querySelectorAll('.twr-choice')[0]);
    await press(t('common.next'));
    expect(here()).toBe(t('tower.oc.rules'));
  });

  it('what comes first is said, each with the way to it, and nothing can be asked before', async () => {
    row = { ...blankRow('GH'), companies: [firm()] };
    unmet = ['legal_name'];
    priceable = false;
    await open();
    await step('tower.oc.test');
    expect(text()).toContain(t('tower.oc.d.first'));
    expect(text()).toContain(t('tower.oc.need.rate', { currency: 'GHS' }));
    expect(text()).toContain(t('tower.oc.need.rules', { country: 'Ghana' }));
    expect(text()).toContain(t('tower.oc.need.company', { company: 'SeeBuyGet Ghana' }));
    expect(text()).toContain(t('tower.oc.need.testers'));
    expect(button(t('tower.zp.start.ask'))).toBeUndefined();
    await tap(withText(host, '.twr-notyet button', t('tower.oc.rules')));
    await settle();
    expect(here()).toBe(t('tower.oc.rules'));
    await step('tower.oc.test');
    // 2027-01-01 — its rate is asked for right here, in the steps of its own, and left again to this country, where it was.
    await tap(withText(host, '.twr-notyet button', t('tower.nav.fxrates')));
    await settle();
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.fx.title', { currency: 'GHS' }));
    expect(onLeave).not.toHaveBeenCalled();
    await tap(button(t('tower.steps.leave')));
    await settle();
    expect(here()).toBe(t('tower.oc.test'));
  });

  it('testers only: asked for once somebody is on the list; not approved any more when the last one was taken off since', async () => {
    nearlyThere();
    await open();
    expect(here()).toBe(t('tower.oc.prices'));
    await step('tower.oc.test');
    expect(button(t('tower.zp.start.ask'))).toBeUndefined();
    const fields = host.querySelectorAll<HTMLInputElement>('#oc-testers input');
    await type(fields[0], '+233201234567');
    await type(fields[1], 'Kofi');
    await press(t('tower.presence.testers.add'));
    expect(testers).toEqual(['Kofi']);
    await press(t('tower.zp.start.ask'));
    expect(made('ask')[0][2]).toMatchObject({ level: 'established', testersOnly: true });

    testers = [];
    await open(BRIAN);
    expect(here()).toBe(t('tower.oc.test'));
    expect(text()).toContain(t('tower.oc.need.testers'));
    expect(button(t('tower.presence.approve'))!.disabled).toBe(true);
    testers = ['Kofi'];
    await open(BRIAN);
    // The company goes on with the same approval: said before it is pressed.
    expect(host.querySelector('.twr-before')?.textContent).toContain(t('tower.oc.b.ownOn', { company: 'SeeBuyGet Ghana' }));
    await press(t('tower.presence.approve'));
    expect(stateOfStep('tower.oc.test')).toBe('done');
    expect(text()).toContain(t('tower.oc.te.done', { country: 'Ghana', n: 1 }));
  });

  it('whoever wrote the terms cannot approve them: with two of us that is said before it is asked, and one press turns it round', async () => {
    nearlyThere();
    terms = BRIAN;
    testers = ['Kofi'];
    await open();
    await step('tower.oc.open');
    expect(text()).toContain(t('tower.oc.d.stuck', { who: BRIAN }));
    expect(button(t('tower.zp.start.ask'))).toBeUndefined();
    // With a third one of us it can be asked, and it is said who cannot approve it.
    staff = [AMINA, BRIAN, 'Zawadi'];
    await open();
    await step('tower.oc.open');
    expect(text()).toContain(t('tower.oc.d.writer', { who: BRIAN }));
    expect(text()).toContain(t('tower.oc.d.whenBy', { names: 'Zawadi' }));
    await press(t('tower.zp.start.ask'));

    // The writer opens it: no approval that would be refused, but a request of their own in its place, which the other approves.
    await open(BRIAN);
    expect(button(t('tower.presence.approve'))).toBeUndefined();
    expect(text()).toContain(t('tower.oc.d.wrote', { who: AMINA }));
    await press(t('tower.oc.d.swap'));
    expect(calls.slice(-2).map(([n]) => n)).toEqual(['no', 'ask']);
    expect(text()).toContain(t('tower.oc.d.swapped', { who: AMINA }));
    await open(AMINA);
    await press(t('tower.presence.approve'));
    expect(row.level).toBe('established');
  });

  it('a country can be opened without a price of its own: said before it, and still said after', async () => {
    nearlyThere();
    await open();
    await step('tower.oc.open');
    expect(text()).toContain(t('tower.oc.op.noPrices'));
    expect(text()).toContain(t('tower.oc.op.untested', { country: 'Ghana' }));
    await press(t('tower.zp.start.ask'));
    await open(BRIAN);
    await press(t('tower.presence.approve'));
    expect(text()).toContain(t('tower.oc.op.done', { country: 'Ghana' }));
    expect(text()).toContain(t('tower.oc.op.noPrices'));
    priced = true;
    await open(BRIAN);
    await step('tower.oc.open');
    expect(text()).not.toContain(t('tower.oc.op.noPrices'));
    // Everybody is in: a test would shut them out, and is not offered.
    await step('tower.oc.test');
    expect(text()).toContain(t('tower.oc.te.public', { country: 'Ghana' }));
    expect(button(t('tower.zp.start.ask'))).toBeUndefined();
  });

  it('a request that shuts out everybody but the testers says how many people that is, above its approval', async () => {
    row = { ...blankRow('GH'), level: 'matched', capabilities: { ...LEVEL_DEFAULTS.matched }, recorded: true, openedAt: '2026-10-01T00:00:00Z', companies: [firm()] };
    laws = [inForce('unclaimed_goods'), inForce('criminal_record')];
    testers = ['Kofi'];
    registered = 41;
    proposal = { proposalId: 'p-1', jurisdiction: 'GH', level: 'established', gains: [], proposedBy: AMINA, by: AMINA, proposedAt: '2026-12-31T09:00:00Z', expiresAt: '2027-01-07T09:00:00Z', status: 'pending', testersOnly: true };
    await open(BRIAN);
    expect(here()).toBe(t('tower.oc.test'));
    expect(text()).toContain(t('tower.oc.d.shut', { country: 'Ghana', n: 41 }));
  });

  it('“Say no” asks why, and whoever asked is told in those words', async () => {
    row = { ...blankRow('GH') };
    proposal = { proposalId: 'p-1', jurisdiction: 'GH', level: 'coming', gains: [], proposedBy: AMINA, by: AMINA, proposedAt: '2026-12-31T09:00:00Z', expiresAt: '2027-01-07T09:00:00Z', status: 'pending' };
    await open(BRIAN);
    await press(t('tower.oc.d.no'));
    expect(button(t('tower.oc.d.noGo'))!.disabled).toBe(true);
    await type(host.querySelector('#oc-why'), 'Not before the lawyer answered');
    await press(t('tower.oc.d.noGo'));
    expect(made('no')[0]).toEqual(['no', 'p-1', 'Not before the lawyer answered', BRIAN]);
    expect(text()).toContain(t('tower.oc.d.declined', { who: AMINA }));
  });

  it('a refusal is said in its words, and the country is read again: a colleague may have done it meanwhile', async () => {
    await open();
    await tap(host.querySelectorAll('.twr-choice')[0]);
    await press(t('common.next'));
    refuse.ask = 'A change for Ghana waits already.';
    proposal = null;
    const answered = { proposalId: 'p-9', jurisdiction: 'GH', level: 'coming' as const, gains: [], proposedBy: BRIAN, by: BRIAN, proposedAt: '2026-12-31T09:00:00Z', expiresAt: '2027-01-07T09:00:00Z', status: 'pending' as const };
    const b = button(t('tower.zp.start.ask'))!;
    proposal = answered;
    await tap(b);
    await settle();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('A change for Ghana waits already.');
    expect(button(t('tower.presence.approve'))).toBeTruthy();
  });

  it('nobody else who can approve it: said on the first step and before it is asked, with the way to our people', async () => {
    staff = [AMINA];
    await open();
    expect(text()).toContain(t('tower.oc.nobody', { country: 'Ghana' }));
    await tap(host.querySelectorAll('.twr-choice')[0]);
    await press(t('common.next'));
    expect(button(t('tower.zp.start.ask'))).toBeUndefined();
    await tap(withText(host, '.twr-notyet button', t('tower.sf.add')));
    expect(actions.go).toHaveBeenCalledWith('staff');
    // 2027-01-01 — and the steps for a new colleague are asked for, with what this country lacks filled in.
    expect(takeStaffAsk()).toEqual({ start: { countries: ['GH'], roles: ['admin'] } });
  });

  it('several partners in one country: which of them stands in for us is chosen, or a new one put on record', async () => {
    row = { ...blankRow('GH'), companies: [firm({ entityId: 'agent', name: 'Accra Customs Agents', kind: 'partner', ready: false }), firm({ entityId: 'carrier', name: 'Accra Parcels', kind: 'partner', ready: false })] };
    laws = [inForce('unclaimed_goods'), inForce('criminal_record')];
    unmet = ['legal_name'];
    await open();
    expect(here()).toBe(t('tower.oc.company'));
    expect(text()).toContain(t('tower.oc.co.left', { n: 1, company: 'Accra Customs Agents' }));
    const pick = async (words: string) => {
      await tap(host.querySelector('.twr-oc__note button')!);
      await settle();
      await tap([...document.querySelectorAll('button')].filter((b) => b.textContent?.trim().startsWith(words)).pop()!);
      await settle();
    };
    await pick('Accra Parcels');
    expect(text()).toContain(t('tower.oc.co.left', { n: 1, company: 'Accra Parcels' }));
    await pick(t('tower.oc.co.which.new'));
    await type(host.querySelector('#oc-company'), 'Kumasi Couriers');
    await press(t('tower.companies.create'));
    expect(actions.createCompany).toHaveBeenCalledWith('partner', 'GH', 'Kumasi Couriers');
    expect(text()).toContain(t('tower.oc.co.left', { n: 1, company: 'Kumasi Couriers' }));
  });

  it('each line of what the company still needs opens the part it is done in, or the step', async () => {
    nearlyThere();
    laws = [inForce('unclaimed_goods')];
    unmet = ['legal_name', 'registered_address', 'desk_phone', 'checklist:criminal_record'];
    await open();
    await step('tower.oc.company');
    const lines = () => [...host.querySelectorAll('.twr-oc__line')];
    expect(lines()).toHaveLength(4);
    // The first part still to do is open by itself, the others are closed.
    const isOpen = (part: string) => Boolean(host.querySelector(`[data-part="${part}"] .cfold--open`));
    expect([isOpen('legal'), isOpen('addresses')]).toEqual([true, false]);
    await tap(lines()[1]);
    await settle();
    expect([isOpen('legal'), isOpen('addresses')]).toEqual([true, true]);
    await tap(lines()[3]);
    await settle();
    expect(here()).toBe(t('tower.oc.rules'));
  });

  it('a word that can be doubted has its (i), on every step where one can arise', async () => {
    nearlyThere();
    await open();
    for (const key of ['tower.oc.country', 'tower.oc.signups', 'tower.oc.rules', 'tower.oc.test', 'tower.oc.open'] as const) {
      await step(key);
      expect(host.querySelector('.twr-steps__head button'), t(key)).toBeTruthy();
    }
  });
});

describe('Where we operate opens them', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });

  it('the countries somebody began, what waits for the reader first, and any other from the list', async () => {
    const api = new Proxy({}, { get: () => () => new Promise(() => undefined) });
    const actions = { client: () => ({ api }), refresh: vi.fn(), open: vi.fn(), setPresenceForm: vi.fn() } as unknown as TowerActions;
    const rows: PresenceRow[] = [
      { ...blankRow('ZW'), level: 'coming', capabilities: { ...LEVEL_DEFAULTS.coming }, recorded: true },
      { ...blankRow('IE'), level: 'coming', capabilities: { ...LEVEL_DEFAULTS.coming }, recorded: true },
    ];
    const waiting: PresenceProposalRow = { proposalId: 'p', jurisdiction: 'IE', level: 'matched', gains: [], proposedBy: BRIAN, proposedAt: '2026-12-31T09:00:00Z', expiresAt: '2027-01-07T09:00:00Z', status: 'pending', mine: false };
    const catalogue = [{ code: 'IE', name: 'Ireland' }, { code: 'ZW', name: 'Zimbabwe' }, { code: 'BE', name: 'Belgium' }];
    const state = { presence: rows, proposals: [waiting], interest: [], catalogue, openId: null, presenceForm: { level: '', note: '' }, who: { name: AMINA, named: true }, done: null, queueError: null, readAt: null, loading: false, busyId: null } as unknown as TowerState;
    const onSteps = vi.fn();
    await act(async () => render(<PresenceScreen state={state} actions={actions} onSteps={onSteps} />, host));
    const panel = host.querySelector('.twr-oc__lede')!.closest('section')!;
    const on = [...panel.querySelectorAll('button')].filter((b) => b.textContent?.trim() === t('tower.zp.goOn'));
    expect(on.map((b) => b.getAttribute('aria-label'))).toEqual([`${t('tower.zp.goOn')}: Ireland`, `${t('tower.zp.goOn')}: Zimbabwe`]);
    expect(panel.textContent).toContain(t('tower.oc.line.yours'));
    await tap(on[0]);
    expect(onSteps).toHaveBeenLastCalledWith('IE');
    const start = [...panel.querySelectorAll('button')].find((b) => b.textContent?.trim() === t('tower.zp.begin')) as HTMLButtonElement;
    expect(start.disabled).toBe(true);
    await tap(panel.querySelector('.twr-oc__pick button')!);
    await tap([...document.querySelectorAll('button')].filter((b) => b.textContent?.includes('Belgium')).pop()!);
    await tap(start);
    expect(onSteps).toHaveBeenLastCalledWith('BE');
  });

  it('is what the console hands the page', () => {
    const app = readFileSync(join(__dirname, 'app.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(app).toContain('onSteps={setOpening}');
    expect(app).toMatch(/<OpenCountrySteps key=\{opening\}/);
  });
});
