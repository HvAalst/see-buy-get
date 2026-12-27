// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { PeopleCountsCard } from './screens/PeopleCountsCard';
import { PeopleSheet } from '../agent/screens/PeopleSheet';
import { HUB_PEOPLE_WORDS, HUB_PEOPLE_WORDS_SUPERVISOR } from './staffWords';
import { countsLine, countsWho, dayMoved, handOnFloor, hourSpan, hubRoleWords, runsTheFloor, type PeopleCountsView } from './people';
import { placesHere, switchStraightTo, type CounterPlace } from '../agent/staff';
import type { PeopleApi, StaffRow } from '../agent/people';

/*
 * 2026-12-08 — A HUB'S PEOPLE, TAPPED THROUGH (hub plan part 7; the owner answered D6, D7 and D8 "a"). Its owner adds a clerk or a
 * supervisor and changes a role; a supervisor adds and takes out clerks only, and reads no "Who did what"; the next person on a
 * shared phone opens this hub's floor with their PIN alone; and who did how much is read a day at a time, up to today, by person,
 * hour and bay.
 */

const TODAY = '2026-12-08';
const OWNER_DAY: PeopleCountsView = {
  mdpId: 'MDP-1',
  level: 'sort_centre',
  day: TODAY,
  clock: 'Africa/Nairobi',
  detail: 'bay',
  onlyYours: false,
  people: [
    { name: '', owner: true, received: 3, sorted: 2, loaded: 1, hours: [{ hour: 9, received: 3, sorted: 2, loaded: 1 }], bays: [{ bay: '', sorted: 2, loaded: 1 }] },
    { name: 'Otieno', role: 'supervisor', received: 0, sorted: 4, loaded: 4, hours: [{ hour: 23, received: 0, sorted: 4, loaded: 4 }], bays: [{ bay: 'B-3', sorted: 4, loaded: 4 }] },
  ],
};

function countsStandIn(view: PeopleCountsView) {
  const asked: Array<string | undefined> = [];
  const client = {
    GET: async (path: string, init: { params?: { query?: { day?: string } } }) => {
      expect(path).toBe('/v1/sbg/mdps/{id}/people-counts');
      const day = init?.params?.query?.day;
      asked.push(day);
      return { data: { ...view, day: day ?? TODAY }, error: undefined, response: new Response(null, { status: 200 }) };
    },
  };
  return { sbg: { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never, asked };
}

const ROWS: StaffRow[] = [
  { memberId: 'ssm_1', name: 'Wanjiru', phoneEnds: '111', state: 'working', invitedAt: '2026-12-01T08:00:00Z', role: 'clerk', trained: [{ moduleId: 'hub.floor', title: 'Receiving and sending bags on the floor' }] },
  { memberId: 'ssm_2', name: 'Otieno', phoneEnds: '222', state: 'working', invitedAt: '2026-12-01T08:00:00Z', role: 'supervisor' },
];

function peopleStandIn(rows: StaffRow[] = ROWS) {
  const done: string[] = [];
  const ok = <T,>(data: T) => Promise.resolve({ data, error: null, status: 200 }) as never;
  const api: PeopleApi = {
    list: () => ok(rows),
    add: (_phone, name, role) => (done.push(`add ${name} ${role ?? 'none'}`), ok(ROWS[0])),
    remove: (memberId) => (done.push(`remove ${memberId}`), ok(ROWS[0])),
    log: () => (done.push('log'), ok([])),
    setRole: (memberId, role) => (done.push(`role ${memberId} ${role}`), ok(ROWS[0])),
    setSeesEarnings: (memberId, see) => (done.push(`sees ${memberId} ${see}`), ok(ROWS[1])),
  };
  return { api, done };
}

const settle = () =>
  act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });

async function typeInto(id: string, value: string) {
  const input = document.getElementById(id) as HTMLInputElement;
  await act(async () => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('a hub’s people: roles, switching person and who did how much', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('who is on the floor: the hub’s own sign-in is its owner; a person runs the floor only as a supervisor', () => {
    expect(handOnFloor(null)).toBe('owner');
    expect(handOnFloor({ role: 'supervisor' })).toBe('supervisor');
    expect(handOnFloor({ role: 'clerk' })).toBe('clerk');
    // A person whose role was never said is a clerk (members from before part 7).
    expect(handOnFloor({})).toBe('clerk');
    expect([runsTheFloor(null), runsTheFloor({ role: 'supervisor' }), runsTheFloor({ role: 'clerk' }), runsTheFloor({})]).toEqual([true, true, false, false]);
  });

  it('says an hour as its own span and moves a day across a month and a year', () => {
    expect(hourSpan(9)).toBe('09:00–10:00');
    expect(hourSpan(23)).toBe('23:00–00:00');
    expect(dayMoved('2026-12-01', -1)).toBe('2026-11-30');
    expect(dayMoved('2026-12-31', 1)).toBe('2027-01-01');
    expect(countsWho({ name: '', owner: true }, t)).toBe(t('mdp.counts.owner'));
    expect(countsWho({ name: 'Otieno', role: 'supervisor' }, t)).toBe(t('mdp.counts.whoSupervisor', { name: 'Otieno' }));
    expect(countsWho({ name: 'Wanjiru', role: 'clerk' }, t)).toBe('Wanjiru');
  });

  it('switching person: only this hub is listed, and it opens at once for somebody who works it — never on an invitation', () => {
    const place = (shopDid: string, state: CounterPlace['state'], kind?: 'hub'): CounterPlace => ({ memberId: `m-${shopDid}`, shopDid, shopName: shopDid, name: 'Wanjiru', state, invitedAt: '', ...(kind ? { kind } : {}) });
    const all = [place('did:hub:a', 'working', 'hub'), place('did:hub:b', 'working', 'hub'), place('did:shop:c', 'working')];
    expect(placesHere(all, 'hub').map((p) => p.shopDid)).toEqual(['did:hub:a', 'did:hub:b']);
    expect(placesHere(all, 'hub', 'did:hub:b').map((p) => p.shopDid)).toEqual(['did:hub:b']);
    expect(placesHere(all, 'shop').map((p) => p.shopDid)).toEqual(['did:shop:c']);
    expect(switchStraightTo(placesHere(all, 'hub', 'did:hub:b'), 'did:hub:b')?.shopDid).toBe('did:hub:b');
    // Not switching: the list as before, nothing opened by itself.
    expect(switchStraightTo(placesHere(all, 'hub'))).toBeUndefined();
    // Asked to join and not yet said yes: the list, to say yes on.
    expect(switchStraightTo([place('did:hub:b', 'invited', 'hub')], 'did:hub:b')).toBeUndefined();
  });

  it('its owner sees everybody’s day by person, hour and bay, steps a day back, and forward again up to today', async () => {
    const { sbg, asked } = countsStandIn(OWNER_DAY);
    await act(async () => render(<PeopleCountsCard sbg={sbg} mdpId="MDP-1" />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.counts.row'));
    // 2026-12-27 — one row among the settings, and nothing asked of the server before it is opened.
    expect(asked).toEqual([]);
    await tap(host.querySelector('button.row'));
    await settle();
    expect(asked).toEqual([undefined]);
    const text = host.textContent ?? '';
    expect(text).toContain(t('mdp.counts.title'));
    expect(text).toContain(t('mdp.counts.lede'));
    // The owner first, then the supervisor by name and role.
    expect(text.indexOf(t('mdp.counts.owner'))).toBeLessThan(text.indexOf(t('mdp.counts.whoSupervisor', { name: 'Otieno' })));
    expect(text).toContain(`09:00–10:00 · ${countsLine({ received: 3, sorted: 2, loaded: 1 }, t)}`);
    expect(text).toContain(t('mdp.counts.bayLine', { bay: t('mdp.counts.noBay'), sorted: 2, loaded: 1 }));
    expect(text).toContain(t('mdp.counts.bayLine', { bay: 'B-3', sorted: 4, loaded: 4 }));
    // Today has no day after.
    expect(withText(host, 'button', t('mdp.counts.dayAfter'))).toBeUndefined();

    await tap(withText(host, 'button', t('mdp.counts.dayBefore')));
    expect(asked).toEqual([undefined, '2026-12-07']);
    await tap(withText(host, 'button', t('mdp.counts.dayAfter')));
    // Back to today: asked as today, not as a date that could pass midnight first.
    expect(asked).toEqual([undefined, '2026-12-07', undefined]);
  });

  it('a clerk reads only what they did, said as theirs; a day with nothing says so', async () => {
    const mine: PeopleCountsView = { ...OWNER_DAY, detail: 'day', onlyYours: true, people: [{ name: 'Wanjiru', you: true, role: 'clerk', received: 5, sorted: 0, loaded: 0 }] };
    const { sbg, asked } = countsStandIn(mine);
    await act(async () => render(<PeopleCountsCard sbg={sbg} mdpId="MDP-1" mine />, host));
    await settle();
    expect(host.textContent).toContain(t('mdp.counts.rowYours'));
    // 2026-12-27 — one row among the settings, and nothing asked of the server before it is opened.
    expect(asked).toEqual([]);
    await tap(host.querySelector('button.row'));
    await settle();
    expect(host.textContent).toContain(t('mdp.counts.titleYours'));
    expect(host.textContent).toContain(t('mdp.counts.ledeYours'));
    expect(host.textContent).toContain(t('mdp.counts.whoYou', { who: 'Wanjiru' }));
    expect(host.textContent).not.toContain(t('mdp.counts.title'));

    await act(async () => render(null, host));
    const none = countsStandIn({ ...OWNER_DAY, people: [] });
    await act(async () => render(<PeopleCountsCard sbg={none.sbg} mdpId="MDP-1" />, host));
    await settle();
    // 2026-12-27 — one row among the settings, and nothing asked of the server before it is opened.
    expect(none.asked).toEqual([]);
    await tap(host.querySelector('button.row'));
    await settle();
    expect(host.textContent).toContain(t('mdp.counts.none'));
  });

  it('in Hub settings a clerk reads the cut-off times and has no people to manage; a supervisor sets the times and manages people', async () => {
    const stop = { nextStopId: 'did:shop:nakuru', label: 'Nakuru Shop', kind: 'pudo' as const, days: { tue: '16:00' }, bags: 2, parcels: 5 };
    const answers: Record<string, unknown> = {
      '/v1/sbg/mdps/{id}/cut-offs': { mdpId: 'MDP-1', zone: 'Africa/Nairobi', zoneName: 'East Africa Time', required: false, missing: false, stops: [stop] },
      '/v1/sbg/mdps/{id}/people-counts': { ...OWNER_DAY, people: [] },
    };
    // Every other card of the screen is told "not here": only the two this test reads are answered.
    const client = {
      GET: async (path: string) =>
        path in answers
          ? { data: answers[path], error: undefined, response: new Response(null, { status: 200 }) }
          : { data: undefined, error: { code: 'NOT_FOUND', title: 'Not here', detail: 'Not here', status: 404 }, response: new Response(null, { status: 404 }) },
    };
    const sbg = { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never;
    const actions = new Proxy({}, { get: () => () => undefined }) as never;
    const { SettingsScreen } = await import('./screens/SettingsScreen');
    const as = (role: 'clerk' | 'supervisor') => ({ phase: 'ready', hub: { mdpId: 'MDP-1', did: 'did:hub:1', name: 'Kisumu Hub', zones: [] }, staff: { shopDid: 'did:hub:1', shopName: 'Kisumu Hub', name: 'Wanjiru', memberId: 'ssm_1', role } }) as never;

    await act(async () => render(<SettingsScreen state={as('clerk')} actions={actions} sbg={sbg} />, host));
    await settle();
    await settle();
    expect(host.textContent).toContain('Nakuru Shop');
    expect(host.textContent).toContain(t('mdp.cutOffs.ownerSets'));
    expect(withText(host, 'button', t('mdp.people.open'))).toBeUndefined();

    await act(async () => render(null, host));
    await act(async () => render(<SettingsScreen state={as('supervisor')} actions={actions} sbg={sbg} />, host));
    await settle();
    await settle();
    expect(host.textContent).toContain('Nakuru Shop');
    expect(host.textContent).not.toContain(t('mdp.cutOffs.ownerSets'));
    expect(host.textContent).toContain(t('mdp.people.rowSubSupervisor'));
    expect(withText(host, 'button', t('mdp.people.open'))).toBeDefined();
  });

  it('2026-12-09: a supervisor made a clerk while the people are open — the hub’s live view tells the phone — is moved off them (weakness A)', async () => {
    const client = {
      GET: async () => ({ data: undefined, error: { code: 'NOT_FOUND', title: 'Not here', detail: 'Not here', status: 404 }, response: new Response(null, { status: 404 }) }),
    };
    const sbg = { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never;
    const { api } = peopleStandIn();
    const actions = new Proxy({ people: api }, { get: (target, key) => (key === 'people' ? target.people : () => undefined) }) as never;
    const { SettingsScreen } = await import('./screens/SettingsScreen');
    const as = (role: 'clerk' | 'supervisor') => ({ phase: 'ready', hub: { mdpId: 'MDP-1', did: 'did:hub:1', name: 'Kisumu Hub', zones: [] }, staff: { shopDid: 'did:hub:1', shopName: 'Kisumu Hub', name: 'Otieno', memberId: 'ssm_2', role } }) as never;

    await act(async () => render(<SettingsScreen state={as('supervisor')} actions={actions} sbg={sbg} />, host));
    await settle();
    await tap(withText(host, 'button', t('mdp.people.open')));
    await settle();
    expect(document.body.textContent).toContain('Wanjiru');
    // The owner makes Otieno a clerk: the phone reads it (useMdpApp, hub-live.test.ts) and the screen is drawn for a clerk.
    await act(async () => render(<SettingsScreen state={as('clerk')} actions={actions} sbg={sbg} />, host));
    await settle();
    expect(document.body.textContent).not.toContain('Wanjiru');
    expect(withText(host, 'button', t('mdp.people.open'))).toBeUndefined();
  });

  it('its owner adds a supervisor, makes a clerk a supervisor and reads who did what', async () => {
    const { api, done } = peopleStandIn();
    await act(async () => render(<PeopleSheet open onClose={() => undefined} api={api} words={HUB_PEOPLE_WORDS} statePrefix="mdp.people.state" roles={{ as: 'owner', said: hubRoleWords(t) }} />, host));
    await settle();
    const body = document.body;
    expect(body.textContent).toContain(t('mdp.people.role.supervisor'));
    expect(body.textContent).toContain(t('mdp.people.roleClerkDetail'));
    // 2026-12-14 — the lessons a person passed here, in words beside a tick; nothing for one who passed none.
    expect(body.textContent).toContain(t('agent.people.trained', { lessons: 'Receiving and sending bags on the floor' }));
    expect(body.textContent?.split(t('agent.people.trained', { lessons: '' }).trim()).length).toBe(2);
    await tap(withText(body, 'button', t('mdp.people.makeSupervisor')));
    expect(done).toEqual(['role ssm_1 supervisor']);
    await tap(withText(body, 'button', t('mdp.people.makeClerk')));
    expect(done).toEqual(['role ssm_1 supervisor', 'role ssm_2 clerk']);

    await tap(withText(body, '.choice__chips button', t('mdp.people.role.supervisor')));
    expect(body.textContent).toContain(t('mdp.people.roleSupervisorDetail'));
    await typeInto('staff-name', 'Achieng');
    await typeInto('staff-phone', '+254712000333');
    await tap(withText(body, 'button', t('agent.people.add')));
    expect(done[done.length - 1]).toBe('add Achieng supervisor');
    expect(withText(body, 'button', t('agent.people.logCta'))).toBeDefined();
  });

  it('its owner lets a working supervisor see the hub’s pay, and takes it back; never a clerk, never somebody not yet working (E9, 2026-12-15)', async () => {
    const rows: StaffRow[] = [
      ROWS[0],
      ROWS[1],
      { memberId: 'ssm_3', name: 'Achieng', phoneEnds: '333', state: 'working', invitedAt: '2026-12-01T08:00:00Z', role: 'supervisor', seesEarnings: true },
      { memberId: 'ssm_4', name: 'Baraka', phoneEnds: '444', state: 'invited', invitedAt: '2026-12-01T08:00:00Z', role: 'supervisor' },
    ];
    const { api, done } = peopleStandIn(rows);
    await act(async () => render(<PeopleSheet open onClose={() => undefined} api={api} words={HUB_PEOPLE_WORDS} statePrefix="mdp.people.state" roles={{ as: 'owner', said: hubRoleWords(t) }} />, host));
    await settle();
    const body = document.body;
    // Off by default: one "let see" — Otieno's; Achieng already sees it, said in words on her line, with the way to take it back.
    const lets = [...body.querySelectorAll('button')].filter((b) => (b.textContent ?? '').trim() === t('mdp.people.letSeeEarnings'));
    expect(lets).toHaveLength(1);
    expect(body.textContent).toContain(t('mdp.people.seesEarnings'));
    expect(body.textContent?.split(t('mdp.people.seesEarnings')).length).toBe(2);
    await tap(lets[0]);
    expect(done).toEqual(['sees ssm_2 true']);
    await tap(withText(body, 'button', t('mdp.people.stopSeeEarnings')));
    expect(done).toEqual(['sees ssm_2 true', 'sees ssm_3 false']);
  });

  it('a supervisor adds clerks and takes out clerks only: no role to choose, no role to change; “Who did what” is the clerks’ lines', async () => {
    const { api, done } = peopleStandIn();
    await act(async () => render(<PeopleSheet open onClose={() => undefined} api={api} words={HUB_PEOPLE_WORDS_SUPERVISOR} statePrefix="mdp.people.state" roles={{ as: 'supervisor', said: hubRoleWords(t) }} />, host));
    await settle();
    const body = document.body;
    expect(body.textContent).toContain(t('mdp.people.ledeSupervisor'));
    expect(body.querySelector('.choice__chips')).toBeNull();
    expect(withText(body, 'button', t('mdp.people.makeSupervisor'))).toBeUndefined();
    expect(withText(body, 'button', t('mdp.people.makeClerk'))).toBeUndefined();
    // 2026-12-15 — nor who sees the hub's pay: its owner's alone (E9).
    expect(withText(body, 'button', t('mdp.people.letSeeEarnings'))).toBeUndefined();
    expect(withText(body, 'button', t('agent.people.logCta'))).toBeDefined();
    // One "Take out": on the clerk's line, not on the supervisor's.
    const outs = [...body.querySelectorAll('button')].filter((b) => (b.textContent ?? '').trim() === t('agent.people.remove'));
    expect(outs).toHaveLength(1);
    await tap(outs[0]);
    expect(done).toEqual(['remove ssm_1']);
    await typeInto('staff-name', 'Achieng');
    await typeInto('staff-phone', '+254712000333');
    await tap(withText(body, 'button', t('agent.people.add')));
    // A supervisor's new person is a clerk, said so.
    expect(done[done.length - 1]).toBe('add Achieng clerk');
    // 2026-12-09 — "Who did what" opened (the owner's answer H4): read from the server, said as the clerks' lines.
    await tap(withText(body, 'button', t('agent.people.logCta')));
    await settle();
    expect(done[done.length - 1]).toBe('log');
    expect(body.textContent).toContain(t('mdp.people.logLedeSupervisor'));
    expect(body.textContent).not.toContain(t('mdp.people.logLede'));
  });
});
