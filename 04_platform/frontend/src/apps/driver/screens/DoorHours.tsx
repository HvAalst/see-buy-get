import { Icon, Pill } from '../../../shared/ui';
import { openNowLine } from '../../../shared/hubReach';
import { useT, type Translate } from '../../../shared/i18n';
import { closedDaysLine, hoursLine, type SiteWeek } from '../../fleet/sites';
import type { DoorAtStop } from '../types';

/**
 * 2026-12-25 — THE DOOR A LOAD GOES TO, where its receiver said when goods are received there (the owner: "a driver can arrive
 * at a closed door and the sender pays for the refusal … receiving hours per place, shown to the sender and the driver"). The
 * hours in a line, as every app writes a week of hours; and whether it is open now on the door's own clock, in words — the
 * same words a hub's line uses. And the single days it takes nothing whatever the week says (a public holiday): the ones in the
 * next two weeks, after the hours. A door may keep closed days and no week. Nothing where the door keeps neither.
 */
export function doorHoursWords(door: DoorAtStop | undefined, t: Translate): { hours: string; now: string | null; open: boolean } | null {
  if (!door) return null;
  const week = door.receivingHours ? hoursLine(door.receivingHours as SiteWeek, t) : null;
  const said = [week ? t('fleet.sites.receives', { hours: week }) : null, closedDaysLine(door.closedDays, t)].filter((x): x is string => Boolean(x));
  return said.length ? { hours: said.join(' · '), now: openNowLine(door.openNow, t), open: Boolean(door.openNow?.open) } : null;
}

/** …as a line of a card on the board of open loads: an icon, the hours, and open or closed now. */
export function DoorHoursRow({ door }: { door: DoorAtStop | undefined }) {
  const t = useT();
  const words = doorHoursWords(door, t);
  if (!words) return null;
  return (
    <p class="meta" data-door-hours>
      <Icon name="clock" size={21} class="meta__ic" />
      <span>
        {words.hours}
        {words.now ? (
          <>
            {' '}
            <Pill tone={words.open ? 'ok' : 'idle'}>{words.now}</Pill>
          </>
        ) : null}
      </span>
    </p>
  );
}

/** …and as a line of a load that is the driver's. */
export function DoorHours({ door }: { door: DoorAtStop | undefined }) {
  const t = useT();
  const words = doorHoursWords(door, t);
  if (!words) return null;
  return (
    <span class="load__meta" data-door-hours>
      {words.hours}
      {words.now ? (
        <>
          {' '}
          <Pill tone={words.open ? 'ok' : 'idle'}>{words.now}</Pill>
        </>
      ) : null}
    </span>
  );
}
