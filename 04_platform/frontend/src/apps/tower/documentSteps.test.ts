// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import {
  askReady,
  doubtsOf,
  draftText,
  emptyEntry,
  figureChanges,
  figuresIn,
  findIn,
  foundKey,
  givenBack,
  keepDraft,
  kindAndCountry,
  mendLists,
  overtaken,
  readDraft,
  startsOnAfter,
  systemMoved,
  textReady,
  textStepToOpen,
  textSteps,
  toldAhead,
  unsaidFigures,
  wordsChanged,
  wordsOf,
  type DocEntry,
  type DocVersion,
  type NamedCompany,
} from './documentSteps';

/*
 * 2027-01-01 — what may be wrong with a text everybody agrees to, and whose turn it is (documentSteps.ts). Each case here is a text that would
 * have been published without a word before: the check is what the second person had to find by eye.
 */
const NOW = 'Opening words.\n\n## What waits\n\n- A parcel waits at the shop for 3 days at no charge. The receiver is reminded.\n- An order that is not handed in within 7 days ends by itself.\n\n## Money\n\n- A payment goes out after a person approved it.\n- It is shown in your app.\n\n## Your data\n\n- What is kept is in “Your data”.';
const COMPANIES: NamedCompany[] = [
  { country: 'KE', names: ['SeeBuyGet Kenya', 'SeeBuyGet Kenya Limited'] },
  { country: 'TZ', names: ['SeeBuyGet Tanzania Limited'] },
];
const version = (over: Partial<DocVersion> = {}): DocVersion => ({ versionId: 'dv_1', kind: 'terms', number: 1, title: 'Terms of use', body: NOW, changeNote: 'The first.', askAgain: true, status: 'published', writtenBy: 'Amina', writtenAt: '2026-10-25T09:00:00.000Z', publishedAt: '2026-10-25T09:00:00.000Z', agreed: 3, ...over });
const entry = (over: Partial<DocEntry> = {}): DocEntry => ({ key: 'terms', kind: 'terms', path: '/terms/', current: version(), agreedEver: 34, versions: [version()], ...over });
const kinds = (body: string, e: DocEntry = entry(), title = 'Terms of use') => findIn({ title, body }, e, COMPANIES).map((f) => f.kind);

describe('what stands out in a text', () => {
  it('nothing, in the text that is in use, and in one with only clearer words', () => {
    expect(findIn(version(), entry(), COMPANIES)).toEqual([]);
    expect(kinds(NOW.replace('ends by itself', 'ends without anybody doing anything'))).toEqual([]);
  });

  it('another figure than the system keeps to, sentence beside sentence; a number in words is the same figure', () => {
    const found = findIn({ title: 'Terms of use', body: NOW.replace('3 days at no charge', '5 days at no charge') }, entry(), COMPANIES);
    expect(found).toEqual([{ kind: 'figure', pairs: [{ was: 'A parcel waits at the shop for 3 days at no charge.', is: 'A parcel waits at the shop for 5 days at no charge.' }] }]);
    expect(kinds(NOW.replace('3 days at no charge', 'three days at no charge'))).toEqual([]);
    expect(figuresIn('Within seven days, or 2.5 out of 5')).toEqual(['7', '2.5', '5']);
  });

  it('holds it against the system’s own text where the version in use is older than that', () => {
    // In use: 7 days. The system: 14. A text written from the one in use carries the old figure on.
    const e = entry({ system: { title: 'Terms of use', body: NOW.replace('within 7 days', 'within 14 days'), reads: 'r2' } });
    const found = findIn({ title: 'Terms of use', body: NOW.replace('The receiver is reminded.', 'The receiver is reminded in the app.') }, e, COMPANIES);
    expect(found).toEqual([{ kind: 'figure', pairs: [{ was: 'An order that is not handed in within 14 days ends by itself.', is: 'An order that is not handed in within 7 days ends by itself.' }] }]);
  });

  it('a figure the system’s text has nowhere, or a sentence that lost its figure', () => {
    expect(findIn({ title: 'Terms of use', body: `${NOW}\n- Photos are gone after 45 days.` }, entry(), COMPANIES)).toEqual([{ kind: 'fresh', said: ['Photos are gone after 45 days.'] }]);
    expect(kinds(NOW.replace('within 7 days ends', 'in time ends'))).toEqual(['figure']);
  });

  it('a place left open, a link that opens nothing, and lists that came without their marks: none can be sent so', () => {
    const open = findIn({ title: 'Terms of use', body: NOW.replace('Opening words.', 'You agree with [name of the company], TODO address ____.') }, entry(), COMPANIES);
    expect(open).toEqual([{ kind: 'open', said: ['[name of the company]', 'TODO', '____'] }]);
    const link = NOW.replace('“Your data”', '[Your data](privacy) and [here](/privacy/)');
    expect(findIn({ title: 'Terms of use', body: link }, entry(), COMPANIES)).toEqual([{ kind: 'link', said: ['[Your data](privacy)'] }]);
    const word = NOW.replace('- It is shown', '• It is shown').replace('- What is kept', '– What is kept');
    expect(findIn({ title: 'Terms of use', body: word }, entry(), COMPANIES)).toEqual([{ kind: 'lists', n: 2 }]);
    expect(mendLists(word)).toBe(NOW);
  });

  it('the headings gone, or a whole part; not a heading that only has other words', () => {
    expect(findIn({ title: 'Terms of use', body: NOW.replace(/## /g, '') }, entry(), COMPANIES)).toEqual([{ kind: 'headings', n: 3 }]);
    const without = NOW.slice(0, NOW.indexOf('## Your data')).trim();
    expect(findIn({ title: 'Terms of use', body: without }, entry(), COMPANIES)).toEqual([{ kind: 'parts', names: ['Your data'] }]);
    expect(kinds(NOW.replace('## Money', '## What you are paid'))).toEqual([]);
  });

  it('the company of another country, in a country’s text or in everybody’s; and our own company there not named', () => {
    const ke = emptyEntry('terms', 'KE');
    const body = (name: string) => `## Who you agree with\n\n- In Kenya you agree with ${name}.`;
    expect(kinds(body('SeeBuyGet Kenya Limited'), ke)).toEqual([]);
    expect(findIn({ title: 'Terms', body: body('SeeBuyGet Tanzania Limited') }, ke, COMPANIES)).toEqual([
      { kind: 'company', name: 'SeeBuyGet Tanzania Limited', country: 'TZ' },
      { kind: 'noCompany', names: ['SeeBuyGet Kenya', 'SeeBuyGet Kenya Limited'] },
    ]);
    expect(findIn({ title: 'Terms of use', body: `${NOW}\n\nYou agree with SeeBuyGet Kenya.` }, entry(), COMPANIES)).toEqual([{ kind: 'company', name: 'SeeBuyGet Kenya', country: 'KE' }]);
    // A country with no company of ours on record, and its notice on cookies: nothing to name.
    expect(kinds('## Who\n\n- We match.', emptyEntry('terms', 'UG'))).toEqual([]);
    expect(kinds('## Cookies\n\n- None.', emptyEntry('cookies', 'KE'))).toEqual([]);
  });

  it('a country’s own text has nothing of the system’s to hold its figures against: each is named, to hold against its source', () => {
    expect(findIn({ title: 'Terms', body: 'In Kenya you agree with SeeBuyGet Kenya. A complaint is answered within 21 days.' }, emptyEntry('terms', 'KE'), COMPANIES)).toEqual([{ kind: 'fresh', said: ['A complaint is answered within 21 days.'] }]);
  });
});

describe('what a change asks of people', () => {
  it('a figure that changes while “nothing changes” is said; a few words that would stop everybody; and no time ahead in the European Union', () => {
    const e = entry();
    const five = NOW.replace('3 days at no charge', '5 days at no charge');
    expect(doubtsOf(e, five, false, 0).map((d) => d.kind)).toEqual(['figures']);
    expect(doubtsOf(e, five, true, 15)).toEqual([]);
    expect(doubtsOf(e, five, true, 0)).toEqual([{ kind: 'early' }]);
    const clearer = NOW.replace('ends by itself', 'stops by itself');
    expect(wordsChanged(NOW, clearer)).toBe(2);
    expect(doubtsOf(e, clearer, true, 15)).toEqual([{ kind: 'few', n: 2 }]);
    expect(doubtsOf(e, clearer, false, 0)).toEqual([]);
    // The system’s own text as it is: whether people agree again came with it, and only the day is chosen here.
    expect(doubtsOf(e, five, false, 0, true)).toEqual([]);
    expect(doubtsOf(e, clearer, true, 0, true)).toEqual([{ kind: 'early' }]);
    // Nothing chosen yet, or a country’s first text: nothing to doubt.
    expect(doubtsOf(e, five, undefined, undefined)).toEqual([]);
    expect(doubtsOf(emptyEntry('terms', 'NL'), 'A first text.', true, 0)).toEqual([]);
  });

  it('time ahead is for the terms and the code of conduct, for everybody or in a country of the European Union', () => {
    expect(toldAhead({ kind: 'terms' })).toBe(true);
    expect(toldAhead({ kind: 'conduct', country: 'NL' })).toBe(true);
    expect(toldAhead({ kind: 'terms', country: 'KE' })).toBe(false);
    expect(toldAhead({ kind: 'privacy' })).toBe(false);
  });

  it('the figures that change and are not in the note people read', () => {
    const five = NOW.replace('3 days at no charge', '5 days at no charge');
    expect(unsaidFigures(NOW, five, 'Clearer words')).toHaveLength(1);
    expect(unsaidFigures(NOW, five, 'A parcel now waits five days at no charge.')).toEqual([]);
    expect(figureChanges(NOW, NOW)).toEqual({ other: [], fresh: [] });
  });

  it('whole days ahead, as the server counts them', () => {
    expect(startsOnAfter(15, Date.parse('2027-01-01T10:00:00Z'))).toBe('2027-01-17');
    expect(startsOnAfter(15, Date.parse('2027-01-01T00:00:00Z'))).toBe('2027-01-16');
  });
});

describe('a text begun and not sent', () => {
  afterEach(() => globalThis.localStorage?.clear());

  it('is kept in this browser, and one kept before the steps existed is read with its note', () => {
    keepDraft('terms', draftText({ title: 'T', body: 'B', note: 'N', asks: true }));
    expect(readDraft('terms')).toMatchObject({ title: 'T', body: 'B', note: 'N', asks: true });
    globalThis.localStorage.setItem('sbg-document-draft:terms', JSON.stringify({ title: 'T', body: 'Mine', changeNote: 'Old note', askAgain: false }));
    expect(readDraft('terms')).toMatchObject({ body: 'Mine', note: 'Old note', from: '' });
    // The tick nobody had to answer is no answer.
    expect(readDraft('terms')!.asks).toBeUndefined();
    keepDraft('terms', null);
    expect(readDraft('terms')).toBeNull();
  });

  it('of the system’s text has the words the server has now; a release in between asks to read it once more', () => {
    const e = entry({ system: { title: 'Terms of use', body: 'New.', reads: 'r2', news: { changeNote: 'What is new.', askAgain: true } } });
    const d = draftText({ system: 'r2' });
    expect(wordsOf(d, e)).toEqual({ title: 'Terms of use', body: 'New.', note: 'What is new.', asks: true });
    expect(systemMoved(d, e)).toBe(false);
    expect(systemMoved(draftText({ system: 'r1' }), e)).toBe(true);
    expect(systemMoved(d, entry())).toBe(true);
  });

  it('begun before somebody else published another version: said, so that what was new in it is not lost without a word', () => {
    const e = entry({ current: version({ versionId: 'dv_2', number: 2 }) });
    const d = draftText({ title: 'Terms of use', body: NOW, basedOn: 'dv_1' });
    expect(overtaken(d, e)).toBe(true);
    expect(overtaken({ ...d, basedOn: 'dv_2' }, e)).toBe(false);
    expect(findIn(d, e, COMPANIES, true)).toEqual([{ kind: 'overtaken' }]);
  });

  it('a text that was given back after the version in use can be gone on with; not the system’s own, and not an old one', () => {
    const back = version({ versionId: 'dv_9', status: 'declined', number: undefined, publishedAt: undefined, decidedAt: '2026-12-30T09:00:00.000Z', reason: 'Name the court' });
    expect(givenBack(entry({ versions: [back, version()] }))?.reason).toBe('Name the court');
    expect(givenBack(entry({ versions: [{ ...back, system: 'r1' }, version()] }))).toBeUndefined();
    expect(givenBack(entry({ versions: [{ ...back, decidedAt: '2026-10-01T09:00:00.000Z' }, version()] }))).toBeUndefined();
  });
});

describe('whose turn it is', () => {
  const states = (e: DocEntry, d = null as Parameters<typeof textSteps>[1]) => textSteps(e, d, COMPANIES).map((s) => s.state).join(' ');
  const good = draftText({ title: 'Terms of use', body: NOW.replace('ends by itself', 'stops by itself'), from: 'Our own reading', note: 'Clearer words about orders.' });

  it('in order; a release changed the system’s text; nothing there yet', () => {
    expect(states(entry())).toBe('done skip skip skip skip done');
    expect(textStepToOpen(entry(), null, COMPANIES)).toBe('look');
    expect(states(entry({ system: { title: 'T', body: 'B' } }))).toBe('now todo todo todo todo todo');
    expect(states(emptyEntry('terms', 'KE'))).toBe('now todo todo todo todo todo');
  });

  it('a draft goes on where it stands: the text with its source, what people read, then who agrees and from when', () => {
    expect([textStepToOpen(entry(), { ...good, from: '' }, COMPANIES), textStepToOpen(entry(), { ...good, note: '' }, COMPANIES), textStepToOpen(entry(), good, COMPANIES)]).toEqual(['text', 'say', 'ask']);
    expect(states(entry(), good)).toBe('done done done now todo todo');
    expect(textReady(draftText({ title: 'Terms of use', body: NOW, from: 'Us' }), entry(), COMPANIES)).toBe(false);
    expect(textReady({ ...good, link: 'www.example.com' }, entry(), COMPANIES)).toBe(false);
    // Nothing is chosen for them: whether people agree again, and from which day.
    expect([askReady(good, entry()), askReady({ ...good, asks: false }, entry()), askReady({ ...good, asks: false, notice: 0 }, entry())]).toEqual([false, false, true]);
    expect(askReady({ ...good, notice: 15 }, emptyEntry('terms', 'KE'))).toBe(true);
  });

  it('what stands out is looked at before it goes on, and looked at again when something new does', () => {
    const five = { ...good, body: NOW.replace('3 days at no charge', '5 days at no charge') };
    expect(textReady(five, entry(), COMPANIES)).toBe(false);
    const looked = { ...five, looked: foundKey(findIn(five, entry(), COMPANIES)) };
    expect(textReady(looked, entry(), COMPANIES)).toBe(true);
    expect(textReady({ ...looked, body: `${looked.body}\n- Photos are gone after 45 days.` }, entry(), COMPANIES)).toBe(false);
    // A place left open is not a matter of looking.
    const open = { ...good, body: `${NOW}\n- Write to [address].` };
    expect(textReady({ ...open, looked: foundKey(findIn(open, entry(), COMPANIES)) }, entry(), COMPANIES)).toBe(false);
  });

  it('one that waits for a second person, and one that waits for its day', () => {
    const pending = version({ versionId: 'dv_2', status: 'proposed', number: undefined });
    expect(states(entry({ pending }))).toBe('done done done done now todo');
    expect(states(entry({ pending: { ...pending, mine: true } }))).toBe('done done done done waits todo');
    expect(states(entry({ pending, heldFor: { company: 'X', country: 'KE' } }))).toBe('done done done done waits todo');
    expect(textStepToOpen(entry({ pending }), null, COMPANIES)).toBe('second');
    const next = version({ versionId: 'dv_2', status: 'announced', number: 2, startsOn: '2027-01-17' });
    expect(states(entry({ next }))).toBe('done done done done done waits');
    expect(textStepToOpen(entry({ next }), null, COMPANIES)).toBe('use');
  });

  it('a line is known by its name', () => {
    expect([kindAndCountry('terms@KE'), kindAndCountry('privacy'), kindAndCountry('nothing')]).toEqual([{ kind: 'terms', country: 'KE' }, { kind: 'privacy' }, null]);
  });
});
