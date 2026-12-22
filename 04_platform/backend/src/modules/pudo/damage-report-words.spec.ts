import { readFileSync } from 'fs';
import { join } from 'path';
import { sayWhyFor } from '../../foundation/http/problem.filter';
import { DamageReportService, ENGLISH_READER, fingerprintOf, readerColumnOf, stepWords, type ReportReader } from './damage-report.service';
import { DAMAGE_REPORT_STATEMENT, type DamageReportView } from './damage-report.types';
import { canonicalJson } from './note-archive.types';
import { said, sayEnglish, type Said } from './notice-words/say';
import type { Parcel } from './pudo.types';

/*
 * 2026-12-09 — THE DAMAGE CLAIM REPORT BESIDE ITS SEALED ENGLISH, IN THE READER'S LANGUAGE (the owner: "the user's language beside
 * it"). The body is sealed in English and fingerprinted; each hand-over's note and each step is said to the reader in their language
 * BESIDE it — on the screen (readerWords) and in the file (a column of its own on the page, said to be outside the report) — and the
 * fingerprint, and report.json, are the same whatever language a copy was taken in.
 */

const AT = '2026-12-09T09:00:00.000Z';
const noted = (s: Said) => ({ note: sayEnglish(s), noteSaid: s });

function parcelOf(): Parcel {
  return {
    parcelId: 'QR-WORDS-1',
    size: 'M',
    fragile: false,
    originZone: 'NorthTown',
    destZone: 'SouthTown',
    originAgentDid: 'did:shop:origin',
    destAgentDid: 'did:shop:dest',
    acceptedAt: '2026-12-08T08:00:00.000Z',
    currency: 'KES',
    status: 'Disputed',
    dispute: { origin: 'counter', raisedAt: AT, fromStatus: 'Ready_For_Pickup', reason: 'The lid is cracked', raisedBy: 'did:shop:dest' },
    custody: [
      { holderKind: 'shop', holderId: 'did:shop:origin', from: '2026-12-08T08:00:00.000Z', to: '2026-12-08T10:00:00.000Z', ...noted(said('custodyNote.takenInAtCounter')) },
      { holderKind: 'driver', holderId: 'did:glos:drv', from: '2026-12-08T10:00:00.000Z', to: '2026-12-08T12:00:00.000Z', ...noted(said('custodyNote.handedToBus', { manifest: 'MF-7' })) },
      // Words with no phrase — kept before the phrases, or typed by somebody: as written, in every language.
      { holderKind: 'shop', holderId: 'did:shop:dest', from: '2026-12-08T12:00:00.000Z', note: 'left by the side door' },
    ],
    scans: [
      { at: '2026-12-08T08:00:00.000Z', status: 'At_PUDO', by: 'did:shop:origin', ...noted(said('scanNote.takenInHere', { shelf: 'A1' })) },
      { at: '2026-12-08T12:00:00.000Z', status: 'Ready_For_Pickup', by: 'did:shop:dest', note: 'accepted' },
      { at: AT, status: 'Disputed', by: 'did:shop:dest', ...noted(said('scanNote.dispute', { reason: 'The lid is cracked' })) },
      // After the report: never in it.
      { at: '2026-12-09T10:00:00.000Z', status: 'Delivered', by: 'did:shop:dest', note: 'collected · OK' },
    ],
  } as unknown as Parcel;
}

function serviceFor(parcel: Parcel): DamageReportService {
  const parcels = {
    get: (id: string) => {
      if (id !== parcel.parcelId) throw new Error('no such parcel');
      return parcel;
    },
    intakeTermsFor: () => {
      throw new Error('never taken in at a counter');
    },
    registerProblemReported: () => undefined,
    list: () => [parcel],
  };
  const shops: Record<string, { shopName: string }> = { 'did:shop:origin': { shopName: 'Origin Corner' }, 'did:shop:dest': { shopName: 'Riverside Corner' } };
  const agents = { find: (did: string) => shops[did] };
  const media = {
    get: () => {
      throw new Error('no photograph');
    },
    blob: () => {
      throw new Error('no photograph');
    },
  };
  return new DamageReportService(parcels as never, agents as never, media as never);
}

const staff = { active: true, role: 'operator', sub: 'operator:opr_words', scopes: ['*'] } as never;
const askedIn = (lang: string) => ({ headers: { 'x-sbg-lang': lang } });
const readerIn = (lang: string): ReportReader => ({ lang, say: sayWhyFor(askedIn(lang)) });

/** The files in a zip the report service made (stored, not compressed: zip.ts), by name. */
function filesIn(zip: Buffer): Record<string, string> {
  const out: Record<string, string> = {};
  for (let at = 0; zip.readUInt32LE(at) === 0x04034b50; ) {
    const size = zip.readUInt32LE(at + 18);
    const nameLength = zip.readUInt16LE(at + 26);
    const extra = zip.readUInt16LE(at + 28);
    const name = zip.subarray(at + 30, at + 30 + nameLength).toString('utf8');
    const start = at + 30 + nameLength + extra;
    out[name] = zip.subarray(start, start + size).toString('utf8');
    at = start + size;
  }
  return out;
}

describe('the damage claim report, in the reader’s language beside its sealed English', () => {
  it('keeps one fingerprint and one body whatever language it is read in, and never sends the phrases', () => {
    const reports = serviceFor(parcelOf());
    const reads = ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'].map((lang) => reports.read('QR-WORDS-1', staff, sayWhyFor(askedIn(lang))));
    for (const r of reads) {
      expect(r.sha256).toBe(reads[0].sha256);
      expect(r.body).toEqual(reads[0].body);
      expect(r.sha256).toBe(fingerprintOf(r.body));
      expect(r).not.toHaveProperty('phrases');
      expect(JSON.stringify(r)).not.toMatch(/custodyNote\.|scanNote\.|"key":/);
    }
    // The sealed English is exactly what the server wrote: nothing in the body is in another language.
    expect(reads[1].body.custody.map((l) => l.note)).toEqual(['taken in at the counter', 'handed to the bus · manifest MF-7', 'left by the side door']);
    expect(reads[1].body.events.map((e) => e.note)).toEqual(['taken in to be collected here · shelf A1', 'accepted', 'dispute · The lid is cracked']);
    expect(reads[1].body.statement).toBe(DAMAGE_REPORT_STATEMENT);
  });

  it('says each recorded note in the reader’s language beside the English, and words with no phrase as written', () => {
    const reports = serviceFor(parcelOf());
    const nl = reports.read('QR-WORDS-1', staff, sayWhyFor(askedIn('nl')));
    expect(nl.readerWords).toEqual({
      custody: ['aangenomen aan de balie', 'meegegeven aan de bus · vrachtlijst MF-7', 'left by the side door'],
      events: [expect.not.stringMatching(/taken in/), 'accepted', expect.stringMatching(/The lid is cracked$/)],
    });
    expect(nl.readerWords!.events[0]).toMatch(/A1/);
    // English: the reader's words are the English, so a screen says each line once.
    const en = reports.read('QR-WORDS-1', staff, sayWhyFor(askedIn('en')));
    expect(en.readerWords).toEqual({ custody: en.body.custody.map((l) => l.note ?? ''), events: en.body.events.map((e) => e.note) });
    // No language asked: English, as every caller that names no reader is told.
    expect(reports.read('QR-WORDS-1', staff).readerWords).toEqual(en.readerWords);
  });

  it('a report kept before the phrases were is read in its English alone', () => {
    const reports = serviceFor(parcelOf());
    const made = reports.ensure('QR-WORDS-1')!;
    const { phrases: _phrases, ...older } = made;
    (reports as unknown as { reports: Map<string, DamageReportView> }).reports.set('QR-WORDS-1', older);
    const nl = reports.read('QR-WORDS-1', staff, sayWhyFor(askedIn('nl')));
    expect(nl).not.toHaveProperty('readerWords');
    expect(nl.sha256).toBe(made.sha256);
    const page = filesIn(reports.file('QR-WORDS-1', staff, readerIn('nl')).bytes)['damage-claim-report.html'];
    expect(page).not.toContain('class="rl"');
    expect(page).not.toContain('In uw taal');
  });

  it('the file: the sealed English as it was, the reader’s language a column of its own outside the report, and report.json the same in every language', () => {
    const reports = serviceFor(parcelOf());
    const en = filesIn(reports.file('QR-WORDS-1', staff, ENGLISH_READER).bytes);
    const nl = filesIn(reports.file('QR-WORDS-1', staff, readerIn('nl')).bytes);
    // Through a link, signed out, in the language the page that opened it asks in.
    const now = Date.parse('2026-12-09T11:00:00Z');
    const made = (reports as unknown as { issueLink: (p: string, d: string, n: number) => { url: string } }).issueLink('QR-WORDS-1', 'did:glos:store', now);
    const sw = filesIn(reports.fetch(made.url.split('#report=')[1], now, readerIn('sw')).bytes);
    const report = reports.read('QR-WORDS-1', staff);

    // THE FINGERPRINT'S BYTES: report.json is the body alone, byte for byte the same whatever language the copy was taken in.
    expect(en['report.json']).toBe(canonicalJson(report.body));
    expect(nl['report.json']).toBe(en['report.json']);
    expect(sw['report.json']).toBe(en['report.json']);
    expect(nl['damage-claim-report.html']).toContain(report.sha256);

    // English: said once — no column, no word about one.
    expect(en['damage-claim-report.html']).not.toContain('class="rl"');
    expect(en['README.txt']).not.toContain('reading aid');

    // Dutch: the English as it was written, every line of it — and beside it the Dutch, marked as outside the report.
    const page = nl['damage-claim-report.html'];
    for (const english of ['taken in at the counter', 'handed to the bus · manifest MF-7', 'At PUDO — taken in to be collected here · shelf A1', 'Problem reported — dispute · The lid is cracked']) expect(page).toContain(english);
    expect(page).toContain('<td class="rl" lang="nl">aangenomen aan de balie</td>');
    expect(page).toContain('<td class="rl" lang="nl">Bij een balie — ');
    expect(page).toContain('<td class="rl" lang="nl">Probleem gemeld — ');
    expect(page).toContain('In uw taal');
    expect(page).toMatch(/not part of this report: it is not in <code>report\.json<\/code>, so the fingerprint does not cover it/);
    expect(nl['README.txt']).toMatch(/a reading aid, not in report\.json, so the fingerprint does not cover it/);
    // A step's status in the column is in words, never its code.
    expect(page).not.toMatch(/<td class="rl"[^>]*>[^<]*(At_PUDO|Ready_For_Pickup|Disputed|At PUDO)/);
    expect(sw['damage-claim-report.html']).toContain('<td class="rl" lang="sw">Kwenye kaunta — ');
  });

  it('says a step’s status in words in every language, and a code nobody has a phrase for as it came', () => {
    const nlSay = sayWhyFor(askedIn('nl'));
    expect(stepWords('At_PUDO', nlSay)).toBe('Bij een balie');
    expect(stepWords('Disputed', nlSay)).toBe('Probleem gemeld');
    expect(stepWords('Ready_For_Pickup', sayWhyFor(askedIn('en')))).toBe('Ready to collect');
    expect(stepWords('Some_New_Step', nlSay)).toBe('Some New Step');
    expect(stepWords('constructor', nlSay)).toBe('constructor');
  });

  it('the column is none for a reader whose words are the English', () => {
    const reports = serviceFor(parcelOf());
    const report = reports.ensure('QR-WORDS-1')!;
    expect(readerColumnOf(report, ENGLISH_READER)).toBeUndefined();
    expect(readerColumnOf(report, readerIn('bg'))).toMatchObject({ lang: 'bg', heading: 'На Вашия език' });
  });

  it('the words the report is handed over with are the ones the apps show beside it, word for word', () => {
    const en = readFileSync(join(__dirname, '../../../../frontend/src/shared/i18n/catalogs/en.ts'), 'utf8');
    expect(en).toContain(`'dreport.statement': '${DAMAGE_REPORT_STATEMENT.replace(/'/g, "\\'")}',`);
  });
});
