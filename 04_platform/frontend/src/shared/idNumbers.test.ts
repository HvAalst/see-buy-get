import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SbgError } from '../lib/sbg';
import { readFiscalAsked } from './fiscalAsked';
import { bsnRefused, ID_NUMBER_LEAST, idNumberUnlikely, looksLikeBsn, noBsnIn, setNoBsn } from './idNumbers';
import { errorSentence } from './ui/ErrorNote';

/*
 * 2026-12-05 — A DUTCH ID NUMBER IS NEVER THE CITIZEN SERVICE NUMBER, on the phone as on the server (the owner: "In the
 * Netherlands it is recommended not to share bsn as it is used for identity fraud"). The server refuses a number shaped like
 * a BSN for a registration in the Netherlands (backend id-numbers.ts); the screens say so before anybody types one, and ask
 * "from another country?" once a number looks like one or was refused as one.
 */
const refusal = (code: string, params: Record<string, unknown> = {}, detail = ''): SbgError => ({ code, status: 400, title: code, detail, retryable: false, params });

describe('a Dutch ID number on the phone', () => {
  afterEach(() => {
    setNoBsn(null);
    vi.unstubAllGlobals();
  });

  it('reads where from the server’s rule book, with the fiscal codes; a server that says nothing of it leaves the law as written', async () => {
    const answers = (body: unknown) => vi.fn(async () => ({ ok: true, json: async () => body }) as unknown as Response);
    // Read at most once in five minutes: each answer here is read a day after the last.
    let day = Date.now();
    const read = () => readFiscalAsked((day += 86_400_000));
    vi.stubGlobal('fetch', answers({ fiscalCodes: [], noBsn: [] }));
    expect(await read()).toBe(true);
    expect(noBsnIn('NL')).toBe(false);
    vi.stubGlobal('fetch', answers({ fiscalCodes: [], noBsn: ['nl'] }));
    expect(await read()).toBe(true);
    expect(noBsnIn('NL')).toBe(true);
    // A server from before the rule says nothing of it: the law as written stands.
    setNoBsn(null);
    vi.stubGlobal('fetch', answers({ fiscalCodes: [] }));
    expect(await read()).toBe(true);
    expect(noBsnIn('NL')).toBe(true);
  });

  it('tells a BSN by the server’s own eleven-test, written any way', () => {
    // The same table as the server's (backend id-numbers.spec.ts): a phone that disagreed would ask, or not, wrongly.
    const table: Array<[string | null | undefined, boolean]> = [
      ['111222333', true],
      ['123456782', true],
      ['1234.56.782', true],
      ['123 456 782', true],
      ['123-456-782', true],
      ['11222335', true],
      ['111222334', false],
      ['123456728', false],
      ['NP1234567', false],
      ['SPECI2014', false],
      ['000000000', false],
      ['1234567', false],
      ['1112223330', false],
      ['', false],
      [null, false],
      [undefined, false],
    ];
    expect(table.map(([n]) => [n, looksLikeBsn(n)])).toEqual(table);
  });

  it('asks in the Netherlands as the law is written, until the server says where it asks now', () => {
    expect([noBsnIn('NL'), noBsnIn('nl'), noBsnIn(' NL '), noBsnIn('KE'), noBsnIn('BG'), noBsnIn(''), noBsnIn(null), noBsnIn(undefined)]).toEqual([true, true, true, false, false, false, false, false]);
    // The server's list decides: an empty one asks nowhere.
    setNoBsn([]);
    expect(noBsnIn('NL')).toBe(false);
    setNoBsn(['nl']);
    expect(noBsnIn('NL')).toBe(true);
    // A list that names other countries only does not ask in the Netherlands.
    setNoBsn(['BE']);
    expect(noBsnIn('NL')).toBe(false);
    // A country these words are not written for is never asked about, whatever a list says: the words name the BSN.
    setNoBsn(['NL', 'BE']);
    expect(noBsnIn('BE')).toBe(false);
    // Forgotten, the law as written again.
    setNoBsn(null);
    expect(noBsnIn('NL')).toBe(true);
  });

  it('knows the server’s refusal of a BSN from every other refusal, and says it in the server’s own sentence', () => {
    const bsn = refusal('INVALID_INPUT', { field: 'nationalId', bsn: true }, 'That looks like a Dutch citizen service number (BSN).');
    expect(bsnRefused(bsn)).toBe(true);
    expect(bsnRefused(refusal('INVALID_INPUT', { field: 'nationalId' }))).toBe(false);
    expect(bsnRefused(refusal('DUPLICATE', { field: 'nationalId', bsn: true }))).toBe(false);
    expect(bsnRefused(refusal('INVALID_INPUT', { bsn: 'true' }))).toBe(false);
    expect(bsnRefused(null)).toBe(false);
    expect(bsnRefused(undefined)).toBe(false);
    // What to type instead is the server's sentence, not a general "that was not right".
    expect(errorSentence(bsn)).toBe('That looks like a Dutch citizen service number (BSN).');
    expect(errorSentence(refusal('INVALID_INPUT', { field: 'nationalId' }, 'A sentence nobody wrote for a person'))).not.toBe('A sentence nobody wrote for a person');
  });
});

/*
 * 2026-12-25 — A NUMBER NO ID CARD OR PASSPORT CARRIES (the owner: "I typed 11 for my national id and I was able to move on").
 * A light check where it is typed: five letters and digits at least, a digit among them, not one character repeated.
 */
describe('an ID number no card or passport carries', () => {
  it('is told where it is typed: too short, no digit in it, or one character repeated — however it is written', () => {
    for (const no of ['11', '1', 'A1', '12 34', 'AB-12', '11111', '0000000', '1 1 1 1 1 1', 'Otieno Baadaye', 'KE-ID-AMOS']) expect([no, idNumberUnlikely(no)]).toEqual([no, true]);
    for (const no of ['12345', '27781234', 'NP2222222', 'SPECI2014', 'AB 123 4', '11112', 'ID-00417']) expect([no, idNumberUnlikely(no)]).toEqual([no, false]);
    expect(ID_NUMBER_LEAST).toBe(5);
  });
  it('says nothing of a box still empty: that is another sentence’s', () => {
    for (const none of ['', '   ', ' - ', undefined, null]) expect(idNumberUnlikely(none)).toBe(false);
  });
  it('counts the digits of every script, so a number typed with Arabic digits is not turned away', () => {
    expect(idNumberUnlikely('\u0661\u0662\u0663\u0664\u0665\u0666\u0667')).toBe(false);
  });
});
