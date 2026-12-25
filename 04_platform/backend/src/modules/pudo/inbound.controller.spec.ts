import { InboundController } from './inbound.controller';

/*
 * 2026-12-25 — THE ROUTE THAT SETS A RECEIVING PLACE'S HOURS (the owner: "fix the weaknesses as per common practice"; the
 * weakness: "hours changed after an order was placed: the sender only learns of it when the carrier plans that day"). The
 * route writes the week and the single closed days together, and only then asks which loads already booked there the change
 * closes on: their senders are told at that moment, and the place's own people read how many.
 */
describe('the route that sets a receiving place’s hours', () => {
  const BUSINESS = { role: 'business' } as never;
  const POINT = { siteId: 's1', name: 'Yard', location: { lat: 0, lng: 0 }, code: 'AAAA-BBBB', since: '2026-12-01T00:00:00.000Z', by: 'Amina' };

  function desk(booked: number, refuse = false) {
    const calls: string[] = [];
    const written: unknown[][] = [];
    const sites = {
      setReceivingHours: (...args: unknown[]) => {
        if (refuse) throw new Error('A day is YYYY-MM-DD');
        calls.push('write');
        written.push(args);
      },
    };
    const inbound = {
      doorChanged: (siteId: string) => {
        calls.push(`ask:${siteId}`);
        return booked;
      },
      points: () => [POINT],
    };
    const businesses = { requireMember: () => ({ entity: { entityId: 'ent_1' }, member: { name: 'Otieno' } }) };
    return { controller: new InboundController(inbound as never, sites as never, businesses as never), calls, written };
  }

  it('writes the week and the closed days as given, then asks which booked loads the change closes on — and answers how many', () => {
    const d = desk(2);
    const week = { mon: { open: '08:00', close: '17:00' } };
    const out = d.controller.setHours('s1', { hours: week, closedDays: ['2027-01-01'] } as never, BUSINESS);
    expect(d.written).toHaveLength(1);
    expect(d.written[0].slice(0, 4)).toEqual(['ent_1', 's1', week, 'Otieno']);
    expect(d.written[0][5]).toEqual(['2027-01-01']);
    // The write comes first: nobody is told of a door before it is kept so.
    expect(d.calls).toEqual(['write', 'ask:s1']);
    expect(out).toEqual({ ...POINT, bookedClosed: 2 });
  });

  it('leaves the closed days unnamed where the caller did not name them, and says nothing of booked loads where there are none', () => {
    const d = desk(0);
    const out = d.controller.setHours('s1', { hours: null } as never, BUSINESS);
    expect(d.written[0][2]).toBeNull();
    expect(d.written[0][5]).toBeUndefined();
    expect(d.calls).toEqual(['write', 'ask:s1']);
    expect(out).toEqual(POINT);
    expect(out).not.toHaveProperty('bookedClosed');
  });

  it('asks nothing where the write is refused: nobody is told of hours that were not saved', () => {
    const d = desk(2, true);
    expect(() => d.controller.setHours('s1', { hours: null, closedDays: ['next friday'] } as never, BUSINESS)).toThrow('A day is YYYY-MM-DD');
    expect(d.calls).toEqual([]);
  });

  it('is a business’s own: anybody else is refused before anything is written', () => {
    const d = desk(2);
    expect(() => d.controller.setHours('s1', { hours: null } as never, { role: 'operator' } as never)).toThrow();
    expect(d.calls).toEqual([]);
  });
});
