import { SbgController } from './pudo.controller';

/**
 * 2026-12-06 — WHAT IS DONE TO A DRIVER'S BADGE PHOTO IS DONE FROM SOMEBODY'S OWN SIGN-IN (the owner: "fix as recommended",
 * the second). Deciding on a badge photo, taking one off, putting it back, looking into ID numbers typed at counters, and
 * looking up a number to call each write the name of whoever did it into the driver's badge photo history. Beside the
 * shared operator key that name is only typed, and anybody can type any name. So on a live server the shared key is refused
 * at each of these doors before anything is done, as two-person decisions already refuse it (staff-of.ts). A member of
 * staff signed in as themselves goes through under their own name, whatever is typed; on a laptop the typed name stands in.
 * (2026-12-06, the third: giving the badge a new code is a sixth door of the same kind. The fifth: what staff found at a
 * shop or hub where ID numbers were not the driver's for five drivers in a day is a seventh, kept with the shop or hub.
 * "Fix all as recommended", the first: stopping a driver and letting them drive again are the eighth and the ninth. The
 * second: a shop's or hub's number handed out to call it is the tenth, kept with the shop or hub under who asked.)
 */
describe('a driver’s badge photo is decided from staff’s own sign-in on a live server', () => {
  const before = process.env.GLOS_ENV;
  afterEach(() => {
    if (before === undefined) delete process.env.GLOS_ENV;
    else process.env.GLOS_ENV = before;
  });
  const sharedKey = { active: true, role: 'operator', sub: 'glos-operator', scopes: ['*'] } as never;
  const named = { active: true, role: 'operator', sub: 'operator:opr_a', scopes: ['*'], actorName: 'Amina Otieno', revocationKey: 'operator:opr_a' } as never;
  const DID = 'did:glos:driver-named';

  /** The controller with stand-ins for the drivers' and the shifts' services that note who each act was done by. */
  function doorsFor(actor: never) {
    const calls: { act: string; by: string }[] = [];
    const controller = Object.create(SbgController.prototype) as SbgController;
    (controller as unknown as { drivers: unknown }).drivers = {
      decideBadgePhoto: (_did: string, _d: unknown, by: string) => (calls.push({ act: 'decide', by }), {}),
      takeOffBadgePhoto: (_did: string, _r: string, by: string) => (calls.push({ act: 'takeOff', by }), {}),
      putBackBadgePhoto: (_did: string, _r: string, by: string) => (calls.push({ act: 'putBack', by }), {}),
      idMissesSeen: (_did: string, _r: string, by: string) => void calls.push({ act: 'seen', by }),
      badgePhotoReach: (_did: string, _asker: string, by: string) => (calls.push({ act: 'reach', by }), { reach: 'none' }),
      idMissCounterSeen: (_did: string, _r: string, by: string) => void calls.push({ act: 'counterSeen', by }),
      stopDriver: (_did: string, _r: string, by: string) => (calls.push({ act: 'stop', by }), {}),
      letDriveAgain: (_did: string, _r: string, by: string) => (calls.push({ act: 'driveAgain', by }), {}),
      idMissCounterWaiting: () => true,
      idMissCounterCalled: (_did: string, _reach: string, by: string) => void calls.push({ act: 'counterReach', by }),
    };
    (controller as unknown as { fleet: unknown }).fleet = {
      giveBadgeNewCode: (did: string, _r: string, by: string) => (calls.push({ act: 'newCode', by }), { did, at: '' }),
      activeForDriver: () => undefined,
    };
    (controller as unknown as { dispatch: unknown }).dispatch = { releaseClaimsOf: () => ({ bags: [], loads: [], officeLoads: [] }) };
    (controller as unknown as { mdps: unknown }).mdps = { list: () => [], byDid: () => undefined };
    (controller as unknown as { agents: unknown }).agents = { phoneForStaff: () => '+254700000001' };
    const doors: [string, () => unknown][] = [
      ['decide', () => controller.decideBadgePhoto(DID, { accepted: false, reason: 'Not the face on the ID.', by: 'Brian' } as never, actor)],
      ['takeOff', () => controller.takeOffBadgePhoto(DID, { reason: 'It is somebody else.', by: 'Brian' } as never, actor)],
      ['putBack', () => controller.putBackBadgePhoto(DID, { reason: 'Their office says it is them.', by: 'Brian' } as never, actor)],
      ['seen', () => controller.idMissesSeen(DID, { reason: 'The shop typed the plate.', by: 'Brian' } as never, actor)],
      ['reach', () => controller.badgePhotoReach(DID, actor)],
      ['newCode', () => controller.badgeNewCode(DID, { reason: 'Numbers at two shops were not theirs.', by: 'Brian' } as never, actor)],
      ['counterSeen', () => controller.counterIdMissesSeen('did:glos:shop-named', { reason: 'A new clerk; shown how.', by: 'Brian' } as never, actor)],
      ['stop', () => controller.stopDriver(DID, { reason: 'The ID shown at two shops was not theirs.', by: 'Brian' } as never, actor)],
      ['driveAgain', () => controller.letDriverDriveAgain(DID, { reason: 'Their office showed us the renewed card.', by: 'Brian' } as never, actor)],
      ['counterReach', () => controller.counterReach('did:glos:shop-named', actor)],
    ];
    return { calls, doors };
  }

  /** The refusal each door says: a shop's or hub's says where its name is kept, and what is kept there. */
  const refusalOf = (act: string) =>
    act === 'counterSeen' ? 'refuse.controller.counterIdMissesNamed' : act === 'counterReach' ? 'refuse.controller.counterReachNamed' : 'refuse.controller.badgePhotoNamed';

  it('refuses the shared key at each of the ten doors on a live server, before anything is done, in the reader’s language', () => {
    process.env.GLOS_ENV = 'production';
    const { calls, doors } = doorsFor(sharedKey);
    expect(doors).toHaveLength(10);
    for (const [act, door] of doors) {
      let thrown: unknown;
      try {
        door();
      } catch (e) {
        thrown = e;
      }
      // The door is named in what is compared, so a failure says which; a shop's or hub's says where its name is kept.
      expect({ act, thrown }).toMatchObject({
        act,
        thrown: { code: 'FORBIDDEN', said: { key: refusalOf(act) }, message: expect.stringMatching(/your own staff sign-in/) },
      });
    }
    expect(calls).toEqual([]);
  });

  it('lets a member of staff through under their own name, whatever name is typed beside it', () => {
    process.env.GLOS_ENV = 'production';
    const { calls, doors } = doorsFor(named);
    for (const [, door] of doors) door();
    expect(calls).toEqual(['decide', 'takeOff', 'putBack', 'seen', 'reach', 'newCode', 'counterSeen', 'stop', 'driveAgain', 'counterReach'].map((act) => ({ act, by: 'Amina Otieno' })));
  });

  it('on a laptop the typed name stands in beside the shared key, so a demo can play staff', () => {
    delete process.env.GLOS_ENV;
    const { calls, doors } = doorsFor(sharedKey);
    for (const [, door] of doors) door();
    expect(calls).toEqual([
      { act: 'decide', by: 'Brian' },
      { act: 'takeOff', by: 'Brian' },
      { act: 'putBack', by: 'Brian' },
      { act: 'seen', by: 'Brian' },
      // Nothing is typed to look up a number: the shared key's own name.
      { act: 'reach', by: 'glos-operator' },
      { act: 'newCode', by: 'Brian' },
      { act: 'counterSeen', by: 'Brian' },
      { act: 'stop', by: 'Brian' },
      { act: 'driveAgain', by: 'Brian' },
      // Nothing is typed to call a shop or hub either.
      { act: 'counterReach', by: 'glos-operator' },
    ]);
  });
});
