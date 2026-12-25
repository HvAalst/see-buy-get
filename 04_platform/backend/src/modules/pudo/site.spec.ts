import { SiteService, SITE_KINDS, normalisedCode, receivingCode } from './site.service';

/**
 * A place a company saves once and chooses afterwards.
 *
 * The cases worth asserting are the ones that decide whether a TRUCK goes to the right gate and whether
 * a consignment note says something true: how the point was arrived at, who can see the list, and what
 * happens when somebody saves the same port twice.
 */
describe('the places a company keeps', () => {
  const fresh = () => new SiteService();

  it('takes a dropped pin at its word and records that it was a pin', () => {
    const s = fresh();
    const port = s.declare('imp', { kind: 'port', name: 'Mombasa — gate 4', location: { lat: -4.0619, lng: 39.6417 } }, 'Hans');
    expect(port).toMatchObject({ kind: 'port', name: 'Mombasa — gate 4', from: 'pin' });
    expect(port.location).toEqual({ lat: -4.0619, lng: 39.6417 });
  });

  it('resolves an address through the gazetteer, and says the point came from an address', () => {
    const s = fresh();
    const where = s.declare('imp', { kind: 'delivery', name: 'Our warehouse', address: 'Industrial Area, Nairobi' }, 'Hans');
    // The CENTRE of a place we know, which is a different claim from a gate somebody stood at — hence `from`.
    expect(where.from).toBe('address');
    expect(where.address).toBe('Industrial Area, Nairobi');
    expect(where.location.lat).toBeLessThan(0);
  });

  it('refuses an address it cannot place rather than guessing at one', () => {
    const s = fresh();
    // A wrong pin on a document with legal weight is worse than a refusal somebody can act on.
    expect(() => s.declare('imp', { kind: 'delivery', name: 'Somewhere', address: 'Flat 2, Somewheresville' }, 'Hans')).toThrow(/do not know/i);
    expect(() => s.declare('imp', { kind: 'delivery', name: 'Nothing said' }, 'Hans')).toThrow(/pin or write an address/i);
  });

  it('will not keep two ports with one name, because that is the confusion it exists to end', () => {
    const s = fresh();
    s.declare('imp', { kind: 'port', name: 'Mombasa', location: { lat: -4.04, lng: 39.66 } }, 'Hans');
    expect(() => s.declare('imp', { kind: 'port', name: 'mombasa', location: { lat: -4.05, lng: 39.67 } }, 'Hans')).toThrow(/already have a place/i);
    // A DELIVERY place may share the name: they are different lists answering different questions.
    expect(() => s.declare('imp', { kind: 'delivery', name: 'Mombasa', location: { lat: -4.05, lng: 39.67 } }, 'Hans')).not.toThrow();
  });

  it('is one company-s own list and nobody else-s', () => {
    const s = fresh();
    const mine = s.declare('imp', { kind: 'port', name: 'Mombasa', location: { lat: -4.04, lng: 39.66 } }, 'Hans');
    s.declare('rival', { kind: 'port', name: 'Mombasa', location: { lat: -4.04, lng: 39.66 } }, 'Someone');
    expect(s.list('imp').map((x) => x.siteId)).toEqual([mine.siteId]);
    // A pooled list is a list somebody else can put a wrong pin in.
    expect(() => s.require('rival', mine.siteId)).toThrow(/No such place/);
    expect(s.require('imp', mine.siteId).name).toBe('Mombasa');
  });

  it('lists alphabetically, never by how often they were used', () => {
    const s = fresh();
    const at = { lat: -1.28, lng: 36.81 };
    s.declare('imp', { kind: 'delivery', name: 'Zanzibar depot', location: at }, 'Hans');
    s.declare('imp', { kind: 'delivery', name: 'Athi River yard', location: at }, 'Hans');
    // Most-used-first is a ranking of somebody-s own work, and this product does not publish rankings.
    expect(s.list('imp', 'delivery').map((x) => x.name)).toEqual(['Athi River yard', 'Zanzibar depot']);
  });

  it('refuses a point that is not on this planet', () => {
    const s = fresh();
    expect(() => s.declare('imp', { kind: 'port', name: 'Nowhere', location: { lat: 91, lng: 0 } }, 'Hans')).toThrow(/planet/);
    /*
     * THREE, and they are the chain a container travels: the quay, the counter, the yard. The middle
     * one arrived when the user asked how a landlocked import is shown — a reefer discharged at
     * Djibouti and cleared at Modjo is two places and therefore two legs, and a model with one "port"
     * on it cannot say that. And a FOURTH for the other direction (2026-10-27, exports to the port): `loading`, where an
     * export box is stuffed — the exporter's own warehouse, the start of the road to the terminal.
     */
    expect([...SITE_KINDS]).toEqual(['port', 'clearance', 'delivery', 'loading']);
  });
});

describe('a place of its own where a company receives goods (inbound, reading A)', () => {
  const fresh = () => new SiteService();
  const yard = (sites: SiteService) => sites.declare('ent_jenga', { kind: 'delivery', name: 'Mombasa Road yard', location: { lat: -1.33, lng: 36.88 } }, 'Amina');

  it('gives a code nobody mistakes on a phone, found again however it is written', () => {
    for (let i = 0; i < 50; i += 1) expect(receivingCode()).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
    const sites = fresh();
    const open = sites.openReceiving('ent_jenga', yard(sites).siteId, 'Amina');
    const code = open.receiving!.code;
    for (const written of [code, code.toLowerCase(), code.replace('-', ''), ` ${code.replace('-', ' ')} `]) expect(sites.byReceivingCode(written)?.siteId).toBe(open.siteId);
    expect(normalisedCode('ABC')).toBe('');
    expect(sites.byReceivingCode('nonsense')).toBeUndefined();
  });

  it('keeps its code when opened again, retires it for a new one, and names nothing once closed', () => {
    const sites = fresh();
    const site = yard(sites);
    const first = sites.openReceiving('ent_jenga', site.siteId, 'Amina').receiving!;
    expect(sites.openReceiving('ent_jenga', site.siteId, 'Otieno').receiving).toEqual(first);
    const second = sites.newReceivingCode('ent_jenga', site.siteId, 'Otieno').receiving!;
    expect(second.code).not.toBe(first.code);
    expect(sites.byReceivingCode(first.code)).toBeUndefined();
    expect(sites.receivingPoints('ent_jenga').map((s) => s.siteId)).toEqual([site.siteId]);
    sites.closeReceiving('ent_jenga', site.siteId);
    expect(sites.byReceivingCode(second.code)).toBeUndefined();
    expect(sites.receivingPoints('ent_jenga')).toEqual([]);
    expect(() => sites.newReceivingCode('ent_jenga', site.siteId, 'Otieno')).toThrow(/does not receive goods through SeeBuyGet/);
  });

  it('is a company’s own: another company is told the place does not exist, and a port does not receive', () => {
    const sites = fresh();
    const site = yard(sites);
    expect(() => sites.openReceiving('ent_other', site.siteId, 'X')).toThrow('No such place on your list');
    const port = sites.declare('ent_jenga', { kind: 'port', name: 'Mombasa port', location: { lat: -4.04, lng: 39.66 } }, 'Amina');
    expect(() => sites.openReceiving('ent_jenga', port.siteId, 'Amina')).toThrow(/place of your own/);
  });

  /**
   * 2026-12-25 — WHEN GOODS ARE RECEIVED THERE (the owner: "A receiving business cannot say when its door is open … I recommend
   * receiving hours per place, shown to the sender and the driver"). The business's own word for a receiving point; kept apart
   * from its code, so a new code or a point closed and opened again never loses them; shown to nobody while it does not receive.
   */
  describe('the hours a receiving point receives goods', () => {
    const WEEKDAYS_ONLY = { mon: { open: '08:00', close: '17:00' }, tue: { open: '08:00', close: '17:00' }, sat: { open: '08:00', close: '12:00' }, sun: null };
    const open = (sites: SiteService) => sites.openReceiving('ent_jenga', yard(sites).siteId, 'Amina');

    it('are the business’s own word, day by day, with who said them and when', () => {
      const sites = fresh();
      const site = open(sites);
      expect(site).not.toHaveProperty('receivingHours');
      expect(sites.receivingHoursAt(site.siteId)).toBeUndefined();
      const NOW = Date.parse('2026-12-25T09:00:00Z');
      const said = sites.setReceivingHours('ent_jenga', site.siteId, WEEKDAYS_ONLY, 'Otieno', NOW);
      expect(said.receivingHours).toEqual({ hours: WEEKDAYS_ONLY, setAt: '2026-12-25T09:00:00.000Z', setBy: 'Otieno' });
      expect(sites.receivingHoursAt(site.siteId)).toEqual(WEEKDAYS_ONLY);
      // The code is untouched by it.
      expect(said.receiving).toEqual(site.receiving);
    });

    it('stay through a new code, and are shown to nobody while the place does not receive — then again when it does', () => {
      const sites = fresh();
      const site = open(sites);
      sites.setReceivingHours('ent_jenga', site.siteId, WEEKDAYS_ONLY, 'Otieno');
      const recoded = sites.newReceivingCode('ent_jenga', site.siteId, 'Otieno');
      expect(recoded.receiving!.code).not.toBe(site.receiving!.code);
      expect(sites.receivingHoursAt(site.siteId)).toEqual(WEEKDAYS_ONLY);
      sites.closeReceiving('ent_jenga', site.siteId);
      expect(sites.receivingHoursAt(site.siteId)).toBeUndefined();
      sites.openReceiving('ent_jenga', site.siteId, 'Otieno');
      expect(sites.receivingHoursAt(site.siteId)).toEqual(WEEKDAYS_ONLY);
    });

    it('are cleared by null, and by a week with no day open: a door that never opens keeps no hours', () => {
      const sites = fresh();
      const site = open(sites);
      sites.setReceivingHours('ent_jenga', site.siteId, WEEKDAYS_ONLY, 'Otieno');
      expect(sites.setReceivingHours('ent_jenga', site.siteId, null, 'Otieno')).not.toHaveProperty('receivingHours');
      sites.setReceivingHours('ent_jenga', site.siteId, WEEKDAYS_ONLY, 'Otieno');
      expect(sites.setReceivingHours('ent_jenga', site.siteId, { mon: null, sun: null }, 'Otieno')).not.toHaveProperty('receivingHours');
      expect(sites.receivingHoursAt(site.siteId)).toBeUndefined();
    });

    it('are refused, with nothing written, for a place that does not receive, for hours that are none, and for another company', () => {
      const sites = fresh();
      const site = yard(sites);
      expect(() => sites.setReceivingHours('ent_jenga', site.siteId, WEEKDAYS_ONLY, 'Otieno')).toThrow(/does not receive goods through SeeBuyGet/);
      expect(sites.list('ent_jenga')[0]).not.toHaveProperty('receivingHours');
      sites.openReceiving('ent_jenga', site.siteId, 'Amina');
      sites.setReceivingHours('ent_jenga', site.siteId, WEEKDAYS_ONLY, 'Otieno');
      expect(() => sites.setReceivingHours('ent_jenga', site.siteId, { mon: { open: '17:00', close: '08:00' } }, 'Otieno')).toThrow('On mon the site closes before it opens');
      expect(() => sites.setReceivingHours('ent_jenga', site.siteId, { someday: { open: '08:00', close: '17:00' } }, 'Otieno')).toThrow(/someday/);
      expect(() => sites.setReceivingHours('ent_other', site.siteId, null, 'X')).toThrow('No such place on your list');
      // What was said before every refusal still stands.
      expect(sites.receivingHoursAt(site.siteId)).toEqual(WEEKDAYS_ONLY);
    });

    /**
     * 2026-12-25 — AND THE SINGLE DAYS IT IS CLOSED, whatever its week says: a public holiday, a stock count (the weakness: "on a
     * public holiday a driver can still arrive at a closed door"). Kept beside the week, by the same act.
     */
    describe('and the single days it keeps closed', () => {
      const NOW = Date.parse('2026-12-25T09:00:00Z');

      it('are kept in order and once each, with who said them and when — a day already past left out without a word', () => {
        const sites = fresh();
        const site = open(sites);
        const said = sites.setReceivingHours('ent_jenga', site.siteId, WEEKDAYS_ONLY, 'Otieno', NOW, ['2027-01-01', '2026-12-26', '2027-01-01', '2026-12-01']);
        expect(said.receivingClosedDays).toEqual({ days: ['2026-12-26', '2027-01-01'], setAt: '2026-12-25T09:00:00.000Z', setBy: 'Otieno' });
        expect(sites.receivingDoorAt(site.siteId, NOW)).toEqual({ hours: WEEKDAYS_ONLY, closedDays: ['2026-12-26', '2027-01-01'] });
        // Yesterday can still be today somewhere: it is kept. The day before that is past everywhere.
        expect(sites.setReceivingHours('ent_jenga', site.siteId, WEEKDAYS_ONLY, 'Otieno', NOW, ['2026-12-24', '2026-12-23']).receivingClosedDays!.days).toEqual(['2026-12-24']);
      });

      it('may be kept with no week; stay as they are where a change of hours does not name them; and go with an empty list', () => {
        const sites = fresh();
        const site = open(sites);
        sites.setReceivingHours('ent_jenga', site.siteId, null, 'Otieno', NOW, ['2026-12-26']);
        expect(sites.receivingDoorAt(site.siteId, NOW)).toEqual({ closedDays: ['2026-12-26'] });
        expect(sites.receivingHoursAt(site.siteId)).toBeUndefined();
        sites.setReceivingHours('ent_jenga', site.siteId, WEEKDAYS_ONLY, 'Otieno', NOW);
        expect(sites.receivingDoorAt(site.siteId, NOW)).toEqual({ hours: WEEKDAYS_ONLY, closedDays: ['2026-12-26'] });
        expect(sites.setReceivingHours('ent_jenga', site.siteId, WEEKDAYS_ONLY, 'Otieno', NOW, [])).not.toHaveProperty('receivingClosedDays');
        expect(sites.receivingDoorAt(site.siteId, NOW)).toEqual({ hours: WEEKDAYS_ONLY });
        // Neither left: the door says nothing.
        sites.setReceivingHours('ent_jenga', site.siteId, null, 'Otieno', NOW);
        expect(sites.receivingDoorAt(site.siteId, NOW)).toBeUndefined();
      });

      it('say nothing once the day has passed, and nothing while the place does not receive', () => {
        const sites = fresh();
        const site = open(sites);
        sites.setReceivingHours('ent_jenga', site.siteId, null, 'Otieno', NOW, ['2026-12-26', '2027-01-01']);
        expect(sites.receivingDoorAt(site.siteId, Date.parse('2026-12-29T09:00:00Z'))).toEqual({ closedDays: ['2027-01-01'] });
        expect(sites.receivingDoorAt(site.siteId, Date.parse('2027-01-05T09:00:00Z'))).toBeUndefined();
        sites.closeReceiving('ent_jenga', site.siteId);
        expect(sites.receivingDoorAt(site.siteId, NOW)).toBeUndefined();
        sites.openReceiving('ent_jenga', site.siteId, 'Otieno');
        expect(sites.receivingDoorAt(site.siteId, NOW)).toEqual({ closedDays: ['2026-12-26', '2027-01-01'] });
      });

      it('are refused, with nothing written — not the week either — where a day is no day, or there are more than a place keeps', () => {
        const sites = fresh();
        const site = open(sites);
        sites.setReceivingHours('ent_jenga', site.siteId, null, 'Otieno', NOW, ['2026-12-26']);
        for (const bad of [['next friday'], ['2026-02-30'], ['26-12-2026'], [20261226 as never]]) {
          expect(() => sites.setReceivingHours('ent_jenga', site.siteId, WEEKDAYS_ONLY, 'Otieno', NOW, bad)).toThrow('A day is YYYY-MM-DD');
        }
        const many = Array.from({ length: 61 }, (_, i) => new Date(NOW + (i + 1) * 86_400_000).toISOString().slice(0, 10));
        expect(() => sites.setReceivingHours('ent_jenga', site.siteId, WEEKDAYS_ONLY, 'Otieno', NOW, many)).toThrow('A place keeps at most 60 single closed days. Take away the ones no longer needed.');
        expect(sites.receivingDoorAt(site.siteId, NOW)).toEqual({ closedDays: ['2026-12-26'] });
        // Sixty are kept; and days past do not count toward them.
        expect(sites.setReceivingHours('ent_jenga', site.siteId, null, 'Otieno', NOW, [...many.slice(0, 60), '2026-11-01']).receivingClosedDays!.days).toHaveLength(60);
      });
    });
  });
});
