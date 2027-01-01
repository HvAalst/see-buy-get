// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { blankRow } from './presence';
import { keepNewcomer, NEW, openStaffSteps, takeStaffAsk } from './staffSteps';
import { StaffScreen } from './screens/StaffScreen';
import { stampDay } from './stamp';
import type { StaffRow } from './api';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2027-01-01 — A NEW COLLEAGUE, STEP BY STEP, TAPPED THROUGH (StaffSteps.tsx; the owner: "after that continue with new staff member"). A small
 * server that keeps the list, and two of us: what one does is seen in what comes back to the other. Held here is what walking it found: a step
 * that went on by itself while somebody was typing in it, a request given back that was called gone, and typed words that must not be lost.
 */
const AMINA = 'op_1';
const BRIAN = 'op_2';
const person = (over: Partial<StaffRow>): StaffRow => ({ operatorId: AMINA, email: 'amina@seebuyget.com', name: 'Amina Otieno', createdAt: '2026-12-01T08:00:00.000Z', lastSeenAt: '2027-01-01T08:00:00.000Z', roles: ['admin'], countries: ['*'], ...over });
const country = (code: string, name: string, level: string) => ({ code, name, currency: 'EUR', dialCode: '', drivingSide: 'right', languages: ['en'], postalCode: true, idDocuments: [], priceable: true, level });
const CATALOGUE = [country('BQ', 'Caribbean Netherlands', 'observed'), country('NL', 'Netherlands', 'established')];

interface Asked {
  proposalId: string;
  by: string;
  name: string;
  email: string;
  from: string;
  roles: string[];
  countries: string[];
  why?: string;
}

describe('a new colleague, step by step', () => {
  let host: HTMLElement;
  let me: string;
  let people: StaffRow[];
  let waiting: Asked[];
  let back: Asked[];
  let calls: Array<[string, ...unknown[]]>;
  let refuse: string | null;
  let actions: TowerActions;
  const nameOf = (id: string) => people.find((p) => p.operatorId === id)!.name;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    me = AMINA;
    people = [person({}), person({ operatorId: BRIAN, email: 'brian@seebuyget.com', name: 'Brian Kamau' })];
    waiting = [];
    back = [];
    calls = [];
    refuse = null;
    const said = (name: string, does: (...a: never[]) => unknown) => async (...args: unknown[]) => {
      calls.push([name, ...args]);
      if (refuse) return { data: null, error: { code: 'INVALID_STATE', status: 409, detail: refuse, message: refuse } };
      return { data: does(...(args as never[])) ?? {}, error: null };
    };
    const row = (w: Asked) => ({ proposalId: w.proposalId, name: w.name, email: w.email, from: w.from, roles: w.roles, countries: w.countries, askedBy: nameOf(w.by), askedAt: '2027-01-01T09:00:00.000Z', until: '2027-01-08T09:00:00.000Z', mine: w.by === me });
    const answers: Record<string, unknown> = {
      staff: async () => ({ data: { items: people, waiting: waiting.map(row), givenBack: back.filter((b) => b.by === me).map((b) => ({ ...row(b), by: b.why ? 'Brian Kamau' : undefined, at: '2027-01-01T10:00:00.000Z', why: b.why })) }, error: null }),
      askStaff: said('ask', (b: Omit<Asked, 'proposalId' | 'by'>) => {
        const proposalId = `p-${calls.length}`;
        waiting.push({ ...b, proposalId, by: me });
        return { proposalId };
      }),
      approveStaff: said('approve', (id: string) => {
        const w = waiting.find((x) => x.proposalId === id)!;
        waiting = waiting.filter((x) => x !== w);
        const made = person({ operatorId: 'op_9', proposalId: id, name: w.name, email: w.email, from: w.from, roles: w.roles, countries: w.countries, lastSeenAt: undefined, createdAt: '2027-01-01T10:00:00.000Z', passwordLinkUntil: '2099-01-03T10:00:00.000Z', passwordLinkSentAt: '2027-01-01T10:00:00.000Z', joinCode: '482913', askedBy: nameOf(w.by), approvedBy: nameOf(me) });
        people.push(made);
        return { ...made, sent: true };
      }),
      declineStaff: said('no', (id: string, why?: string) => {
        const w = waiting.find((x) => x.proposalId === id)!;
        waiting = waiting.filter((x) => x !== w);
        if (why) back.push({ ...w, why });
      }),
      revokeStaff: said('away', (id: string) => void (people = people.filter((p) => p.operatorId !== id))),
      trainingBoard: async () => ({ data: { staff: [{ operatorId: 'op_9', modules: [{ moduleId: 'start', required: true, state: 'due' }] }], staffModules: [{ id: 'start', title: 'How we work', audience: 'staff', staffRole: 'everyone' }] }, error: null }),
    };
    const api = new Proxy(answers, { get: (o, k: string) => o[k] ?? (() => new Promise(() => undefined)) });
    const raw = {
      GET: async (path: string) => (path.endsWith('/operators/me') ? { data: people.find((p) => p.operatorId === me), error: null } : new Promise(() => undefined)),
      POST: async (path: string) => {
        calls.push(['post', path]);
        people = people.map((p) => (path.includes(p.operatorId) ? { ...p, joinCode: '555111', joinCodeSpent: undefined } : p));
        return { data: { ...people.find((p) => path.includes(p.operatorId)), sent: true }, error: null };
      },
    };
    const client = { api, client: { sbg: { request: (fn: (c: typeof raw) => unknown) => fn(raw) } } };
    actions = { client: () => client, go: vi.fn(), refresh: vi.fn(async () => undefined) } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    for (const id of [AMINA, BRIAN]) keepNewcomer(id, NEW, null);
    takeStaffAsk();
  });

  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 15))));
  const open = async (as = me) => {
    me = as;
    await act(async () => render(null, host));
    const state = { who: { mode: 'operator', name: nameOf(as), named: true, roles: ['admin'], countries: ['*'] }, catalogue: CATALOGUE } as unknown as TowerState;
    await act(async () => render(<StaffScreen state={state} actions={actions} />, host));
    await settle();
  };
  const text = () => (host.textContent ?? '').replace(/\s+/g, ' ');
  const button = (words: string) => [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim() === words);
  const press = async (words: string) => {
    const b = button(words);
    if (!b) throw new Error(`no button “${words}” in: ${text().slice(0, 600)}`);
    if (b.disabled) throw new Error(`“${words}” is off: ${text().slice(0, 600)}`);
    await tap(b);
    await settle();
  };
  const type = async (id: string, value: string) => {
    const el = host.querySelector<HTMLInputElement>(id)!;
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const tick = async (id: string) => {
    const el = host.querySelector<HTMLInputElement>(id)!;
    await act(async () => {
      el.checked = true;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };
  const here = () => host.querySelector('[aria-current="step"]')?.textContent ?? '';
  const write = async (email = 'sara.visser@gmail.com') => {
    await press(t('tower.staff.add'));
    await type('#sf-name', 'Sara Visser');
    await type('#sf-email', email);
    await type('#sf-from', 'Starts on 4 January with the hubs in Leiden.');
  };
  const choose = async (role: string, every = true) => {
    await tap(host.querySelector(`[data-role="${role}"]`));
    await press(t('common.next'));
    if (every) await tick('.cfield--check input');
    if (every) await tick('#sf-looked-where');
    await press(t('common.next'));
  };
  const ask = async () => {
    await write();
    await press(t('common.next'));
    await choose('support');
    await press(t('tower.staff.ask'));
  };

  it('a step that is filled in stays where it is while somebody types in it: “Next” goes on, and nothing else', async () => {
    await open();
    await write();
    expect(here()).toContain(t('tower.sf.who'));
    expect(host.querySelector('#sf-from')).toBeTruthy();
    await press(t('common.next'));
    expect(here()).toContain(t('tower.sf.roles'));
  });

  it('an address one letter wrong is pointed out, and one press puts it right', async () => {
    await open();
    await write('sara.visser@gmial.com');
    expect(host.querySelector('[data-found="typo"]')).toBeTruthy();
    expect(button(t('common.next'))!.disabled).toBe(true);
    await press(t('tower.sf.d.typo.go', { right: 'sara.visser@gmail.com' }));
    expect(host.querySelector('[data-found]')).toBeNull();
    expect(host.querySelector<HTMLInputElement>('#sf-email')!.value).toBe('sara.visser@gmail.com');
    expect(button(t('common.next'))!.disabled).toBe(false);
  });

  it('somebody who is on staff already is opened in place of being asked for a second time', async () => {
    await open();
    await write('brian@seebuyget.com');
    expect(text()).toContain(t('tower.sf.on', { name: 'Brian Kamau' }));
    expect(button(t('common.next'))!.disabled).toBe(true);
  });

  it('the whole way: asked, said yes to by somebody else who looked, and the six digits told', async () => {
    await open();
    await ask();
    expect(calls).toEqual([['ask', { name: 'Sara Visser', email: 'sara.visser@gmail.com', from: 'Starts on 4 January with the hubs in Leiden.', roles: ['support'], countries: ['*'] }]]);
    expect(text()).toContain(t('tower.sf.sent'));
    expect(button(t('tower.staff.approve'))).toBeUndefined();

    await open(BRIAN);
    await press(t('tower.fx.row.decide'));
    expect(text()).toContain('Starts on 4 January with the hubs in Leiden.');
    // What was found stands before the second person too, whoever ticked it away before.
    expect(host.querySelector('[data-check="second"] [data-found="every"]')).toBeTruthy();
    expect(button(t('tower.staff.approve'))!.disabled).toBe(true);
    await tick('#sf-knows');
    expect(button(t('tower.staff.approve'))!.disabled).toBe(true);
    await tick('#sf-address');
    await press(t('tower.staff.approve'));
    expect(calls[calls.length - 1]).toEqual(['approve', 'p-1']);
    expect(host.querySelector('.twr-joincode')?.textContent?.trim()).toBe('482913');

    // Whoever asked finds the digits too, and how they stand, from the list.
    await open(AMINA);
    await press(t('tower.fx.row.see'));
    expect(host.querySelector('.twr-joincode')?.textContent?.trim()).toBe('482913');
  });

  it('given back: said alone to who did it, and the one who asked reads why, with everything still filled in', async () => {
    await open();
    await ask();
    await open(BRIAN);
    await press(t('tower.fx.row.decide'));
    await press(t('tower.dt.giveBack'));
    await type('#whynot', 'Her name is written Fisser.');
    await tap([...host.querySelectorAll('button')].filter((b) => (b.textContent ?? '').trim() === t('tower.dt.giveBack')).pop());
    await settle();
    expect(calls[calls.length - 1]).toEqual(['no', 'p-1', 'Her name is written Fisser.']);
    expect(text()).toContain(t('tower.sf.gaveBack', { by: 'Amina Otieno' }));
    expect(text()).not.toContain(t('tower.sf.gone'));

    await open(AMINA);
    await press(t('tower.zp.goOn'));
    expect(text()).toContain('Her name is written Fisser.');
    expect(host.querySelector<HTMLInputElement>('#sf-name')!.value).toBe('Sara Visser');
  });

  it('nobody decided within a week: said so, with nobody named, and everything still filled in', async () => {
    back.push({ proposalId: 'p-3', by: AMINA, name: 'Sara Visser', email: 'sara@gmail.com', from: 'From Leiden, met twice.', roles: ['support'], countries: ['NL'] });
    await open();
    expect(text()).toContain(t('tower.sf.back.rowNobody', { name: 'Sara Visser' }));
    await press(t('tower.zp.goOn'));
    expect(text()).toContain(t('tower.sf.back.nobody', { day: stampDay('2027-01-01T10:00:00.000Z') }));
    expect(text()).toContain(t('tower.sf.back.goNobody'));
    expect(host.querySelector<HTMLInputElement>('#sf-from')!.value).toBe('From Leiden, met twice.');
  });

  it('taken back: everything is there again to be changed; not while somebody else is being filled in, whose words stay', async () => {
    await open();
    await ask();
    await press(t('tower.staff.takeBack'));
    expect(text()).toContain(t('tower.sf.tookBack'));
    expect(host.querySelector<HTMLInputElement>('#sf-email')!.value).toBe('sara.visser@gmail.com');

    await press(t('common.next'));
    await press(t('common.next'));
    await tick('#sf-looked-where');
    await press(t('common.next'));
    await press(t('tower.staff.ask'));
    await press(t('tower.steps.leave'));
    await press(t('tower.staff.add'));
    await type('#sf-name', 'Tomas Bakker');
    await press(t('tower.steps.leave'));
    await press(t('tower.fx.row.see'));
    await press(t('tower.staff.takeBack'));
    expect(text()).not.toContain(t('tower.sf.tookBack'));
    await press(t('tower.sf.gone.go'));
    expect(host.querySelector<HTMLInputElement>('#sf-name')!.value).toBe('Tomas Bakker');
  });

  it('refused by the server: said above the step, and nothing that was typed is gone', async () => {
    await open();
    await write();
    await press(t('common.next'));
    await choose('support');
    refuse = 'Somebody asked for this address a moment ago.';
    await press(t('tower.staff.ask'));
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Somebody asked for this address a moment ago.');
    refuse = null;
    await press(t('tower.staff.ask'));
    expect(waiting).toHaveLength(1);
  });

  it('the address was wrong after all: the sign-in nobody used is taken away, and everything but the address is filled in', async () => {
    people.push(person({ operatorId: 'op_9', proposalId: 'p-0', name: 'Sara Visser', email: 'sarah@gmail.com', from: 'From Leiden, met twice.', roles: ['support'], countries: ['NL'], lastSeenAt: undefined, passwordLinkUntil: '2099-01-03T10:00:00.000Z', joinCode: '482913', joinCodeSpent: true }));
    await open();
    await press(t('tower.fx.row.see'));
    // Closed after five wrong codes: no digits are shown that open nothing.
    expect(text()).toContain(t('tower.sf.spent', { name: 'Sara Visser' }));
    expect(host.querySelector('.twr-joincode')).toBeNull();
    await press(t('tower.sf.wrong'));
    expect(calls).toEqual([]);
    await press(t('tower.sf.wrong.go'));
    expect(calls).toEqual([['away', 'op_9']]);
    expect(host.querySelector<HTMLInputElement>('#sf-name')!.value).toBe('Sara Visser');
    expect(host.querySelector<HTMLInputElement>('#sf-email')!.value).toBe('');
  });

  it('a new link brings new digits', async () => {
    people.push(person({ operatorId: 'op_9', proposalId: 'p-0', name: 'Sara Visser', email: 'sara@gmail.com', lastSeenAt: undefined, passwordLinkUntil: '2026-01-03T10:00:00.000Z' }));
    await open();
    await press(t('tower.fx.row.see'));
    expect(text()).toContain(t('tower.sf.lapsed', { name: 'Sara Visser' }));
    people = people.map((p) => (p.operatorId === 'op_9' ? { ...p, passwordLinkUntil: '2099-01-03T10:00:00.000Z' } : p));
    await press(t('tower.staff.sendLink'));
    expect(calls).toEqual([['post', '/v1/sbg/operators/op_9/welcome-link']]);
    expect(host.querySelector('.twr-joincode')?.textContent?.trim()).toBe('555111');
  });

  it('come in: what they still have to learn, by name, and no button to take anything back', async () => {
    people.push(person({ operatorId: 'op_9', proposalId: 'p-0', name: 'Sara Visser', email: 'sara@gmail.com', firstInAt: new Date().toISOString(), promisedAt: '2027-01-01T11:00:00.000Z', promisedAs: 'Sara Visser' }));
    await open();
    await press(t('tower.fx.row.see'));
    expect(here()).toContain(t('tower.sf.learn'));
    expect(text()).toContain('How we work');
    await press(t('common.back'));
    expect(text()).toContain(t('tower.sf.in', { name: 'Sara Visser', date: '' }).trim().slice(0, 20));
    expect(button(t('tower.sf.wrong'))).toBeUndefined();
  });

  it('opened by a notice or from the steps of a country: at the one it is about, or a new one with what is known of it', async () => {
    waiting.push({ proposalId: 'p-7', by: BRIAN, name: 'Sara Visser', email: 'sara@gmail.com', from: 'From Leiden, met twice.', roles: ['support'], countries: ['NL'] });
    openStaffSteps({ id: 'p-7' });
    await open();
    expect(text()).toContain(t('tower.sf.theirs', { by: 'Brian Kamau' }));
    await act(async () => openStaffSteps({ start: { countries: ['NL'], roles: ['admin'] } }));
    await settle();
    expect(here()).toContain(t('tower.sf.who'));
    expect(text()).toContain(t('tower.sf.title'));
    await tap(withText(host, 'button', t('tower.steps.leave')));
    await settle();
    expect(host.querySelector('.cfold--open')).toBeTruthy();
  });

  it('a request nobody decided on, or taken back meanwhile, is said to be gone, with the way to begin a new one', async () => {
    openStaffSteps({ id: 'p-404' });
    await open();
    expect(text()).toContain(t('tower.sf.gone'));
    await press(t('tower.sf.gone.go'));
    expect(host.querySelector('#sf-name')).toBeTruthy();
  });
});

// A country that is not on record yet stands at the level nobody can sign up in: what the check of the country reads.
it('a country nobody opened is “observed”', () => {
  expect(blankRow('BQ').level).toBe('observed');
});
