import { describe, expect, it } from 'vitest';
import { backWhys, differsIn, emptyJoin, joinSteps, joinStepsOf, licenceFar, licenceOver, openBefore, toLetIn, wantsIn, type JoinDraft, type JoinSheet } from './joinSteps';

/*
 * 2027-01-01 — LETTING SOMEBODY IN, STEP BY STEP: the rules with no screen in them (joinSteps.ts). What each of them is asked, what holds the way
 * on, what is found not the same, and what is sent.
 */
const NOW = Date.parse('2027-01-01T09:00:00Z');
const sheet = (over: Partial<JoinSheet> = {}): JoinSheet => ({ who: 'shop~did:amani', kind: 'shop', name: 'Duka la Amani', country: 'KE', person: 'Grace Wanjiru', numberHeld: true, idPhoto: 'med_id', licencePhoto: 'med_licence', placePhotos: ['med_front'], place: { address: 'Kibera Drive 4', by: 'pin' } as JoinSheet['place'], recordToCheck: false, seconds: ['Brian Kamau'], ...over });
const good: JoinDraft = { ...emptyJoin(), sameName: true, numberEnd: '4417', numberSame: true, idValid: 'yes', licenceSame: true, licenceUntil: '2027-12-31', placeSame: true };

describe('what is asked of whom', () => {
  it('a shop and a hub have a place to show; a driver has none, and a record only where the law of their country asks it', () => {
    expect(joinStepsOf(sheet())).toEqual(['card', 'licence', 'place', 'decide']);
    expect(joinStepsOf(sheet({ kind: 'hub' }))).toEqual(['card', 'licence', 'place', 'decide']);
    expect(joinStepsOf(sheet({ kind: 'driver' }))).toEqual(['card', 'licence', 'decide']);
    expect(joinStepsOf(sheet({ kind: 'driver', recordToCheck: true }))).toEqual(['card', 'licence', 'record', 'decide']);
  });

  it('one thing after another, and the first that is missing is named', () => {
    const d = emptyJoin();
    expect(wantsIn('card', d, sheet())).toBe('name');
    expect(wantsIn('card', { ...d, sameName: true }, sheet())).toBe('number');
    expect(wantsIn('card', { ...d, sameName: true }, sheet({ numberHeld: false }))).toBe('valid');
    expect(wantsIn('card', good, sheet())).toBeNull();
    expect(wantsIn('licence', { ...d, licenceSame: true }, sheet())).toBe('until');
    expect(wantsIn('licence', { ...d, licenceSame: true, licenceUntil: '2027-02-31' }, sheet())).toBe('until');
    expect(wantsIn('licence', { ...d, licenceSame: true }, sheet({ kind: 'hub' }))).toBeNull();
    expect(wantsIn('place', d, sheet())).toBe('place');
    expect(openBefore({ ...good, licenceSame: undefined }, sheet())).toBe('licence');
    expect(openBefore(good, sheet())).toBeNull();
  });

  it('a paper that was never sent cannot be answered for: the way in is closed, whatever was filled in', () => {
    expect(openBefore(good, sheet({ idPhoto: undefined }))).toBe('card');
    expect(wantsIn('licence', good, sheet({ licencePhoto: undefined }))).toBe('photo');
  });

  it('a place still standing where its address put it holds the way in, whatever the photos show', () => {
    const s = sheet({ place: { address: 'Kibera Drive 4', by: 'address' } as JoinSheet['place'] });
    expect(wantsIn('place', good, s)).toBe('pin');
    expect(openBefore(good, s)).toBe('place');
  });
});

describe('what is found', () => {
  it('everything the same: nothing differs, and no why is sent', () => {
    expect(differsIn(good, sheet())).toEqual([]);
    expect(toLetIn({ ...good, why: 'left over' }, sheet(), 'Amina')).toEqual({ sameName: true, numberEnd: '4417', idValid: 'yes', licenceSame: true, licenceUntil: '2027-12-31', placeSame: true, by: 'Amina' });
  });

  it('a card with no last day is no difference; one that is over, another name, another number, another licence and another place are', () => {
    expect(differsIn({ ...good, idValid: 'noDate' }, sheet())).toEqual([]);
    expect(differsIn({ ...good, sameName: false, numberSame: false, idValid: 'over', licenceSame: false, placeSame: false }, sheet())).toEqual(['name', 'number', 'over', 'licence', 'place']);
    // A driver shows no place, and a number we do not hold cannot differ.
    expect(differsIn({ ...good, placeSame: false, numberSame: false }, sheet({ kind: 'driver', numberHeld: false }))).toEqual([]);
  });

  it('a licence that ran out is over from the day after its last; a year far ahead is pointed out', () => {
    expect(licenceOver({ ...good, licenceUntil: '2026-12-31' }, NOW)).toBe(true);
    expect(licenceOver({ ...good, licenceUntil: '2027-01-01' }, NOW)).toBe(false);
    expect(licenceFar({ ...good, licenceUntil: '2037-01-01' }, NOW)).toBe(false);
    expect(licenceFar({ ...good, licenceUntil: '2072-01-01' }, NOW)).toBe(true);
  });

  it('why it goes back: a photo nobody can read says only that; otherwise everything found', () => {
    expect(backWhys({ ...good, sameName: false, unreadable: 'card' }, sheet(), NOW)).toEqual(['unreadableCard']);
    expect(backWhys({ ...good, sameName: false, licenceUntil: '2026-06-30' }, sheet(), NOW)).toEqual(['name', 'licenceOver']);
  });

  it('a hub is asked no last day of its licence, and a driver’s record goes along only where it is asked', () => {
    expect(toLetIn(good, sheet({ kind: 'hub', numberHeld: false }), undefined)).toEqual({ sameName: true, idValid: 'yes', licenceSame: true, placeSame: true });
    expect(toLetIn({ ...good, recordClear: true }, sheet({ kind: 'driver', recordToCheck: true }), undefined)).toMatchObject({ recordClear: true });
    expect(toLetIn({ ...good, recordClear: true }, sheet({ kind: 'driver' }), undefined)).not.toHaveProperty('recordClear');
  });

  it('one that waits for a second person is at the decision, and nothing before it opens again', () => {
    const s = sheet({ waits: { who: 'shop~did:amani', kind: 'shop', name: 'Duka la Amani', state: 'waits', differs: ['name'], why: 'x', by: 'Amina', at: '2027-01-01T08:00:00Z', yours: false } });
    expect(joinSteps(s, emptyJoin(), 'decide', false).map((x) => [x.key, x.state, x.open])).toEqual([['card', 'done', false], ['licence', 'done', false], ['place', 'done', false], ['decide', 'waits', true]]);
  });
});
