import { CounterHandOverService, HANDOVER_SHEET_KEPT_DAYS } from './counter-handover.service';
import type { AgentService } from './agent.service';
import type { DriverService } from './driver.service';
import type { NotificationService } from './notification.service';

/**
 * 2026-12-13 — THE SHEET OF A HAND-OVER AT THE COUNTER (the counter reviewed by common practice, round C, item 8): kept for each
 * hand-over that handed something; a driver of ours asked and answering once; a short answer telling the shop; the shop's one
 * answer kept beside the driver's; nobody else's sheet reached.
 */
describe('the sheet of a hand-over at the counter', () => {
  const NOW = Date.parse('2026-12-13T09:00:00Z');
  const told: Array<{ to: string; kind: string; title: string; body: string; link?: string }> = [];
  let sheets: CounterHandOverService;

  beforeEach(() => {
    told.length = 0;
    const agents = { find: (did: string) => (did === 'did:shop' ? { shopName: 'Mama Neema' } : undefined) } as unknown as AgentService;
    const drivers = { get: (did: string) => ({ displayName: did === 'did:amos' ? 'Amos K.' : 'Someone' }) } as unknown as DriverService;
    const notifications = {
      notify: (to: string, n: { kind: string; title: string; body: string; link?: string }) => {
        told.push({ to, kind: n.kind, title: n.title, body: n.body, link: n.link });
        return Promise.resolve();
      },
    } as unknown as NotificationService;
    sheets = new CounterHandOverService(agents, drivers, notifications);
  });

  const handOver = (manifestId = 'man_1', driverDid: string | null = 'did:amos', handed = ['P1', 'P2', 'P3']) =>
    sheets.keep('did:shop', { manifestId, driverBadgeId: 'BADGE-A', ...(driverDid ? { driverDid } : {}), handed }, NOW);

  it('keeps the sheet of a hand-over and asks the driver of ours on their bell; nothing handed, nothing kept', () => {
    expect(handOver()).toMatchObject({ manifestId: 'man_1', shopName: 'Mama Neema', driverName: 'Amos K.', parcels: ['P1', 'P2', 'P3'] });
    expect(told).toEqual([{ to: 'did:amos', kind: 'handed_loose', title: 'Mama Neema handed you parcels', body: 'Parcels on the list: 3. Check they are all with you, and say so in one tap.', link: '/?go=handed-loose' }]);
    expect(handOver('man_2', 'did:amos', [])).toBeUndefined();
    // Kept once: the same hand-over sent again is not a second sheet nor a second bell.
    expect(handOver()).toBeUndefined();
    expect(told).toHaveLength(1);
    expect(sheets.mine('did:amos', NOW).map((s) => s.manifestId)).toEqual(['man_1']);
  });

  it('a bus driver with no app is not asked: the sheet is the shop’s record', () => {
    handOver('man_bus', null);
    expect(told).toEqual([]);
    expect(sheets.ofShop('did:shop', NOW)).toEqual([expect.objectContaining({ manifestId: 'man_bus', driverBadgeId: 'BADGE-A' })]);
    expect(sheets.ofShop('did:shop', NOW)[0].driverDid).toBeUndefined();
  });

  it('the driver says all are with them, once; nobody else answers for them', () => {
    handOver();
    expect(() => sheets.answer('man_1', 'did:other', [], NOW)).toThrow(/not found among yours/);
    const said = sheets.answer('man_1', 'did:amos', [], NOW + 1_000);
    expect(said).toMatchObject({ answeredAt: new Date(NOW + 1_000).toISOString() });
    expect(said.missing).toBeUndefined();
    // A second answer (another tap, a phone sending it twice) changes nothing, and tells nobody.
    expect(sheets.answer('man_1', 'did:amos', ['P1'], NOW + 2_000)).toEqual(said);
    expect(told.map((t) => t.kind)).toEqual(['handed_loose']);
    // With nothing missing the shop has nothing to answer.
    expect(() => sheets.shopAnswer('man_1', 'did:shop', 'It left', undefined, NOW)).toThrow(/there is nothing to answer/);
  });

  it('a short answer: only parcels on the sheet, the shop told on its bell, and its one answer kept beside', () => {
    handOver();
    expect(() => sheets.answer('man_1', 'did:amos', ['P9'], NOW)).toThrow(/Parcel P9 is not on this hand-over list/);
    expect(sheets.mine('did:amos', NOW)[0].answeredAt).toBeUndefined();
    const short = sheets.answer('man_1', 'did:amos', [' P2 ', 'P2', ''], NOW + 1_000);
    expect(short.missing).toEqual(['P2']);
    expect(told[1]).toEqual({ to: 'did:shop', kind: 'handover_short', title: 'Amos K. says parcels you handed over are not with them', body: 'Not with the driver: 1, of 3 on the list. Look on your shelf, then give your answer under Records, Hand-overs.', link: '/?go=handovers' });
    // The shop's answer: its own sheet only, words asked, once.
    expect(() => sheets.shopAnswer('man_1', 'did:elsewhere', 'x', undefined, NOW)).toThrow(/not found among yours/);
    expect(() => sheets.shopAnswer('man_1', 'did:shop', '  ', undefined, NOW)).toThrow(/Say in a few words what you found/);
    const answered = sheets.shopAnswer('man_1', 'did:shop', ' Still on the shelf, slot B2 ', 'Neema', NOW + 2_000);
    expect(answered.shopAnswer).toEqual({ at: new Date(NOW + 2_000).toISOString(), text: 'Still on the shelf, slot B2', by: 'Neema' });
    expect(answered.missing).toEqual(['P2']);
    expect(() => sheets.shopAnswer('man_1', 'did:shop', 'Again', undefined, NOW)).toThrow(/answered this list already/);
  });

  it('a driver reads their sheets of the last day, a shop its last week; a sheet past its age is not found', () => {
    handOver();
    expect(sheets.mine('did:amos', NOW + 2 * 86_400_000)).toEqual([]);
    expect(sheets.ofShop('did:shop', NOW + 6 * 86_400_000)).toHaveLength(1);
    expect(sheets.ofShop('did:shop', NOW + 8 * 86_400_000)).toEqual([]);
    expect(() => sheets.answer('man_1', 'did:amos', [], NOW + (HANDOVER_SHEET_KEPT_DAYS + 1) * 86_400_000)).toThrow(/not found among yours/);
  });
});
