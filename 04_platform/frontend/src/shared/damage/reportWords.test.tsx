import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t, type MessageKey, type Translate } from '../i18n';
import { en } from '../i18n/catalogs/en';
import { reportSections, statementBeside, stepWords, type DamageReportView } from './damageReport';
import { ReportBody } from './DamageReportCard';

/*
 * 2026-12-09 — THE DAMAGE CLAIM REPORT IN THE READER'S LANGUAGE, BESIDE ITS SEALED ENGLISH (the owner: "the user's language beside
 * it"). Each hand-over's note and each step are shown as the report keeps them, in English, with the reader's words beneath them —
 * never instead of them; said once where they are the same; and a report kept before the server kept the phrases in English alone.
 */

/** A reader of another language, as a test can have one: each phrase marked as theirs. */
const nl: Translate = (key, params) => `NL[${t(key, params)}]`;

/** The words the server hands the report over with (damage-report.types.ts DAMAGE_REPORT_STATEMENT), word for word. */
const SERVER_STATEMENT =
  'SeeBuyGet facilitates the logistics chain: it records every hand a parcel passes through, and it does not judge a claim for damage or loss. ' +
  'This report hands over that record — the parcel as it was made, its fingerprint and the documents that belong to it — as it stood when the problem was reported. ' +
  'It is for the claimant, for an insurer of the claimant’s choice, or for the insurer a store names in its shipping policy. ' +
  'It decides nothing about who is at fault and it offers no payment.';

const REPORT: DamageReportView = {
  parcelId: 'QR-1',
  madeAt: '2026-12-09T09:00:00.000Z',
  sha256: 'a'.repeat(64),
  body: {
    number: 'DCR-QR-1',
    statement: SERVER_STATEMENT,
    parcel: { parcelId: 'QR-1', through: 'counter', madeAt: '2026-12-08T08:00:00.000Z', from: 'Origin Corner, NorthTown', to: 'Riverside Corner, SouthTown', size: 'M', fragile: false, currency: 'KES' },
    terms: { promise: 'none', coverLimit: 0, currency: 'KES' },
    problem: { origin: 'counter', reportedAt: '2026-12-09T09:00:00.000Z', reason: 'The lid is cracked', parcelWas: 'on the shelf of the collection shop, not yet handed over', heldBy: { kind: 'shop', name: 'Riverside Corner' }, shop: 'Riverside Corner' },
    custody: [
      { holder: { kind: 'shop', name: 'Origin Corner' }, from: '2026-12-08T08:00:00.000Z', to: '2026-12-08T10:00:00.000Z', note: 'taken in at the counter' },
      { holder: { kind: 'driver', name: 'The carrier' }, from: '2026-12-08T10:00:00.000Z', to: '2026-12-08T12:00:00.000Z' },
      { holder: { kind: 'shop', name: 'Riverside Corner' }, from: '2026-12-08T12:00:00.000Z', note: 'left by the side door' },
    ],
    events: [
      { at: '2026-12-08T08:00:00.000Z', status: 'At_PUDO', note: 'taken in to be collected here · shelf A1' },
      { at: '2026-12-09T09:00:00.000Z', status: 'Disputed', note: 'dispute · The lid is cracked', receivedAt: '2026-12-09T09:30:00.000Z' },
    ],
    photographs: [],
  },
};
/** As the server sends it to a Dutch reader: each note in Dutch where it kept the phrase, else as written. */
const DUTCH = { ...REPORT, readerWords: { custody: ['aangenomen aan de balie', '', 'left by the side door'], events: ['aangenomen om hier te worden afgehaald · schap A1', 'geschil · The lid is cracked'] } };
/** As the server sends it to an English reader: the words are the English. */
const ENGLISH = { ...REPORT, readerWords: { custody: ['taken in at the counter', '', 'left by the side door'], events: REPORT.body.events.map((e) => e.note) } };

const sectionOf = (report: DamageReportView, tr: Translate, title: MessageKey) => reportSections(report, tr, t).find((s) => s.title === tr(title))!;

describe('the damage claim report beside its sealed English', () => {
  it('shows each recorded line as the report keeps it, in English, with the reader’s words beside it — never instead of it', () => {
    const steps = sectionOf(DUTCH, nl, 'dreport.section.steps').rows.filter((r) => r.label);
    expect(steps.map((r) => r.recorded)).toEqual(['At a counter — taken in to be collected here · shelf A1', 'Problem reported — dispute · The lid is cracked']);
    expect(steps.map((r) => r.beside)).toEqual(['NL[At a counter] — aangenomen om hier te worden afgehaald · schap A1', 'NL[Problem reported] — geschil · The lid is cracked']);
    // The app's own words stay the reader's: when it was heard of.
    expect(steps[1].value).toMatch(/^NL\[done with no signal/);

    const custody = sectionOf(DUTCH, nl, 'dreport.section.custody').rows;
    // Said once, above the first list that carries the reader's words: which line is which, and which one is sealed.
    expect(custody[0]).toEqual({ value: 'NL[' + en['dreport.besideHint'] + ']' });
    expect(custody.slice(1).map((r) => [r.recorded, r.beside])).toEqual([
      ['taken in at the counter', 'aangenomen aan de balie'],
      [undefined, undefined],
      // Words with no phrase are the same in both: said once.
      ['left by the side door', undefined],
    ]);
    expect(custody[1].value).toMatch(/^NL\[/);
    expect(sectionOf(DUTCH, nl, 'dreport.section.steps').rows.filter((r) => !r.label)).toEqual([]);
  });

  it('to a reader of English, says each line once', () => {
    for (const title of ['dreport.section.custody', 'dreport.section.steps'] as const) {
      const rows = sectionOf(ENGLISH, t, title).rows;
      expect(rows.every((r) => r.label && r.beside === undefined)).toBe(true);
    }
    expect(sectionOf(ENGLISH, t, 'dreport.section.steps').rows.map((r) => r.recorded)).toEqual(['At a counter — taken in to be collected here · shelf A1', 'Problem reported — dispute · The lid is cracked']);
  });

  it('a report kept before the phrases were is shown in its English alone, whatever the reader’s language', () => {
    for (const title of ['dreport.section.custody', 'dreport.section.steps'] as const) {
      const rows = sectionOf(REPORT, nl, title).rows;
      expect(rows.every((r) => r.label && r.beside === undefined)).toBe(true);
    }
    expect(sectionOf(REPORT, nl, 'dreport.section.steps').rows[0].recorded).toBe('At a counter — taken in to be collected here · shelf A1');
  });

  it('says a step’s status in words, in English and in the reader’s language, never its code', () => {
    for (const code of ['Created', 'CREATED', 'At_PUDO', 'On_Bus', 'At_MDP', 'Ready_For_Pickup', 'Unclaimed', 'Delivered', 'Disputed', 'Voided', 'Returned', 'Lost']) {
      const english = stepWords(code, t);
      // Words from the catalogue ("Delivered" is its own code's word too), never the code worked over.
      expect(english).not.toMatch(/_|PUDO|MDP/);
      expect(stepWords(code, nl)).toBe(`NL[${english}]`);
    }
    // A code this build has never heard of is still seen, as it came; never a word from the object's own name.
    expect(stepWords('Some_New_Step', t)).toBe('Some New Step');
    expect(stepWords('constructor', t)).toBe('constructor');
  });

  it('the words the report is handed over with: the English as sealed, the reader’s beside it, and an older wording in English alone', () => {
    expect(en['dreport.statement']).toBe(SERVER_STATEMENT);
    expect(statementBeside(SERVER_STATEMENT, nl, t)).toBe(`NL[${SERVER_STATEMENT}]`);
    expect(statementBeside(SERVER_STATEMENT, t, t)).toBeUndefined();
    expect(statementBeside('SeeBuyGet once said this otherwise.', nl, t)).toBeUndefined();
  });
});

describe('the report on the parcel, as it is drawn', () => {
  const lines = (html: string) => html.replace(/<br\s*\/?>/g, '\n');

  it('draws the sealed English with the reader’s words beneath it, each saying its language', () => {
    const html = lines(renderToString(<ReportBody report={DUTCH} t={nl} locale="nl" />));
    expect(html).toContain(`<p class="hint" lang="en">${SERVER_STATEMENT}</p>`);
    expect(html).toContain(`<i lang="nl">NL[${SERVER_STATEMENT}]</i>`);
    expect(html).toContain('<span lang="en">taken in at the counter</span>\n<i lang="nl">aangenomen aan de balie</i>');
    expect(html).toContain('<span lang="en">At a counter — taken in to be collected here · shelf A1</span>\n<i lang="nl">NL[At a counter] — aangenomen om hier te worden afgehaald · schap A1</i>');
    expect(html).toContain('<span lang="en">left by the side door</span>\n');
    expect(html).not.toMatch(/At_PUDO|At PUDO/);
  });

  it('to a reader of English, draws each line once and nothing in slanted letters', () => {
    const html = renderToString(<ReportBody report={ENGLISH} t={t} locale="en" />);
    expect(html).not.toContain('<i ');
    expect(html.split('taken in at the counter').length - 1).toBe(1);
    expect(html).toContain('<span lang="en">Problem reported — dispute · The lid is cracked</span>');
  });
});
