import { describe, expect, it } from 'vitest';
import type { ImportRow } from '../tower/imports';
import type { ExportRow } from './exports';
import { isFiltered, matchesTrade, modesOf, NO_FILTER, recordsTrade, startTrade, TRADE_OLD_DAYS, tradeCounts, tradeModes, tradeRows, visibleTrade } from './trade';

/*
 * 2026-12-25 — IMPORTS AND EXPORTS IN ONE LIST (the owner: "About business export, how about imports? I believe that the page should have
 * pills on top, a search and a plus+ small button"). What the pills count, what the search finds, and what stands at the top. The
 * search keeps what it promised for exports on 2026-11-03: "a searchbox that looks for data in the exports to guarantee a quick lookup".
 */
const NOW = Date.parse('2026-11-01T12:00:00Z');
const out = (over: Record<string, unknown>): ExportRow =>
  ({
    exportId: 'exp_sea',
    code: 'EXP-1001',
    goodsDescription: 'Avocados, 20 pallets',
    loadingPort: 'Mombasa',
    bookingReference: 'MSC-77812',
    gateCutoffAt: '2026-11-04T10:00:00Z',
    modes: ['road', 'sea'],
    timing: { state: 'on_time' },
    missing: 0,
    box: { kind: 'unknown', overdue: false, dueSoon: false, basis: '' },
    you: 'exporter',
    exporterName: 'Thika Avocados',
    destCountry: 'NL',
    originCountry: 'KE',
    vessel: 'MSC Aurora',
    voyage: '512E',
    bookedWithName: 'Swift Forwarding',
    containerNo: 'MSCU1234567',
    ...over,
  }) as unknown as ExportRow;
const into = (over: Record<string, unknown>): ImportRow =>
  ({
    importId: 'imp_sea',
    modes: ['sea', 'road'],
    code: 'IMP-0044',
    status: 'open',
    goodsDescription: 'Olive oil, 900 cases',
    containerNo: 'TGHU7654321',
    originCountry: 'ES',
    destCountry: 'KE',
    destPort: 'Embakasi ICD',
    dischargePort: 'Mombasa',
    etaAt: '2026-11-10',
    agentName: 'Namanga Clearing',
    youAre: 'importer',
    asked: 4,
    accepted: 1,
    waitingOnYou: 0,
    ...over,
  }) as unknown as ImportRow;

const sea = out({});
const air = out({ exportId: 'exp_air', code: 'EXP-2001', mode: 'air', modes: ['road', 'air'], loadingPort: 'NBO', bookingReference: '176-12345675', containerNo: undefined, vessel: undefined, voyage: undefined, flights: ['KQ 512'], airline: 'Kenya Airways', houseNumber: 'HAWB-889', goodsDescription: 'Roses, 300 boxes', gateCutoffAt: '2026-11-03T06:00:00Z' });
const rail = out({ exportId: 'exp_rail', code: 'EXP-1002', modes: ['road', 'rail', 'sea'], containerNo: 'MSKU0000001', vessel: undefined, goodsDescription: 'Tea, 18 t', gateCutoffAt: '2026-11-08T10:00:00Z' });
const oil = into({});
const parts = into({ importId: 'imp_air', code: 'IMP-0045', modes: ['air', 'road'], containerNo: undefined, dischargePort: undefined, goodsDescription: 'Machine parts', originCountry: 'NL', destPort: 'JKIA', etaAt: '2026-11-02', waitingOnYou: 2 });
const names = (c: string) => ({ NL: 'Netherlands', KE: 'Kenya', UG: 'Uganda', ES: 'Spain' })[c];
const codes = (rows: Array<{ code: string }>) => rows.map((r) => r.code);
const all = tradeRows([sea, air, rail], [oil, parts], NOW);

describe('one list of what goes out and what comes in', () => {
  it('puts what needs somebody first, then what comes next by its date', () => {
    // Two papers wait on the reader on IMP-0045; the rest by their next date.
    expect(codes(all)).toEqual(['IMP-0045', 'EXP-2001', 'EXP-1001', 'EXP-1002', 'IMP-0044']);
    const atRisk = out({ exportId: 'x', code: 'EXP-9', timing: { state: 'at_risk' }, gateCutoffAt: '2026-11-20T10:00:00Z' });
    expect(codes(tradeRows([sea, atRisk], [parts], NOW))).toEqual(['IMP-0045', 'EXP-9', 'EXP-1001']);
  });

  it('puts what is finished or long past last, the newest first — unless it still waits or its box still costs', () => {
    const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
    const done = out({ exportId: 'd', code: 'EXP-D', timing: { state: 'gated_in' }, gateCutoffAt: ago(2) });
    const missedLongAgo = out({ exportId: 'm', code: 'EXP-M', timing: { state: 'missed' }, gateCutoffAt: ago(TRADE_OLD_DAYS + 5) });
    const boxStillOut = out({ exportId: 'b', code: 'EXP-B', timing: { state: 'gated_in' }, gateCutoffAt: ago(TRADE_OLD_DAYS + 9), box: { kind: 'demurrage', overdue: true, dueSoon: false, basis: '' } });
    const waits = into({ importId: 'w', code: 'IMP-W', etaAt: '2026-08-01', waitingOnYou: 1 });
    expect(codes(tradeRows([done, missedLongAgo, boxStillOut, sea], [waits], NOW))).toEqual(['IMP-W', 'EXP-B', 'EXP-1001', 'EXP-D', 'EXP-M']);
  });

  it('keeps one with no date after those that have one', () => {
    expect(codes(tradeRows([], [into({ code: 'IMP-N', importId: 'n', etaAt: undefined }), oil], NOW))).toEqual(['IMP-0044', 'IMP-N']);
  });
});

describe('the pills', () => {
  it('say how many each leaves, with the others as they are', () => {
    expect(tradeCounts(all, NO_FILTER)).toEqual({ all: 5, way: { export: 3, import: 2 }, mode: { sea: 3, air: 2, road: 0, rail: 0 }, waiting: 1 });
    // Exports pressed: by sea there are two of them, by air one.
    expect(tradeCounts(all, { ...NO_FILTER, way: 'export' }).mode).toEqual({ sea: 2, air: 1, road: 0, rail: 0 });
    // A rail leg inland is part of a sea export, never a mode of its own.
    expect(all.find((r) => r.code === 'EXP-1002')?.mode).toBe('sea');
  });

  it('narrow the list together', () => {
    expect(codes(visibleTrade(all, { way: 'import', mode: 'sea', waiting: false }, '').shown)).toEqual(['IMP-0044']);
    expect(codes(visibleTrade(all, { ...NO_FILTER, mode: 'air' }, '').shown)).toEqual(['IMP-0045', 'EXP-2001']);
    expect(codes(visibleTrade(all, { ...NO_FILTER, waiting: true }, '').shown)).toEqual(['IMP-0045']);
    expect(isFiltered(NO_FILTER)).toBe(false);
    expect(isFiltered({ ...NO_FILTER, waiting: true })).toBe(true);
  });

  it('are by sea and by air always, by road and by rail once something came that way', () => {
    expect(tradeModes(all, NO_FILTER)).toEqual(['sea', 'air']);
    expect(tradeModes(tradeRows([], [into({ modes: ['road'] })], NOW), NO_FILTER)).toEqual(['sea', 'air', 'road']);
    // Pressed and then emptied by a new reading: its pill stays, so it can be pressed off.
    expect(tradeModes(all, { ...NO_FILTER, mode: 'rail' })).toEqual(['sea', 'air', 'rail']);
  });
});

describe('the search', () => {
  const row = (code: string) => all.find((r) => r.code === code)!;
  const found = (code: string, queries: string[]) => queries.filter((q) => matchesTrade(row(code), q, names));

  it('finds an export by everything it is looked up by', () => {
    const bySea = ['EXP-1001', 'avocados', 'mombasa', 'MSC-77812', 'MSCU1234567', 'aurora', '512E', 'swift', 'thika'];
    expect(found('EXP-1001', bySea)).toEqual(bySea);
    const byAir = ['176-12345675', 'KQ 512', 'kenya airways', 'HAWB-889', 'roses', 'NBO'];
    expect(found('EXP-2001', byAir)).toEqual(byAir);
  });

  it('finds an import by its container, its goods, its places, its agent and its countries', () => {
    const asked = ['IMP-0044', 'olive', 'TGHU 7654321', 'embakasi', 'mombasa', 'namanga', 'spain', 'ES'];
    expect(found('IMP-0044', asked)).toEqual(asked);
    expect(found('IMP-0044', ['avocados'])).toEqual([]);
  });

  it('finds a reference however it is typed, and a rail leg by "rail"', () => {
    expect(found('EXP-1001', ['MSCU 1234567', 'mscu-1234567'])).toHaveLength(2);
    expect(found('EXP-2001', ['17612345675', 'kq512'])).toHaveLength(2);
    expect(found('EXP-1002', ['rail'])).toHaveLength(1);
    expect(found('EXP-1001', ['rail'])).toHaveLength(0);
  });

  it('wants every word found; and what the pills hide it says is there', () => {
    expect(matchesTrade(row('EXP-2001'), 'roses netherlands', names)).toBe(true);
    expect(matchesTrade(row('EXP-2001'), 'roses uganda', names)).toBe(false);
    // Olive oil is an import: with Exports pressed the list is empty, and one more is said to be outside it.
    expect(visibleTrade(all, { ...NO_FILTER, way: 'export' }, 'olive', names)).toEqual({ shown: [], elsewhere: 1 });
    expect(visibleTrade(all, { ...NO_FILTER, way: 'export' }, 'zebra', names)).toEqual({ shown: [], elsewhere: 0 });
    expect(visibleTrade(all, { ...NO_FILTER, way: 'export' }, '', names).elsewhere).toBe(0);
  });
});

describe('who records one, and what the slide-up starts on', () => {
  it('a business that sends, imports or arranges records both; a clearing agent reads what it was appointed on', () => {
    expect(['shipper', 'importer', 'expeditor'].filter((a) => recordsTrade([a]))).toEqual(['shipper', 'importer', 'expeditor']);
    expect(recordsTrade(['clearing_agent'])).toBe(false);
    expect(recordsTrade(['receiver', 'depot'])).toBe(false);
  });

  it('starts on what the pills show, else on what the business does', () => {
    expect(startTrade(NO_FILTER, ['shipper'])).toEqual({ way: 'export', mode: 'sea' });
    expect(startTrade(NO_FILTER, ['importer'])).toEqual({ way: 'import', mode: 'sea' });
    expect(startTrade({ ...NO_FILTER, way: 'import', mode: 'air' }, ['shipper'])).toEqual({ way: 'import', mode: 'air' });
    // No export goes by road here: that is a load, under Domestic.
    expect(startTrade({ ...NO_FILTER, way: 'export', mode: 'road' }, ['shipper'])).toEqual({ way: 'export', mode: 'sea' });
    expect(modesOf('export')).toEqual(['sea', 'air']);
    expect(modesOf('import')).toEqual(['sea', 'air', 'road', 'rail']);
  });
});
