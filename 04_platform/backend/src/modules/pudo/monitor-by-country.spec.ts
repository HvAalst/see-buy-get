import { MonitorService } from './monitor.service';
import { WalletGateService } from './wallet-gate.service';

/*
 * 2026-12-23 — THE CONSOLE'S FIGURES, WORKED OUT OVER THE READER'S COUNTRIES (the owner, whose Overview said KES under the Netherlands:
 * "that should not be general but always specific per country. Staff operators of other countries need not see a currency that isn't
 * theirs"): the parcels, the shops, the alerts, the floats and the ledger of their countries only, and every money with its country.
 */
const today = new Date().toISOString();
const before = '2026-12-01T09:00:00.000Z';
const shops = [
  { did: 'did:ke', country: 'KE', status: 'ACTIVE', shopName: 'Duka', lastPingAt: today, location: { lat: -1.28, lng: 36.82 } },
  { did: 'did:nl', country: 'NL', status: 'ACTIVE', shopName: 'Winkel', lastPingAt: today, location: { lat: 52.09, lng: 5.12 } },
  { did: 'did:de', country: 'DE', status: 'SUSPENDED', shopName: 'Laden', lastPingAt: before, location: { lat: 52.52, lng: 13.4 } },
];
/** A parcel by its countries: 'KE', or between two, 'NL DE'. */
const parcel = (parcelId: string, status: string, between: string) => ({ parcelId, status, between });
const live = [parcel('P-KE', 'On_Bus', 'KE'), parcel('P-NL', 'On_Bus', 'NL'), parcel('P-BOTH', 'At_PUDO', 'NL DE'), parcel('P-NOWHERE', 'At_PUDO', '')];
const archived = [parcel('A-KE', 'Delivered', 'KE'), parcel('A-KE2', 'Delivered', 'KE'), parcel('A-BOTH', 'Delivered', 'DE NL'), parcel('A-NOWHERE', 'Delivered', '')];
const balances: Record<string, number> = { 'did:ke': 1200, 'did:nl': 40, 'did:de': 15.5 };
const companies: Record<string, { jurisdiction: string; currency: string }> = { ke: { jurisdiction: 'KE', currency: 'KES' }, nl: { jurisdiction: 'NL', currency: 'EUR' }, de: { jurisdiction: 'DE', currency: 'EUR' } };
const line = (id: string, type: string, amount: number, more: Record<string, unknown>) => ({ id, type, sign: '-', amount, currency: 'EUR', reference: id, refType: 'parcel', at: today, ...more });

describe('the console’s figures, over the reader’s countries', () => {
  const agents = {
    list: () => shops,
    find: (did: string) => shops.find((s) => s.did === did),
    countryOf: (a: { country: string }) => a.country,
    entityIdOrNone: (a: { country: string }) => a.country.toLowerCase(),
    balance: (did: string) => balances[did],
  };
  const books = { entry: (id: string) => ({ entityId: id.split(':')[0] }) };
  const entities = { get: (id: string) => companies[id], find: (id: string) => companies[id] };
  const gate = new WalletGateService({} as never, agents as never, {} as never, books as never, entities as never, {} as never, {} as never);
  const lines = [
    line('F-KE', 'FEE', 110, { currency: 'KES', did: 'did:ke', entryId: 'ke:1' }),
    line('F-NL', 'FEE', 1.25, { did: 'did:nl', entryId: 'nl:1' }),
    line('F-NL2', 'FEE', 2.5, { did: 'did:nl', entryId: 'nl:2' }),
    line('F-DE', 'FEE', 9, { did: 'did:de', entryId: 'de:1' }),
    line('F-OLD', 'FEE', 77, { did: 'did:nl', entryId: 'nl:3', at: before }),
    // A driver's pay names no shop: it is in the country of the company whose books it was posted to.
    line('D-NL', 'DRIVER_PAYOUT', 7, { did: undefined, entryId: 'nl:4', refType: 'driver' }),
    line('X-NONE', 'SETTLEMENT', 3, { currency: 'KES', did: undefined }),
  ];
  jest.spyOn(gate, 'entries').mockImplementation(() => lines as never);
  const countries = {
    countriesOf: (kind: string, id: string, held?: { between: string }) => {
      if (kind === 'agent') return shops.filter((s) => s.did === id).map((s) => s.country);
      if (kind === 'parcel') return (held?.between ?? '').split(' ').filter(Boolean);
      return id === 'P-KE' ? ['KE'] : id === 'P-BOTH' ? ['NL', 'DE'] : null;
    },
  };
  const monitor = new MonitorService(
    agents as never,
    { list: (q?: { status?: string }) => live.filter((p) => !q?.status || p.status === q.status), archivedSummary: (_: string, fold: (p: unknown[]) => unknown) => fold(archived) } as never,
    {} as never, gate, {} as never, {} as never, undefined, undefined, undefined, undefined, undefined, undefined,
    countries as never,
  );
  jest.spyOn(monitor, 'flags').mockReturnValue([{ type: 'Ghost_Bus', subject: 'P-KE', detail: '' }, { type: 'Uncollected', subject: 'P-BOTH', detail: '' }, { type: 'Blocked_Corridor', subject: 'A road nobody can place', detail: '' }] as never);

  it('staff of one country: its parcels, shops, alerts and float, and no other country’s money', () => {
    const d = monitor.dashboard(['NL']);
    expect(d).toMatchObject({ parcelsInTransit: 1, agentsTotal: 1, agentsOnline: 1, agentRetention: 1, criticalAlerts: 1, statusMix: { On_Bus: 1, At_PUDO: 1, Delivered: 1 } });
    expect(d.floats).toEqual([{ country: 'NL', currency: 'EUR', amount: 40 }]);
    expect(JSON.stringify(d)).not.toContain('KES');
    expect(monitor.heatmap(['NL']).points.map((p) => p.shopName)).toEqual(['Winkel']);
  });

  it('two countries that share a money are two lines, and a parcel between them is counted once', () => {
    const d = monitor.dashboard(['DE', 'NL']);
    expect(d.floats).toEqual([{ country: 'DE', currency: 'EUR', amount: 15.5 }, { country: 'NL', currency: 'EUR', amount: 40 }]);
    expect(d.statusMix).toEqual({ On_Bus: 1, At_PUDO: 1, Delivered: 1 });
  });

  it('somebody who works in every country and picked none: all of it, each money with its country', () => {
    const d = monitor.dashboard();
    expect(d).toMatchObject({ parcelsInTransit: 2, agentsTotal: 3, criticalAlerts: 3, statusMix: { On_Bus: 2, At_PUDO: 2, Delivered: 4 } });
    expect(d.floats.map((f) => `${f.country} ${f.currency}`)).toEqual(['DE EUR', 'KE KES', 'NL EUR']);
    expect(d).not.toHaveProperty('currency');
    expect(d).not.toHaveProperty('systemFloat');
  });

  it('today’s fees are added up per country, never across two moneys; the ledger is the reader’s countries’', () => {
    expect(monitor.finance(['NL'])).toMatchObject({ todayFees: [{ country: 'NL', currency: 'EUR', amount: 3.75 }], feeCount: 2 });
    expect(monitor.finance(['NL']).recentLedger.map((e) => [e.id, e.country])).toEqual([['F-NL', 'NL'], ['F-NL2', 'NL'], ['F-OLD', 'NL'], ['D-NL', 'NL']]);
    const all = monitor.finance();
    expect(all.todayFees).toEqual([{ country: 'DE', currency: 'EUR', amount: 9 }, { country: 'KE', currency: 'KES', amount: 110 }, { country: 'NL', currency: 'EUR', amount: 3.75 }]);
    // A line whose country cannot be told is read only by somebody who works everywhere, and says none.
    expect(all.recentLedger.find((e) => e.id === 'X-NONE')).not.toHaveProperty('country');
    expect(all.recentLedger).toHaveLength(lines.length);
  });

  it('the twenty latest lines are twenty of theirs, however many of another country came after', () => {
    const many = [...Array.from({ length: 30 }, (_, i) => line(`K-${i}`, 'TOP_UP', 1, { currency: 'KES', did: 'did:ke', entryId: 'ke:9' })), ...Array.from({ length: 25 }, (_, i) => line(`N-${i}`, 'FEE', 1, { did: 'did:nl', entryId: 'nl:9' }))];
    (gate.entries as jest.Mock).mockImplementationOnce(() => many as never);
    const f = monitor.finance(['NL']);
    expect(f.recentLedger).toHaveLength(20);
    expect(f.recentLedger[0].id).toBe('N-0');
    expect(f.todayFees).toEqual([{ country: 'NL', currency: 'EUR', amount: 25 }]);
  });

  it('the parcels another service adds up are the reader’s too', () => {
    const of = (scope: string[] | null) => live.filter((p) => monitor.parcelsWithin(scope)(p as never)).map((p) => p.parcelId);
    expect(of(['DE'])).toEqual(['P-BOTH']);
    expect(of(null)).toHaveLength(4);
  });
});
