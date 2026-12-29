// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { runHook } from '../../shared/hookHarness';
import { t } from '../../shared/i18n';
import { followLink, linkLeadsTo, resetLaunchForTests } from '../../shared/launch';
import { tap, withText } from '../../shared/taps';
import { useOpenCompanyFromLink, useOpenFromLink } from './openFromLink';
import { canHelp, choiceOf, lookAddress, openAsPartner, practiceKind, practicePartnerAddress, sameChoice, standingState, standingsHint, whereTheyStand, withLead, type ContactView, type StandingRow, type Standings } from './partnerCare';
import { PartnerApplicationsFold } from './screens/PartnerApplicationsFold';
import { PartnerCareBody, PartnersStandingFold } from './screens/PartnerCare';

/*
 * 2026-12-29 — A MEMBER OF OUR STAFF FOR EVERY PARTNER (the owner: "For me it is important that I can assign a staff member to every
 * partner company"). Held to here: only an administrator is offered to choose, among staff who work in the partner's country; the app as
 * the partner sees it opens in a tab at the tap, with the code after the `#`, and only for whoever may; where partners stand is said in
 * words, those that stopped first; a request is taken on with its contact chosen; and a notice opens the company it is about.
 */
let host: HTMLElement;
let opened: Array<{ href: string; closed: boolean }> = [];
beforeEach(() => {
  opened = [];
  vi.stubGlobal('open', (url?: string) => {
    const tab = { href: String(url ?? ''), closed: false };
    opened.push(tab);
    return {
      get closed() {
        return tab.closed;
      },
      close: () => (tab.closed = true),
      location: {
        set href(v: string) {
          tab.href = v;
        },
      },
    };
  });
  window.open = globalThis.open;
});
afterEach(() => {
  if (host) render(null, host);
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  resetLaunchForTests();
});
const flush = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));
const draw = async (node: ComponentChildren) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => render(node, host));
  await flush();
};
const button = (words: string, at: ParentNode = host) => withText(at, 'button', words) as HTMLButtonElement | undefined;
const option = (words: string) => withText(document.body, 'button.crow', words);

const people = [
  { staffId: 'ada', name: 'Ada O.', you: true },
  { staffId: 'ruth', name: 'Ruth N.' },
  { staffId: 'sam', name: 'Sam K.' },
];
const contact = (over: Partial<ContactView> = {}): ContactView => ({ entityId: 'nile', lead: { staffId: 'ruth', name: 'Ruth N.' }, others: [], setBy: 'Ada O.', setAt: '2026-12-20T09:00:00Z', mine: false, mayLook: true, ...over });
const row = (over: Partial<StandingRow> = {}): StandingRow => ({
  entityId: 'nile',
  name: 'Nile Couriers',
  country: 'UG',
  steps: [
    { step: 'invited', done: true, at: '2026-12-10T09:00:00Z' },
    { step: 'joined', done: true, at: '2026-12-11T09:00:00Z' },
    { step: 'papers', done: false, missing: 3 },
    { step: 'prices', done: false },
    { step: 'permission', done: false },
    { step: 'live', done: false },
  ],
  next: 'papers',
  turn: 'partner',
  lastAt: '2026-12-11T09:00:00Z',
  days: 18,
  stuck: true,
  held: false,
  contact: { staffId: 'ruth', name: 'Ruth N.' },
  mine: false,
  mayLook: true,
  ...over,
});
const works = row({ entityId: 'addis', name: 'Addis Courier', country: 'ET', steps: [{ step: 'invited', done: true }, { step: 'live', done: true }], next: undefined, turn: undefined, stuck: false, days: 40, mine: true });
const api = (over: Record<string, unknown> = {}) => ({
  partnerContact: vi.fn(async () => ({ data: contact() })),
  setPartnerContact: vi.fn(async (_id: string, _body: unknown) => ({ data: contact({ lead: { staffId: 'sam', name: 'Sam K.' } }) })),
  partnersStanding: vi.fn(async () => ({ data: { items: [row(), works], stuckDays: 7 } satisfies Standings })),
  partnerLook: vi.fn(async (_id: string) => ({ data: { code: 'pl_abcdefghijklmnopqrstuvwxyz' } }) as unknown),
  ...over,
});

describe('what the console works out', () => {
  it('a form starts from who it is now; for a request, from whoever answers it where they work in its country', () => {
    expect(choiceOf(contact({ others: [{ staffId: 'sam', name: 'Sam K.' }] }))).toEqual({ leadId: 'ruth', otherIds: ['sam'] });
    expect(choiceOf(null, people)).toEqual({ leadId: 'ada', otherIds: [] });
    expect(choiceOf(null, people.slice(1))).toEqual({ leadId: '', otherIds: [] });
    // Somebody who helped and becomes the contact is not both; the contact is not offered as a helper; five is the most in all.
    expect(withLead({ leadId: 'ruth', otherIds: ['sam', 'ada'] }, 'sam')).toEqual({ leadId: 'sam', otherIds: ['ada'] });
    expect(canHelp({ leadId: 'ruth', otherIds: ['ada'] }, people).map((p) => p.staffId)).toEqual(['sam']);
    expect(canHelp({ leadId: 'ruth', otherIds: ['a', 'b', 'c', 'd'] }, people)).toEqual([]);
    expect(sameChoice({ leadId: 'a', otherIds: ['c', 'b'] }, { leadId: 'a', otherIds: ['b', 'c'] })).toBe(true);
  });

  it('where they stand: those on hold, those that stopped, those on their way, those that work — and at which step', () => {
    expect([standingState(row({ held: true })), standingState(row()), standingState(row({ stuck: false })), standingState(works)].map((s) => s.key)).toEqual(['tower.care.state.held', 'tower.care.state.stuck', 'tower.care.state.going', 'tower.care.state.works']);
    expect(whereTheyStand([row(), row({ next: 'prices' }), row({ next: 'papers' }), works])).toEqual([{ step: 'papers', n: 2 }, { step: 'prices', n: 1 }]);
    const said = (...items: StandingRow[]) => standingsHint({ items, stuckDays: 7 }, t);
    expect(said(row(), works)).toBe('1 has stood still for a week or more');
    expect(said(row({ stuck: false }), works)).toBe('1 is on its way in');
    expect(said(works)).toBe('Every partner works');
  });

  it('the practice one in the partner’s own money, and only codes of a country and a currency in the address', () => {
    expect(practiceKind(row())).toBe('carrier');
    expect(practiceKind(works)).toBe('partner');
    expect(practicePartnerAddress('https://sbg.example/', 'carrier', 'UG', 'UGX')).toBe('https://sbg.example/partner/?practice=carrier&from=console&country=UG&currency=UGX');
    expect(practicePartnerAddress('https://sbg.example/', 'partner', '*', 'x&y')).toBe('https://sbg.example/partner/?practice=partner&from=console');
  });

  it('the code goes after the #, into the tab opened at the tap; a refusal closes that tab', async () => {
    const tab = { opened: true, show: vi.fn(), go: vi.fn(), cancel: vi.fn() };
    expect(await openAsPartner(async () => ({ data: { code: 'pl_x' } }) as never, 'https://sbg.example/', tab)).toBeNull();
    expect(tab.go).toHaveBeenCalledWith(lookAddress('https://sbg.example/', 'pl_x'));
    expect(lookAddress('https://sbg.example/', 'pl_x')).toBe('https://sbg.example/partner/#look=pl_x');
    const error = { code: 'FORBIDDEN', status: 403, title: 'No', detail: 'Not yours.', retryable: false };
    const refused = { opened: true, show: vi.fn(), go: vi.fn(), cancel: vi.fn() };
    expect(await openAsPartner(async () => ({ error }) as never, 'https://sbg.example/', refused)).toEqual(error);
    expect(refused.go).not.toHaveBeenCalled();
    expect(refused.cancel).toHaveBeenCalled();
  });
});

describe('on a partner’s own page', () => {
  it('its contact by name, who chose them, its steps in words; its app opens in one tap, in a tab of its own', async () => {
    const a = api();
    await draw(<PartnerCareBody entityId="nile" row={row()} api={a as never} currency="UGX" />);
    for (const said of ['Ruth N.', 'Ada O.', t('tower.care.step.papers'), t('tower.care.turn.partner'), '3 things are missing']) expect(host.textContent).toContain(said);
    // Not an administrator: who looks after it is read, not chosen.
    expect(button(t('tower.care.contact.change'))).toBeUndefined();
    await tap(button(t('tower.care.look')));
    await flush();
    expect(a.partnerLook).toHaveBeenCalledWith('nile');
    expect(opened).toHaveLength(1);
    expect(opened[0].href).toMatch(/partner\/#look=pl_abcdefghijklmnopqrstuvwxyz$/);
    await tap(button(t('tower.care.practice')));
    expect(opened[1].href).toMatch(/partner\/\?practice=carrier&from=console&country=UG&currency=UGX$/);
  });

  it('whoever may not look is told who can, and is offered no button for it', async () => {
    await draw(<PartnerCareBody entityId="nile" api={api({ partnerContact: async () => ({ data: contact({ mayLook: false }) }) }) as never} />);
    expect(button(t('tower.care.look'))).toBeUndefined();
    expect(host.textContent).toContain(t('tower.care.lookNot'));
  });

  it('a refusal is said, and the empty tab does not stay', async () => {
    await draw(<PartnerCareBody entityId="nile" api={api({ partnerLook: async () => ({ error: { code: 'FORBIDDEN', status: 403, title: 'No', detail: 'Pass the lesson about money first.', retryable: false } }) }) as never} />);
    await tap(button(t('tower.care.look')));
    await flush();
    expect(host.querySelector('[role="alert"]')!.textContent).toContain('Pass the lesson about money first.');
    expect(opened).toEqual([{ href: '', closed: true }]);
  });

  it('an administrator chooses it, and who helps; saved once something changed, with their name', async () => {
    const a = api({ partnerContact: vi.fn(async () => ({ data: contact({ choices: people }) })) });
    const onChanged = vi.fn();
    await draw(<PartnerCareBody entityId="nile" api={a as never} by="Ada O." onChanged={onChanged} />);
    await tap(button(t('tower.care.contact.change')));
    expect(button(t('common.save'))!.disabled).toBe(true);
    await tap(button('Ruth N.'));
    await tap(option('Sam K.'));
    await tap(button(t('tower.care.contact.add')));
    // Whoever is chosen already is not offered again.
    expect(option('Sam K.')).toBeUndefined();
    await tap(option('Ada O. (you)'));
    await tap(button(t('common.save')));
    await flush();
    expect(a.setPartnerContact.mock.calls).toEqual([['nile', { leadId: 'sam', otherIds: ['ada'], by: 'Ada O.' }]]);
    expect(host.textContent).toContain('Sam K.');
    expect(onChanged).toHaveBeenCalled();
  });

  it('nobody looks after it: said with a mark and in words, and choosing starts from whoever reads', async () => {
    await draw(<PartnerCareBody entityId="nile" api={api({ partnerContact: async () => ({ data: contact({ lead: undefined, choices: people, mayLook: false }) }) }) as never} />);
    expect(host.textContent).toContain(t('tower.care.contact.none'));
    await tap(button(t('tower.care.contact.choose')));
    expect(button(t('common.save'))!.disabled).toBe(false);
  });
});

describe('where every partner stands', () => {
  it('opens by itself when one stands still; each row says its next step and whose turn it is; the row opens the rest', async () => {
    const onCompany = vi.fn();
    await draw(<PartnersStandingFold api={api() as never} onCompany={onCompany} currencyOf={() => 'UGX'} practice={{ country: 'UG', currency: 'UGX' }} />);
    expect(host.querySelector('.cfold')!.getAttribute('aria-expanded')).toBe('true');
    const first = host.querySelector('tbody tr')!;
    for (const said of ['Nile Couriers', 'Uganda', t('tower.care.state.stuck'), t('tower.care.step.papers'), t('tower.care.turn.partner'), '2 of 6', '18 days ago', 'Ruth N.']) expect(first.textContent).toContain(said);
    expect(host.querySelector('[data-where]')!.textContent).toContain('Papers and record complete: 1');
    await tap(button('Nile Couriers'));
    await flush();
    await tap(button(t('tower.care.open')));
    expect(onCompany).toHaveBeenCalledWith('nile');
    // Only mine: the others go.
    await tap(button(t('tower.care.onlyMine', { n: 1 })));
    expect(button('Nile Couriers')).toBeUndefined();
    expect(button('Addis Courier')).toBeDefined();
    await tap(host.querySelector('[data-practice="partner"]'));
    expect(opened[opened.length - 1].href).toMatch(/practice=partner&from=console&country=UG&currency=UGX$/);
  });

  it('with no partner yet the practice one is there all the same; nothing is drawn where it could not be read', async () => {
    await draw(<PartnersStandingFold api={api({ partnersStanding: async () => ({ data: { items: [], stuckDays: 7 } }) }) as never} onCompany={() => undefined} />);
    await tap(host.querySelector('.cfold'));
    expect(host.textContent).toContain(t('tower.care.empty'));
    expect(host.querySelectorAll('[data-practice]')).toHaveLength(2);
    render(null, host);
    await draw(<PartnersStandingFold api={api({ partnersStanding: async () => ({ error: { code: 'X', status: 500, title: 'x', detail: 'x', retryable: true } }) }) as never} onCompany={() => undefined} />);
    expect(host.textContent).toBe('');
  });
});

describe('a request is taken on with its contact', () => {
  const request = { reference: 'SBG-APP-1', company: 'Nile Couriers', country: 'UG', contact: 'Grace A.', email: 'grace@nile.example', phone: '+256700000001', about: 'Two vans between Kampala and Jinja.', at: '2026-12-28T08:00:00Z', state: 'open' as const };
  const taken = async (choices: typeof people | undefined, act2?: () => Promise<void>) => {
    const decide = vi.fn(async (_ref: string, _body: unknown) => ({ data: {} }));
    await draw(<PartnerApplicationsFold list={{ items: [{ ...request, ...(choices ? { choices } : {}) }], keptDays: 90 }} api={{ decidePartnerApplication: decide } as never} may by="Ada O." onChanged={() => undefined} onCompany={() => undefined} />);
    await act2?.();
    await tap(button(t('tower.applied.takeOn')));
    return decide.mock.calls[0];
  };

  it('whoever answers it, unless somebody else is chosen', async () => {
    expect(await taken(people)).toEqual(['SBG-APP-1', { takeOn: true, leadId: 'ada', by: 'Ada O.' }]);
    render(null, host);
    expect(
      await taken(people, async () => {
        await tap(button('Ada O. (you)'));
        await tap(option('Ruth N.'));
        await tap(button(t('tower.care.contact.add')));
        await tap(option('Sam K.'));
      }),
    ).toEqual(['SBG-APP-1', { takeOn: true, leadId: 'ruth', otherIds: ['sam'], by: 'Ada O.' }]);
  });

  it('with nobody to choose from it is taken on as before', async () => {
    expect(await taken(undefined)).toEqual(['SBG-APP-1', { takeOn: true, by: 'Ada O.' }]);
  });
});

describe('a notice about a partner opens that partner', () => {
  it('its first page, before the list of companies; never for somebody not offered the companies', async () => {
    const open = vi.fn();
    const go = vi.fn();
    const run = await runHook(() => (useOpenFromLink(['companies', 'cases'], go), useOpenCompanyFromLink(['companies', 'cases'], open)));
    expect(linkLeadsTo('/?go=companies&company=nile')).toBe('company');
    followLink('/?go=companies&company=nile');
    expect(open.mock.calls).toEqual([['nile']]);
    expect(go).not.toHaveBeenCalled();
    await run.stop();
    const not = vi.fn();
    const other = await runHook(() => useOpenCompanyFromLink(['cases'], not));
    followLink('/?go=companies&company=nile');
    expect(not).not.toHaveBeenCalled();
    await other.stop();
  });

  it('is wired: the console opens it, a partner’s first page has who looks after it, and the companies where each stands', () => {
    const src = (f: string) => readFileSync(join('src/apps/tower', f), 'utf8');
    expect(src('app.tsx')).toContain('useOpenCompanyFromLink(available, (entityId) => void actions.enterCompany(entityId));');
    expect(src('screens/CompanyHappeningScreen.tsx')).toMatch(/staff && client && company\.kind === 'partner' \? <PartnerCarePanel/);
    expect(src('screens/CompaniesScreen.tsx')).toMatch(/isOperator \? \(\s*<PartnersStandingFold/);
  });
});
