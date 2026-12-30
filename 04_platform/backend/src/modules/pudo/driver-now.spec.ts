import { driversNow } from './driver-now';
import type { Assignment, ShiftBreak } from './fleet.types';

/*
 * 2026-12-30 — WHAT EACH OF A FLEET'S DRIVERS IS DOING NOW (the owner: "make sure loads/onduty/ resting/ etc are displayed properly in the
 * fleet app since some of this data comes from the driver app"): one answer for every screen of the office.
 */
const NOW = Date.parse('2026-12-30T12:00:00Z');
const at = (h: number) => new Date(NOW + h * 3_600_000).toISOString();
const shift = (driverDid: string, over: Partial<Assignment> = {}): Assignment => ({ assignmentId: `asg_${driverDid}`, driverDid, vehicleId: 'veh_1', status: 'active', startedAt: at(-4), ...over });

function fleet(shifts: Assignment[], over: { silent?: string[]; held?: string[]; tired?: string[]; rests?: Record<string, string> } = {}) {
  return {
    list: () => shifts,
    takesNew: (did: string) => !over.held?.includes(did),
    acceptingWork: (did: string) => !over.held?.includes(did) && !over.silent?.includes(did),
    hoursRuleOf: () => ({ shiftHours: 13 }),
    overHours: (did: string) => Boolean(over.tired?.includes(did)),
    restUntil: jest.fn((did: string) => over.rests?.[did]),
  };
}
const of = (f: ReturnType<typeof fleet>, did: string, manifests?: unknown) => driversNow(f as never, manifests as never, [did], NOW).get(did);

describe('what a driver is doing now', () => {
  it('on a shift: since when, in which vehicle, and the hours it is held to', () => {
    expect(of(fleet([shift('a')]), 'a')).toEqual({ state: 'working', vehicleId: 'veh_1', startedAt: at(-4), dayFrom: at(-4), limit: 13 });
    expect(of(fleet([shift('a')], { tired: ['a'] }), 'a')).toMatchObject({ state: 'working', over: true });
  });

  it('on a break until it ends, and at work again once it did or was ended early', () => {
    const pause = (b: Partial<ShiftBreak>): ShiftBreak => ({ from: at(-0.25), until: at(0.25), ...b });
    expect(of(fleet([shift('a', { breaks: [pause({})] })]), 'a')).toMatchObject({ state: 'break', until: at(0.25) });
    expect(of(fleet([shift('a', { breaks: [pause({ until: at(-0.1) })] })]), 'a')?.state).toBe('working');
    expect(of(fleet([shift('a', { breaks: [pause({ endedAt: at(-0.05) })] })]), 'a')?.state).toBe('working');
  });

  it('nothing new for now is their own word: a paper or a stop that keeps them from new work is not said as that', () => {
    expect(of(fleet([shift('a', { snoozedUntil: at(1) })], { silent: ['a'] }), 'a')).toMatchObject({ state: 'nothing_new', until: at(1) });
    expect(of(fleet([shift('a')], { held: ['a'] }), 'a')?.state).toBe('working');
  });

  it('a night’s rest on an open shift begins the day again: the hours are counted from its end', () => {
    const rested = shift('a', { startedAt: at(-20), breaks: [{ from: at(-12), until: at(-2), endedAt: at(-2), rest: 'stood' }] });
    expect(of(fleet([rested]), 'a')).toMatchObject({ startedAt: at(-20), dayFrom: at(-2) });
  });

  it('off shift: resting until the rest is over, else free to start; a shift long ago is not asked about', () => {
    const ended = shift('a', { status: 'ended', startedAt: at(-12), endedAt: at(-3) });
    expect(of(fleet([ended], { rests: { a: at(6) } }), 'a')).toEqual({ state: 'resting', until: at(6) });
    expect(of(fleet([ended]), 'a')).toEqual({ state: 'off' });
    const old = fleet([shift('a', { status: 'ended', startedAt: at(-24 * 30), endedAt: at(-24 * 29) })]);
    expect(of(old, 'a')).toEqual({ state: 'off' });
    expect(old.restUntil).not.toHaveBeenCalled();
    expect(of(fleet([]), 'a')).toEqual({ state: 'off' });
  });

  it('with what they carry while on a shift, and only those asked for', () => {
    const carrying = { aboard: 2, toCollect: 1, room: { capacityKg: 1500, aboardKg: 400, toCollectKg: 100, freeKg: 1000 } };
    const manifests = { carrying: jest.fn(() => carrying) };
    expect(of(fleet([shift('a'), shift('b')]), 'a', manifests)).toMatchObject({ carrying });
    expect(manifests.carrying).toHaveBeenCalledTimes(1);
    expect([...driversNow(fleet([shift('a'), shift('b')]) as never, undefined, ['b'], NOW).keys()]).toEqual(['b']);
  });
});
