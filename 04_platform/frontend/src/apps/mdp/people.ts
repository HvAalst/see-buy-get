import type { Translate } from '../../shared/i18n';
import type { StaffAtCounter } from '../agent/staff';
import type { HubRoleWords } from '../agent/screens/PeopleSheet';

/*
 * 2026-12-08 — A HUB'S PEOPLE (hub plan part 7; the owner answered D6, D7 and D8 "a"; backend hub-people.ts). The OWNER — the hub's
 * own sign-in — does everything. A SUPERVISOR works the "Needs attention" list, sets the cut-off times and adds and takes out the
 * clerks. A CLERK receives, sorts and loads. The screens show each only what their role does; the server asks again at every door.
 */

export type FloorHand = 'owner' | 'supervisor' | 'clerk';

/** Who is signed in on this phone, for what they are shown: the hub's own sign-in, or one of its people in their role. */
export function handOnFloor(staff: Pick<StaffAtCounter, 'role'> | null | undefined): FloorHand {
  if (!staff) return 'owner';
  return staff.role === 'supervisor' ? 'supervisor' : 'clerk';
}

/** The owner and its supervisors set the cut-off times and add and take out people; a clerk reads them. */
export function runsTheFloor(staff: Pick<StaffAtCounter, 'role'> | null | undefined): boolean {
  return handOnFloor(staff) !== 'clerk';
}

/** One person's parcels received, sorted and loaded on a day (GET mdps/:id/people-counts). */
export interface PersonCounts {
  name: string;
  owner?: boolean;
  you?: boolean;
  role?: 'supervisor' | 'clerk';
  received: number;
  sorted: number;
  loaded: number;
  hours?: Array<{ hour: number; received: number; sorted: number; loaded: number }>;
  bays?: Array<{ bay: string; sorted: number; loaded: number }>;
}

export interface PeopleCountsView {
  mdpId: string;
  level: 'thin' | 'standard' | 'sort_centre';
  day: string;
  clock: string;
  detail: 'day' | 'hour' | 'bay';
  onlyYours: boolean;
  people: PersonCounts[];
}

/** Who a line of counts is: the hub's own sign-in said as its owner, a person by name with their role. */
export function countsWho(p: Pick<PersonCounts, 'name' | 'owner' | 'role'>, t: Translate): string {
  if (p.owner) return t('mdp.counts.owner');
  return p.role === 'supervisor' ? t('mdp.counts.whoSupervisor', { name: p.name }) : p.name;
}

/** The roles in the Hub app's words, handed to the shared people sheet (which the Shop app bundles too, and so looks none up). */
export function hubRoleWords(t: Translate): HubRoleWords {
  return {
    supervisor: t('mdp.people.role.supervisor'),
    clerk: t('mdp.people.role.clerk'),
    label: t('mdp.people.roleLabel'),
    supervisorDetail: t('mdp.people.roleSupervisorDetail'),
    clerkDetail: t('mdp.people.roleClerkDetail'),
    makeSupervisor: t('mdp.people.makeSupervisor'),
    makeClerk: t('mdp.people.makeClerk'),
    // 2026-12-15 — its owner lets a supervisor read what the hub earned and was paid, one by one (E9).
    seesEarnings: t('mdp.people.seesEarnings'),
    letSeeEarnings: t('mdp.people.letSeeEarnings'),
    stopSeeEarnings: t('mdp.people.stopSeeEarnings'),
  };
}

/** A person's three counts, in words. */
export function countsLine(c: { received: number; sorted: number; loaded: number }, t: Translate): string {
  return t('mdp.counts.line', { received: c.received, sorted: c.sorted, loaded: c.loaded });
}

/** An hour of the day on the hub's clock, as its own span: "09:00–10:00". */
export function hourSpan(hour: number): string {
  const two = (n: number) => String(n % 24).padStart(2, '0');
  return `${two(hour)}:00–${two(hour + 1)}:00`;
}

/** A day before or after another, both written year-month-day. */
export function dayMoved(day: string, by: number): string {
  const at = Date.parse(`${day}T12:00:00Z`);
  return new Date(at + by * 86_400_000).toISOString().slice(0, 10);
}
