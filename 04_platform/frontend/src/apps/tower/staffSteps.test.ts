import { afterEach, describe, expect, it } from 'vitest';
import type { StaffRow } from './api';
import type { StaffWaiting } from './staff';
import {
  NEW,
  allDoubts,
  cameIn,
  doubtKey,
  doubtsIn,
  draftOf,
  emptyDraft,
  firstOpen,
  isLonely,
  justIn,
  lessonsFor,
  keepNewcomer,
  linkDead,
  newcomerOf,
  onStaffAsk,
  oneOff,
  openStaffSteps,
  pagesOf,
  readNewcomer,
  secondsFor,
  staffStepToOpen,
  staffSteps,
  stopIn,
  takeStaffAsk,
  type NewcomerDraft,
  type StaffLists,
} from './staffSteps';

/*
 * 2027-01-01 — what the steps for a new colleague work out (the owner: "after that continue with new staff member"). An address one letter
 * wrong made a stranger a member of staff, and nothing asked anybody to look: what is pointed out, and what is not, is held here.
 */
const row = (over: Partial<StaffRow>): StaffRow => ({ operatorId: 'op', email: 'a@sbg.test', name: 'A B', createdAt: '2026-12-01T08:00:00.000Z', roles: ['admin'], countries: ['*'], ...over });
const AMINA = row({ operatorId: 'op_1', email: 'amina@seebuyget.com', name: 'Amina Otieno' });
const BRIAN = row({ operatorId: 'op_2', email: 'brian@seebuyget.com', name: 'Brian Kamau' });
const NOW = Date.parse('2027-01-01T12:00:00.000Z');
const lists = (over: Partial<StaffLists> = {}): StaffLists => ({ items: [AMINA, BRIAN], waiting: [], givenBack: [], shut: ['BQ'], ...over });
const draft = (over: Partial<NewcomerDraft> = {}): NewcomerDraft => emptyDraft({ name: 'Sara Visser', email: 'sara.visser@gmail.com', from: 'Starts on 4 January in Leiden.', roles: ['support'], countries: ['NL'], ...over });
const kinds = (d: NewcomerDraft, l: StaffLists = lists(), lonely = false) => allDoubts(d, l, lonely).map((x) => x.kind);

describe('what is pointed out before somebody is asked for', () => {
  it('nothing, when nothing stands out', () => {
    expect(kinds(draft())).toEqual([]);
  });

  it('an address one letter beside a mail house everybody knows, or beside our own: with the address it was most likely meant to be', () => {
    for (const [typed, right] of [
      ['sara@gmial.com', 'sara@gmail.com'],
      ['sara@gmail.co', 'sara@gmail.com'],
      ['sara@hotmial.com', 'sara@hotmail.com'],
      ['sara@seebuyge.com', 'sara@seebuyget.com'],
    ])
      expect([typed, doubtsIn('who', draft({ email: typed }), lists(), false)]).toEqual([typed, [{ kind: 'typo', right }]]);
  });

  it('two real mail houses that look alike are not taken for a slip', () => {
    for (const house of ['ymail.com', 'mail.com', 'gmx.com', 'gmx.net', 'live.com', 'me.com', 'seebuyget.com']) expect([house, kinds(draft({ email: `sara@${house}` }))]).toEqual([house, []]);
  });

  it('a mailbox several people read, one name only, and a name that is on staff already under another address', () => {
    expect(kinds(draft({ email: 'info@leiden.example' }))).toEqual(['shared']);
    expect(kinds(draft({ name: 'Sara' }))).toEqual(['oneName']);
    expect(allDoubts(draft({ name: 'brian  kamau' }), lists(), false)).toEqual([{ kind: 'name', email: 'brian@seebuyget.com' }]);
  });

  it('the same mailbox written another way: one person would approve what they asked for themselves', () => {
    const l = lists({ items: [AMINA, row({ operatorId: 'op_3', email: 'brian.kamau@gmail.com', name: 'Brian Kamau' })] });
    expect(doubtsIn('who', draft({ name: 'Other Person', email: 'briankamau+2@gmail.com' }), l, false)).toEqual([{ kind: 'mailbox', name: 'Brian Kamau' }]);
  });

  it('vetting with money, administration, and every country', () => {
    expect(kinds(draft({ roles: ['vetting', 'money'] }))).toEqual(['both']);
    expect(kinds(draft({ roles: ['admin'] }))).toEqual(['admin']);
    expect(kinds(draft({ countries: ['*'] }))).toEqual(['every']);
  });

  it('a country nobody can sign up in: Caribbean Netherlands chosen for the Netherlands', () => {
    expect(allDoubts(draft({ countries: ['BQ', 'NL'] }), lists(), false)).toEqual([{ kind: 'shut', codes: ['BQ'] }]);
    expect(kinds(draft({ countries: ['BQ'] }), lists({ shut: undefined }))).toEqual([]);
  });

  it('whoever has nobody to be their second is not warned off the one way out of it', () => {
    expect(kinds(draft({ roles: ['admin'], countries: ['*'] }), lists(), true)).toEqual([]);
  });

  it('looked at and said to be right goes on; anything else found since is looked at again', () => {
    const d = draft({ email: 'info@leiden.example' });
    expect(firstOpen(d, lists(), false)).toBe('who');
    const seen = { ...d, looked: { who: doubtKey(doubtsIn('who', d, lists(), false)) } };
    expect(firstOpen(seen, lists(), false)).toBeNull();
    expect(firstOpen({ ...seen, name: 'Sara' }, lists(), false)).toBe('who');
  });

  it('tells a slip of one letter from another word', () => {
    for (const [a, b] of [['gmial.com', 'gmail.com'], ['gmai.com', 'gmail.com'], ['gmaill.com', 'gmail.com'], ['gmqil.com', 'gmail.com']]) expect([a, oneOff(a, b)]).toEqual([a, true]);
    for (const [a, b] of [['gmail.com', 'gmail.com'], ['hotmail.com', 'gmail.com'], ['gmlia.com', 'gmail.com']]) expect([a, oneOff(a, b)]).toEqual([a, false]);
  });
});

describe('what stops it', () => {
  it('a field that is not filled in, in the order they stand', () => {
    expect(stopIn(emptyDraft(), lists())).toEqual({ kind: 'name' });
    expect(stopIn(draft({ email: 'sara@' }), lists())).toEqual({ kind: 'email' });
    expect(stopIn(draft({ from: 'new' }), lists())).toEqual({ kind: 'from' });
    expect(stopIn(draft(), lists())).toBeNull();
  });

  it('somebody who is on staff, or asked for already: with which one, so that it is opened', () => {
    expect(stopIn(draft({ email: ' Brian@SeeBuyGet.com ' }), lists())).toEqual({ kind: 'staff', name: 'Brian Kamau', id: 'op_2' });
    const waiting = [{ proposalId: 'p1', email: 'sara.visser@gmail.com', name: 'Sara' } as StaffWaiting];
    expect(stopIn(draft(), lists({ waiting }))).toEqual({ kind: 'asked', id: 'p1' });
    // A change of somebody's roles that waits is no new colleague.
    expect(stopIn(draft(), lists({ waiting: [{ ...waiting[0], kind: 'roles' } as StaffWaiting] }))).toBeNull();
  });
});

describe('the second person', () => {
  const kenya = row({ operatorId: 'op_3', name: 'Chebet Koech', countries: ['KE'] });
  it('holds administration, works in every country asked, has come in, and is not the one who asks', () => {
    const people = [AMINA, BRIAN, kenya, row({ operatorId: 'op_4', roles: ['money'] }), row({ operatorId: 'op_5', passwordLinkUntil: '2027-01-03T00:00:00.000Z' })];
    expect(secondsFor(people, 'op_1', ['KE']).map((p) => p.operatorId)).toEqual(['op_2', 'op_3']);
    expect(secondsFor(people, 'op_1', ['KE', 'NL']).map((p) => p.operatorId)).toEqual(['op_2']);
    expect(secondsFor(people, 'op_1', ['*']).map((p) => p.operatorId)).toEqual(['op_2']);
  });

  it('two who work in different countries have nobody, each of them', () => {
    const malawi = row({ operatorId: 'op_6', countries: ['MW'] });
    expect(isLonely([kenya, malawi], kenya)).toBe(true);
    expect(isLonely([kenya, AMINA], kenya)).toBe(false);
  });
});

describe('where somebody stands', () => {
  const states = (n: Parameters<typeof staffSteps>[0], d: NewcomerDraft | null = null, lessons: Parameters<typeof staffSteps>[4] = null) => staffSteps(n, d, lists(), false, lessons, NOW).map((s) => s.state);

  it('being filled in: the first part that is not there is the one to do, and a later one that is there is done', () => {
    expect(states(null, emptyDraft({ roles: ['support'] }))).toEqual(['now', 'done', 'todo', 'todo', 'todo', 'todo']);
    expect(states(null, draft())).toEqual(['done', 'done', 'done', 'now', 'todo', 'todo']);
    expect(staffStepToOpen(null, draft(), lists(), false)).toBe('second');
  });

  it('asked for: it waits for somebody else, or for the one who reads it', () => {
    const w = { proposalId: 'p1', name: 'Sara Visser', email: 'sara@x.example' } as StaffWaiting;
    expect(states({ waiting: { ...w, mine: true } })[3]).toBe('waits');
    expect(states({ waiting: { ...w, mine: false } })[3]).toBe('now');
  });

  it('approved: the digits are told them, and after that it waits for them; a dead link is ours to send again', () => {
    const person = row({ passwordLinkUntil: '2027-01-03T00:00:00.000Z', joinCode: '123456' });
    expect(states({ person })[4]).toBe('now');
    expect(states({ person: { ...person, joinCode: undefined } })[4]).toBe('waits');
    expect(linkDead({ passwordLinkUntil: '2026-12-31T00:00:00.000Z' }, NOW)).toBe(true);
    expect(linkDead({ passwordLinkUntil: '2027-01-03T00:00:00.000Z', joinCodeSpent: true }, NOW)).toBe(true);
    expect(linkDead({}, NOW)).toBe(false);
  });

  it('come in: the last step is what they learn first, done when nothing of it is left', () => {
    const person = row({ firstInAt: '2026-12-31T09:00:00.000Z', lastSeenAt: '2027-01-01T09:00:00.000Z' });
    const cell = (state: string) => ({ moduleId: 'm', required: true, state }) as never;
    expect(cameIn(person)).toBe('2026-12-31T09:00:00.000Z');
    expect(states({ person }, null, [cell('passed'), cell('due')])[5]).toBe('waits');
    expect(states({ person }, null, [cell('passed')])[5]).toBe('done');
    expect(staffStepToOpen({ person }, null, lists(), false)).toBe('learn');
  });

  it('the list still opens them for two weeks after they came in, and for nobody who was here before', () => {
    expect(justIn({ proposalId: 'p1', firstInAt: '2026-12-20T00:00:00.000Z' }, NOW)).toBe(true);
    expect(justIn({ proposalId: 'p1', firstInAt: '2026-12-10T00:00:00.000Z' }, NOW)).toBe(false);
    expect(justIn({ firstInAt: '2026-12-31T00:00:00.000Z' }, NOW)).toBe(false);
  });

  it('is found by the request as well as by the account, so that one link works from asking until they are in', () => {
    const person = row({ operatorId: 'op_9', proposalId: 'p1' });
    expect(newcomerOf(lists({ items: [person] }), 'p1')).toEqual({ person });
    expect(newcomerOf(lists({ items: [person] }), 'op_9')).toEqual({ person });
    expect(newcomerOf(lists(), 'gone')).toBeNull();
    expect(newcomerOf(lists(), undefined)).toBeNull();
  });

  it('given back: what the colleague wrote is read first, although everything is filled in', () => {
    const back = { proposalId: 'p1', name: 'Sara Visser', email: 'sara@x.example', by: 'Brian Kamau', at: '2027-01-01T10:00:00.000Z', why: 'Her address' } as never;
    expect(staffStepToOpen({ back }, draft(), lists(), false)).toBe('who');
  });
});

describe('what the lessons do to them', () => {
  const heads = [{ id: 'all', staffRole: 'everyone' }, { id: 'm', staffRole: 'money' }];
  it('only a lesson that is released closes a page: none for vetting, so vetting is open', () => {
    expect(lessonsFor(['vetting', 'money', 'support'], heads, null)).toEqual({ shut: ['money'], days: ['support'], none: false });
    expect(lessonsFor(['vetting'], [{ id: 'm', staffRole: 'money' }], [])).toEqual({ shut: [], days: [], none: true });
  });

  it('passed, it closes nothing any more', () => {
    expect(lessonsFor(['money'], heads, [{ moduleId: 'm', required: true, state: 'passed' } as never])).toEqual({ shut: [], days: [], none: false });
  });

  it('not read yet: said as it will be', () => {
    expect(lessonsFor(['vetting', 'admin'], null, null)).toEqual({ shut: ['vetting'], days: ['admin'], none: false });
  });
});

describe('what was typed', () => {
  afterEach(() => keepNewcomer('op_1', NEW, null));
  it('is kept while the page is open, for whoever typed it and nobody else', () => {
    keepNewcomer('op_1', NEW, draft());
    expect(readNewcomer('op_1')?.name).toBe('Sara Visser');
    expect(readNewcomer('op_2')).toBeNull();
  });

  it('comes back as it was sent, and is looked at anew', () => {
    const d = draftOf({ name: 'Sara Visser', email: 'sara@x.example', from: 'From Leiden.', roles: ['support'], countries: ['NL'] });
    expect(d).toEqual({ name: 'Sara Visser', email: 'sara@x.example', from: 'From Leiden.', roles: ['support'], countries: ['NL'], looked: {} });
  });
});

describe('opened from another page', () => {
  it('is answered once, also by a page that is open already', () => {
    let heard = 0;
    const off = onStaffAsk(() => (heard += 1));
    openStaffSteps({ id: 'p1' });
    expect(heard).toBe(1);
    expect(takeStaffAsk()).toEqual({ id: 'p1' });
    expect(takeStaffAsk()).toBeNull();
    off();
    openStaffSteps({});
    expect(heard).toBe(1);
    takeStaffAsk();
  });
});

describe('the pages a role opens', () => {
  it('are those of the menu, and the books are read with Money alone', () => {
    expect(pagesOf([])).toEqual([]);
    expect(pagesOf(['support'])).toContain('support');
    expect(pagesOf(['support'])).not.toContain('staff');
    expect(pagesOf(['admin'])).toContain('staff');
  });
});
