import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { PART_LABEL, countriesOf, partLabel, rangeOf, readOf, shareOf, type VisitRead, type VisitsView } from './visits';

/** THE VISITS TO OUR SITE (visits.ts, 2026-12-28): the names of the parts, which country is read, and how far a share can be trusted. */
const none = { from: [], landed: [], first: [], as: [], device: [], lang: [] };
const read = (opened: number): VisitRead => ({ opened, ...none });
const view = (over: Partial<VisitsView>): VisitsView => ({ since: '2026-11-29', days: 30, least: 10, countingIn: [], items: [], ...over });

/** A list of names as the server's types file writes it: what it counts by, this page has to have words for. */
const server = readFileSync(new URL('../../../../backend/src/modules/pudo/visit-days.types.ts', import.meta.url), 'utf8');
const namesOf = (list: string): string[] => [...server.split(`export const ${list} = [`)[1].split(']')[0].matchAll(/'([^']+)'/g)].map((m) => m[1]);

describe('the visits to our site, as the console reads them', () => {
  it('has words for every place, page, tap and kind of account the server counts by, and shows no name it does not know', () => {
    for (const [cut, list] of [['from', 'VISIT_FROM'], ['landed', 'VISIT_LANDED'], ['first', 'VISIT_TAPS'], ['as', 'VISIT_AS']] as const) {
      expect(Object.keys(PART_LABEL[cut]).sort(), cut).toEqual(namesOf(list).sort());
      for (const name of namesOf(list)) expect(t(partLabel(cut, name)), `${cut} ${name}`).not.toContain('tower.');
      expect(t(partLabel(cut, 'something-new')), cut).not.toContain('tower.');
    }
  });

  it('reads one country, or all together; a country with no visits reads as none', () => {
    const v = view({ countingIn: ['BG', 'KE', 'NL'], total: read(90), items: [{ country: 'KE', ...read(60) }, { country: 'NL', ...read(30) }] });
    expect([readOf(v, '')?.opened, readOf(v, 'NL')?.opened, readOf(v, 'BG'), readOf(null, '')]).toEqual([90, 30, null, null]);
    expect(readOf(view({ items: [{ country: 'KE', ...read(60) }] }), '')?.opened).toBe(60);
    // Where it was counted and is no more, the days that were counted can still be read.
    expect(countriesOf(view({ countingIn: ['BG'], items: [{ country: 'KE', ...read(60) }] }))).toEqual(['BG', 'KE']);
    expect(countriesOf(null)).toEqual([]);
  });

  it('gives a share only of two numbers of ten or more, and says how far chance may have moved it', () => {
    expect([shareOf(30, 1000), shareOf(undefined, 1000), shareOf(30, undefined), shareOf(12, 10)]).toEqual([0.03, null, null, 1]);
    const { low, high } = rangeOf(30, 1000);
    expect([low.toFixed(3), high.toFixed(3)]).toEqual(['0.021', '0.043']);
    // Ten times the visits, a third of the doubt.
    const more = rangeOf(300, 10_000);
    expect(more.high - more.low).toBeLessThan((high - low) / 3);
    expect([rangeOf(10, 10).high, rangeOf(0, 50).low]).toEqual([1, 0]);
  });
});
