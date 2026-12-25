import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { dayShortDate } from '../fleet/sites';
import { DoorHours, DoorHoursRow, doorHoursWords } from './screens/DoorHours';
import type { DoorAtStop } from './types';

/*
 * 2026-12-25 — THE DOOR A LOAD GOES TO (the owner: "a driver can arrive at a closed door and the sender pays for the refusal. I
 * recommend receiving hours per place, shown to the sender and the driver."). The driver reads the hours the receiver keeps
 * for that place, and whether it is open now on the door's own clock: on the board before a load is taken, and on the load once
 * it is theirs. Open and closed are said in words, never by a colour alone.
 */
const HERE = 'src/apps/driver';
const WEEK = { sun: null, mon: { open: '08:00', close: '17:00' }, tue: { open: '08:00', close: '17:00' }, wed: { open: '08:00', close: '17:00' }, thu: { open: '08:00', close: '17:00' }, fri: { open: '08:00', close: '17:00' }, sat: null };
const door = (over: Partial<DoorAtStop> = {}): DoorAtStop => ({ receivingHours: WEEK, ...over });
const HOURS = 'Receives goods: Sun closed · Mon–Fri 08:00–17:00 · Sat closed';

describe('the hours the door a load goes to receives goods', () => {
  it('says nothing where the load goes to no door that keeps hours', () => {
    expect(doorHoursWords(undefined, t)).toBeNull();
    expect(renderToString(<DoorHours door={undefined} />)).toBe('');
    expect(renderToString(<DoorHoursRow door={undefined} />)).toBe('');
  });

  it('reads the week in one line, and that it is open now and until when', () => {
    expect(doorHoursWords(door({ openNow: { open: true, until: '17:00' } }), t)).toEqual({ hours: HOURS, now: 'Open until 17:00', open: true });
  });

  it('says closed in words, and when it opens next: today, or on which day', () => {
    expect(doorHoursWords(door({ openNow: { open: false, opensDay: 'mon', opensAt: '08:00', opensToday: true } }), t)).toEqual({ hours: HOURS, now: 'Closed · opens at 08:00', open: false });
    expect(doorHoursWords(door({ openNow: { open: false, opensDay: 'mon', opensAt: '08:00' } }), t)).toEqual({ hours: HOURS, now: 'Closed · opens Mon 08:00', open: false });
  });

  it('reads the hours alone where the door’s clock is not known: it never guesses open or closed', () => {
    expect(doorHoursWords(door(), t)).toEqual({ hours: HOURS, now: null, open: false });
    const html = renderToString(<DoorHours door={door()} />);
    expect(html).toContain(HOURS);
    expect(html).not.toContain('Open');
    expect(html).not.toContain('Closed ·');
  });

  it('draws the line on a load that is the driver’s, with open or closed in words', () => {
    const open = renderToString(<DoorHours door={door({ openNow: { open: true, until: '17:00' } })} />);
    expect(open).toContain('data-door-hours');
    expect(open).toContain(HOURS);
    expect(open).toContain('Open until 17:00');
    const shut = renderToString(<DoorHours door={door({ openNow: { open: false, opensDay: 'mon', opensAt: '08:00' } })} />);
    expect(shut).toContain('Closed · opens Mon 08:00');
  });

  it('draws the line on a card of the board, with its icon, and open or closed in words', () => {
    const row = renderToString(<DoorHoursRow door={door({ openNow: { open: false, opensDay: 'mon', opensAt: '08:00' } })} />);
    expect(row).toContain('data-door-hours');
    expect(row).toContain('<svg');
    expect(row).toContain(HOURS);
    expect(row).toContain('Closed · opens Mon 08:00');
  });

  /*
   * 2026-12-25 — the single days the door takes nothing, whatever its week says (a public holiday): the ones in the coming
   * fortnight, after the hours. A door may keep closed days and no week.
   */
  it('names the single days the door is closed after its hours — and alone, where it keeps closed days and no week', () => {
    expect(doorHoursWords(door({ closedDays: ['2027-01-01'], openNow: { open: true, until: '17:00' } }), t)).toEqual({ hours: `${HOURS} · Closed on ${dayShortDate('2027-01-01')}`, now: 'Open until 17:00', open: true });
    expect(doorHoursWords({ closedDays: ['2027-01-01', '2027-01-04'], openNow: { open: true } }, t)).toMatchObject({ hours: `Closed on ${dayShortDate('2027-01-01')}, ${dayShortDate('2027-01-04')}`, open: true });
    // Today is one of them: closed, in words, and when it opens.
    const shut = renderToString(<DoorHoursRow door={{ closedDays: ['2027-01-01'], openNow: { open: false, opensDay: 'sat', opensAt: '00:00' } }} />);
    expect(shut).toContain('data-door-hours');
    expect(shut).toContain(`Closed on ${dayShortDate('2027-01-01')}`);
    expect(shut).toContain('Closed · opens Sat 00:00');
    // A door that keeps neither says nothing.
    expect(doorHoursWords({}, t)).toBeNull();
    expect(doorHoursWords({ closedDays: [] }, t)).toBeNull();
    expect(renderToString(<DoorHours door={{}} />)).toBe('');
  });

  it('is drawn where the driver chooses a load and where they carry it — from the door the server read just now', () => {
    expect(readFileSync(join(HERE, 'screens/BoardScreen.tsx'), 'utf8')).toContain('<DoorHoursRow door={row.destDoor} />');
    expect(readFileSync(join(HERE, 'screens/LoadsScreen.tsx'), 'utf8')).toContain('<DoorHours door={c.destDoor} />');
  });
});
