import { afterEach, describe, expect, it } from 'vitest';
import {
  aboardLine,
  blameIn,
  doubtKey,
  doubtsIn,
  emptyStop,
  firstOpen,
  keepStop,
  mayLeave,
  numberIn,
  onStopAsk,
  openBefore,
  openStop,
  oursIn,
  readStop,
  standingOf,
  standsKey,
  stepToOpen,
  stopSteps,
  stopsWaiting,
  takeStopAsk,
  tellerIn,
  toSend,
  waitsOnReader,
  wantsIn,
  type StopDraft,
  type StopRow,
  type StopSubject,
} from './stopSteps';
import { t } from '../../shared/i18n';

/*
 * 2027-01-01 — what the steps to stop a shop, a hub, a driver or a fleet work out (the owner: "then continue with stopping a shop, hub or
 * driver"). Somebody's income stands still the moment one of us presses the button: what has to be known first, and what is pointed out, is held
 * here, and so is what is not pointed out, for a warning on everything is read by nobody.
 */
const ME = 'Amina Otieno';
const subject = (over: Partial<StopSubject> = {}): StopSubject => ({ who: 'driver~did:amos', kind: 'driver', name: 'Amos Kiprotich', stopped: false, callWho: 'own', callHeld: true, before: [], cases: [], driver: { onShift: true, aboard: [], toFetch: 0, officeLoads: 0 }, ...over });
const SHOP = subject({ who: 'shop~did:njeri', kind: 'shop', name: 'Duka la Njeri', driver: undefined, shop: { shelf: 4, coming: 1, booked: 0 } });
const HUB = subject({ who: 'hub~mdp_1', kind: 'hub', name: 'Ruiru hub', driver: undefined, hub: { floor: 9, offered: 2, coming: 1, onlyHubFor: ['Ruiru', 'Juja'] } });
const FLEET = subject({ who: 'fleet~did:kilima', kind: 'fleet', name: 'Kilima Logistics', driver: undefined, fleet: { drivers: 12, onShift: 3, loads: 4, bags: 2, parcels: 0 } });
const LADEN = subject({ driver: { onShift: true, plate: 'KDA 001A', aboard: [{ what: 'bag', code: 'HB-1042', parcels: 9, to: 'Ruiru hub' }], toFetch: 1, officeLoads: 0 } });
const full = (s: StopSubject, over: Partial<StopDraft> = {}): StopDraft =>
  emptyStop({ cause: 'goods', source: 'seen', sourceWords: 'At the counter, 30 December', heard: 'spoke', heardWords: 'It was in the other van', read: standsKey(s), reason: 'A bag left with 12 parcels on 30 December and came in with 9.', ...over });

describe('what the steps ask', () => {
  it('starts at who it is; then one part after the other, and the first that is open is the one to do', () => {
    expect(stopSteps(null, emptyStop(), ME).map((x) => x.state)).toEqual(['now', 'todo', 'todo', 'todo', 'todo', 'todo']);
    expect(stepToOpen(null, emptyStop(), ME)).toBe('who');
    const s = SHOP;
    expect(stopSteps(s, emptyStop(), ME).map((x) => x.state)).toEqual(['done', 'now', 'todo', 'todo', 'todo', 'todo']);
    expect(wantsIn('what', emptyStop(), s)).toBe('cause');
    expect(wantsIn('what', emptyStop({ cause: 'goods' }), s)).toBe('source');
    expect(wantsIn('what', emptyStop({ cause: 'goods', source: 'person' }), s)).toBe('sourceWords');
    // A case of ours says by itself where we know it from; its number typed will do where it is another one.
    expect(wantsIn('what', emptyStop({ cause: 'goods', source: 'case', caseId: 'c-1' }), s)).toBeNull();
    expect(wantsIn('what', emptyStop({ cause: 'goods', source: 'case' }), s)).toBe('sourceWords');
    expect(wantsIn('heard', emptyStop(), s)).toBe('heard');
    expect(wantsIn('heard', emptyStop({ heard: 'spoke' }), s)).toBe('heardWords');
    expect(wantsIn('heard', emptyStop({ heard: 'notYet' }), s)).toBe('notYetWords');
    expect(wantsIn('heard', emptyStop({ heard: 'noAnswer' }), s)).toBeNull();
    expect(wantsIn('words', emptyStop({ reason: 'Too little said' }), s)).toBe('reason');
    const d = full(s);
    expect(firstOpen(d, s, ME)).toBeNull();
    expect(stepToOpen(s, d, ME)).toBe('words');
    expect(stopSteps(s, d, ME).map((x) => x.state)).toEqual(['done', 'done', 'done', 'done', 'now', 'todo']);
    expect(stopSteps(s, d, ME, true).map((x) => x.state)).toEqual(['done', 'done', 'done', 'done', 'done', 'waits']);
  });

  it('goes no further than who it is where they are stopped already, closed, or take nothing new as it is', () => {
    for (const s of [subject({ stopped: true }), subject({ cannot: 'closed' }), subject({ cannot: 'notWorking' })]) {
      expect(stepToOpen(s, full(s), ME)).toBe('who');
      expect(stopSteps(s, full(s), ME).map((x) => x.state)).toEqual(['now', 'todo', 'todo', 'todo', 'todo', 'todo']);
    }
  });

  it('what stands there is read by going on from it, and read again once it is otherwise', () => {
    const d = full(SHOP, { read: undefined });
    expect(wantsIn('there', d, SHOP)).toBe('read');
    expect(mayLeave('there', d, SHOP, ME)).toBe(true);
    expect(openBefore(d, SHOP, ME)).toBe('there');
    const later = { ...SHOP, shop: { shelf: 5, coming: 0, booked: 0 } };
    expect(openBefore(full(SHOP), SHOP, ME)).toBeNull();
    expect(openBefore(full(SHOP), later, ME)).toBe('there');
  });

  it('asks what becomes of what is aboard only of a driver who has something aboard', () => {
    expect(wantsIn('there', full(LADEN), LADEN)).toBe('when');
    expect(mayLeave('there', full(LADEN), LADEN, ME)).toBe(false);
    expect(wantsIn('there', full(LADEN, { when: 'empty' }), LADEN)).toBeNull();
    expect(wantsIn('there', full(subject()), subject())).toBeNull();
  });
});

describe('what is pointed out', () => {
  const kinds = (part: Parameters<typeof doubtsIn>[0], d: StopDraft, s: StopSubject) => doubtsIn(part, d, s, ME).map((x) => x.kind);

  it('a whole fleet for what one driver did, and not for what its office did', () => {
    expect(doubtsIn('what', full(FLEET), FLEET, ME)).toEqual([{ kind: 'oneDriver', drivers: 12 }]);
    expect(kinds('what', full(FLEET, { cause: 'money' }), FLEET)).toEqual([]);
    expect(kinds('what', full(FLEET), { ...FLEET, fleet: { ...FLEET.fleet!, drivers: 1 } })).toEqual([]);
    expect(kinds('what', full(SHOP), SHOP)).toEqual([]);
  });

  it('nobody heard, where nobody is in danger; where it cannot wait, nothing is said', () => {
    const d = full(SHOP, { heard: 'notYet', heardWords: 'No time today' });
    expect(kinds('heard', d, SHOP)).toEqual(['notHeard']);
    for (const cause of ['safety', 'identity', 'authority'] as const) expect(kinds('heard', { ...d, cause }, SHOP)).toEqual([]);
    expect(kinds('heard', full(SHOP, { heard: 'noAnswer' }), SHOP)).toEqual([]);
  });

  it('the only hub of its areas, and a vehicle that stops with things aboard', () => {
    expect(doubtsIn('there', full(HUB), HUB, ME)).toEqual([{ kind: 'onlyHub', areas: ['Ruiru', 'Juja'] }]);
    expect(kinds('there', full(HUB), { ...HUB, hub: { ...HUB.hub!, onlyHubFor: [] } })).toEqual([]);
    expect(doubtsIn('there', full(LADEN, { when: 'now' }), LADEN, ME)).toEqual([{ kind: 'atOnce', aboard: 1 }]);
    expect(kinds('there', full(LADEN, { when: 'empty' }), LADEN)).toEqual([]);
  });

  it('a phone number, an account or an address in what they will read; not a date, a count, a code of ours or an amount', () => {
    for (const [text, said] of [
      ['Call 0712 345 678 about this', '0712 345 678'],
      ['Write to +254 712 345 678.', '+254 712 345 678'],
      ['Paid to 12345678901 and not to us', '12345678901'],
      ['Tell njeri@example.com what happened', 'njeri@example.com'],
    ] as const)
      expect(numberIn(text)).toBe(said);
    for (const text of ['A bag left with 12 parcels on 30-12-2026 and came in with 9', 'On 2026-12-30 at 14:30, bag HB-1042', 'Parcel PUD-10234567 was opened', 'KES 12,500 was missing on 3 days', 'On 30/12/2026 12 parcels were short']) expect(numberIn(text)).toBeNull();
  });

  it('who told us, where their name stands in what they will read; never a name of the one it is about', () => {
    const told = { source: 'person' as const, sourceWords: 'Wanjiru of the shop next door called me' };
    expect(tellerIn({ ...told, reason: 'Wanjiru’s parcel was opened at your counter' }, 'Duka la Njeri')).toBe('Wanjiru’s');
    expect(tellerIn({ ...told, reason: 'A parcel was opened at your counter' }, 'Duka la Njeri')).toBeNull();
    expect(tellerIn({ ...told, sourceWords: 'A customer of Njeri told us', reason: 'Duka la Njeri gave a parcel without a code' }, 'Duka la Njeri')).toBeNull();
    expect(tellerIn({ source: 'seen', sourceWords: 'Wanjiru', reason: 'Wanjiru was there' }, 'Duka la Njeri')).toBeNull();
  });

  it('a name of ours in it, and a word that calls them guilty, in each language', () => {
    expect(oursIn('Amina looked at the pictures of 30 December', ME, 'Duka la Njeri')).toBe('Amina');
    expect(oursIn('We looked at the pictures', ME, 'Duka la Njeri')).toBeNull();
    expect(oursIn('Otieno did not hand it over', ME, 'Peter Otieno')).toBeNull();
    for (const word of ['stole', 'gestolen', 'voleur', 'mwizi', 'крадец', 'ሌባ', 'لص', 'اللصوص', 'fraude']) expect(blameIn(`... ${word} ...`), word).toBe(word);
    for (const text of ['Three parcels did not arrive', 'De chauffeur liet niets weten', 'Vifurushi vitatu havikufika', 'Три пратки не пристигнаха', 'ሦስት ጥቅሎች አልደረሱም', 'ثلاثة طرود لم تصل', 'Trois colis volumineux']) expect(blameIn(text), text).toBeNull();
  });

  it('is asked once more as soon as something else is found: a tick is for exactly what was looked at', () => {
    const d = full(SHOP, { reason: 'Call 0712 345 678 about the parcel of 30 December' });
    expect(mayLeave('words', d, SHOP, ME)).toBe(false);
    const ticked = { ...d, looked: { words: doubtKey(doubtsIn('words', d, SHOP, ME)) } };
    expect(mayLeave('words', ticked, SHOP, ME)).toBe(true);
    expect(mayLeave('words', { ...ticked, reason: `${d.reason}. Amina` }, SHOP, ME)).toBe(false);
  });
});

describe('what is sent, and what is kept', () => {
  afterEach(() => {
    keepStop(ME, 'shop~1', null);
    takeStopAsk();
  });

  it('sends what was filled in, trimmed; the case only where it is the source, and what is aboard only where something is', () => {
    expect(toSend(full(SHOP, { sourceWords: ' At the counter ', caseId: 'c-1', when: 'now', days: 3 }), SHOP, ME)).toEqual({ cause: 'goods', source: 'seen', sourceWords: 'At the counter', heard: 'spoke', heardWords: 'It was in the other van', reason: 'A bag left with 12 parcels on 30 December and came in with 9.', lookInDays: 3, by: ME });
    expect(toSend(full(LADEN, { source: 'case', sourceWords: '', caseId: 'c-1', when: 'empty' }), LADEN)).toMatchObject({ source: 'case', caseId: 'c-1', when: 'empty' });
  });

  it('keeps what is written per person and per who it is about, and forgets it once sent', () => {
    keepStop(ME, 'shop~1', emptyStop({ reason: 'Mine' }));
    expect(readStop(ME, 'shop~1')?.reason).toBe('Mine');
    expect(readStop('Brian Kamau', 'shop~1')).toBeNull();
    expect(readStop(ME, 'shop~2')).toBeNull();
    keepStop(ME, 'shop~1', null);
    expect(readStop(ME, 'shop~1')).toBeNull();
  });

  it('an ask made before the page was there is taken once; while it is open it is heard', () => {
    openStop({ show: 'shop~1' });
    expect(takeStopAsk()).toEqual({ show: 'shop~1' });
    expect(takeStopAsk()).toBeNull();
    let heard = 0;
    const off = onStopAsk(() => void (heard += 1));
    openStop({ steps: {} });
    expect(heard).toBe(1);
    off();
    openStop({ steps: {} });
    expect(heard).toBe(1);
  });
});

describe('where a stop stands for the reader', () => {
  const row = (over: Partial<StopRow> = {}): StopRow => ({ stopId: 's1', who: 'shop~1', callWho: 'own', callHeld: true, kind: 'shop', name: 'Duka la Njeri', at: '2027-01-01T08:00:00.000Z', reason: 'x', lookAgainBy: '2027-01-08T08:00:00.000Z', due: false, kept: [], yours: false, aboard: [], ...over });
  const ANSWER = { words: 'It was in the back room', at: '2027-01-02T08:00:00.000Z', answerBy: '2027-01-16T08:00:00.000Z' };
  it('an answer waits on whoever did not stop them; its day on everybody; the rest runs, or is over', () => {
    expect(standingOf(row())).toBe('runs');
    expect(standingOf(row({ due: true, yours: true }))).toBe('due');
    expect(standingOf(row({ answer: ANSWER }))).toBe('answer');
    expect(standingOf(row({ answer: ANSWER, due: true, yours: true }))).toBe('answerYours');
    expect(standingOf(row({ answer: ANSWER, ended: { at: '2027-01-03T08:00:00.000Z', why: 'lifted' } }))).toBe('over');
    expect([row(), row({ answer: ANSWER, yours: true }), row({ answer: ANSWER }), row({ due: true })].map(waitsOnReader)).toEqual([false, false, true, true]);
    expect(stopsWaiting(null)).toBeNull();
    expect(stopsWaiting([row(), row({ due: true })])).toBe(1);
  });
  it('says what is aboard with where it goes, and without where that is not known', () => {
    expect(aboardLine({ what: 'bag', code: 'HB-1042', parcels: 9, to: 'Ruiru hub' }, t)).toBe(t('tower.st.goesTo', { what: t('tower.st.bag', { code: 'HB-1042', n: 9 }), to: 'Ruiru hub' }));
    expect(aboardLine({ what: 'load', code: 'FRT-001' }, t)).toBe(t('tower.st.load', { code: 'FRT-001' }));
    // Parcels a counter handed them without a bag: how many go to one shop, and which where it is one.
    expect(aboardLine({ what: 'parcel', code: '', parcels: 3, to: 'Riverside Corner' }, t)).toBe(t('tower.st.goesTo', { what: t('tower.st.loose', { n: 3 }), to: 'Riverside Corner' }));
    expect(aboardLine({ what: 'parcel', code: 'PUD-1', parcels: 1 }, t)).toBe(`${t('tower.st.loose', { n: 1 })} · PUD-1`);
  });
});
