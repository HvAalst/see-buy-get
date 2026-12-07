import { SbgController } from './pudo.controller';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { SECRET_LENGTH, STICKER_ALPHABET } from './sticker-proof';

/**
 * 2026-12-07 — A DRIVER LOADING A BAG THEMSELVES, WHILE SEEBUYGET STAFF HAVE STOPPED THEIR FLEET (the owner: "Still many
 * weaknesses, fix them as well", W5). The bag is theirs to load still when they claimed it before the stop — work the fleet held
 * already — and not when it is new to them. Asked of the bag's own number, whether it was scanned off its tag or typed, and before
 * anything is loaded. The fleet's own answer (FleetService.takesNew) is tested in fleet-stop.spec; here, that the door asks it
 * with the right "already theirs".
 */
describe('a driver loading a bag themselves, while staff have stopped their fleet', () => {
  const AMOS = 'did:glos:driver-amos';
  const amos = { active: true, role: 'driver', sub: AMOS, did: AMOS, scopes: [], actorName: 'Amos' } as never;
  // A tag's secret of the shape a QR code holds, so it is split off the bag's number.
  const SECRET = STICKER_ALPHABET.repeat(2).slice(0, SECRET_LENGTH);

  /** The door with stand-ins: a fleet that is stopped, so only work already theirs goes through. */
  function doorWith(opts: { claimedBy?: string; onShift?: boolean }) {
    const asked: Array<{ did: string; to: string; committed: boolean | undefined }> = [];
    const loaded: Array<{ code: string; badge: string }> = [];
    const controller = Object.create(SbgController.prototype) as SbgController;
    Object.assign(controller as object, {
      drivers: { get: () => ({ did: AMOS, badgeId: 'BDG-AMOS', displayName: 'Amos' }) },
      totes: { byCodeMaybe: (code: string) => (code === 'BAG-1' ? { code, claimedBy: opts.claimedBy } : undefined) },
      fleet: {
        activeForDriver: () => opts.onShift ?? true,
        assertTakesNew: (did: string, to: string, _now: number, committed?: boolean) => {
          asked.push({ did, to, committed });
          if (!committed) throw refused('DRIVER_OFF_ROAD', said('refuse.fleet.driverCannotLoadNow'));
        },
        resolveBadge: () => ({ did: AMOS }),
        cannotLoadSaid: () => said('refuse.fleet.driverCannotLoadNow'),
      },
      mdps: { loadBag: (code: string, badge: string) => (loaded.push({ code, badge }), { moved: [] }) },
    });
    return { controller, asked, loaded };
  }
  const refusal = (fn: () => unknown): { code?: string } => {
    try {
      fn();
    } catch (e) {
      return e as { code?: string };
    }
    throw new Error('not refused');
  };

  it('a bag they claimed before the stop is loaded — asked as work already theirs', () => {
    const door = doorWith({ claimedBy: AMOS });
    door.controller.loadBag('BAG-1', {} as never, amos);
    expect(door.asked).toEqual([{ did: AMOS, to: 'driver', committed: true }]);
    expect(door.loaded).toEqual([{ code: 'BAG-1', badge: 'BDG-AMOS' }]);
  });

  it('read off its tag, the bag is known by its own number, and is theirs still', () => {
    for (const scanned of [`sbg:tote:BAG-1:${SECRET}`, `BAG-1:${SECRET}`]) {
      const door = doorWith({ claimedBy: AMOS });
      door.controller.loadBag(scanned, {} as never, amos);
      expect(door.asked).toEqual([{ did: AMOS, to: 'driver', committed: true }]);
      expect(door.loaded.map((l) => l.code)).toEqual(['BAG-1']);
    }
  });

  it('a bag nobody claimed, another driver’s, or one not known, is new work: refused before anything is loaded', () => {
    for (const claimedBy of [undefined, 'did:glos:driver-baraka']) {
      const door = doorWith({ claimedBy });
      expect(refusal(() => door.controller.loadBag('BAG-1', {} as never, amos))).toMatchObject({ code: 'DRIVER_OFF_ROAD' });
      expect(door.asked).toEqual([{ did: AMOS, to: 'driver', committed: false }]);
      expect(door.loaded).toEqual([]);
    }
    const unknown = doorWith({ claimedBy: AMOS });
    expect(refusal(() => unknown.controller.loadBag('BAG-9', {} as never, amos))).toMatchObject({ code: 'DRIVER_OFF_ROAD' });
    expect(unknown.loaded).toEqual([]);
  });
});
