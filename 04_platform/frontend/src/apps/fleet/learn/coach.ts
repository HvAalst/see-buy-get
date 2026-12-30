import { formatDate, type Translate } from '../../../shared/i18n';
import { mountCoach, type PracticeStep } from '../../../shared/learn/PracticeCoach';
import type { PracticeCall, PracticeRun } from '../../../shared/learn/practice-boot';
import { PRACTICE_FLEET } from './boot';
import { DRIVER_CARD, DRIVER_NEW, LOAD_CODE, PLATE_DUE, PLATE_ON, STILL_CASE, VEHICLE_DUE, driverName, fleetDates } from './world';

/**
 * 2026-12-15 — THE STEPS OF THE FLEET APP'S PRACTICE ROUND, said on the strip over the real screens (shared/learn/
 * PracticeCoach.tsx), following what "Running the fleet office" teaches: a vehicle standing still, a paper's date, a renewed
 * licence card read by the office itself, a new driver invited to the Driver app, a vehicle chosen for a shift, the 13-hour limit, a load put on a driver, and where the
 * money is. A step is done once the app itself asked the example server what the step is about; reading, by the reader's tap.
 */

const OFFICE = `/v1/sbg/fleet/managers/${PRACTICE_FLEET}`;
const asked = (calls: readonly PracticeCall[], method: string, path: string): boolean => calls.some((c) => c.method === method && !c.refused && decodeURIComponent(c.path) === path);
/** A day as the server writes it, said as the reader's language says a date. */
const day = (d: string) => formatDate(`${d}T12:00:00Z`);

/** "Running the fleet office: drivers, vehicles and papers". */
export function managerSteps(now = Date.now()): PracticeStep[] {
  const dates = fleetDates(now);
  return [
    { id: 'still', say: (t: Translate) => t('fleet.practice.still', { call: t('common.hub.call', { name: driverName('A') }), dash: t('fleet.nav.dash'), card: t('fleet.still.title'), plate: PLATE_ON, well: t('fleet.still.outcome.all_well') }), done: (calls) => asked(calls, 'POST', `${OFFICE}/standstill/${STILL_CASE}/answer`) },
    { id: 'papers', say: (t: Translate) => t('fleet.practice.papers', { dash: t('fleet.nav.dash'), tab: t('fleet.nav.vehicles'), plate: PLATE_DUE, papers: t('fleet.papers.cardTitle'), date: day(dates.insurance) }), done: (calls) => asked(calls, 'POST', `/v1/sbg/vehicles/${VEHICLE_DUE}/documents`) },
    { id: 'card', say: (t: Translate) => t('fleet.practice.card', { tab: t('fleet.nav.drivers'), name: driverName('B'), read: t('fleet.card.readBtn'), record: t('fleet.card.record') }), done: (calls) => asked(calls, 'POST', `/v1/sbg/fleet/drivers/${DRIVER_CARD}/licence`) },
    { id: 'cardWhy', say: (t: Translate) => t('fleet.practice.cardWhy', { theirs: day(dates.theirs), card: day(dates.card) }) },
    { id: 'invite', say: (t: Translate) => t('fleet.practice.invite', { tab: t('fleet.nav.drivers'), name: driverName('E'), invite: t('fleet.invite.btn') }), done: (calls) => asked(calls, 'POST', `/v1/sbg/fleet/drivers/${DRIVER_NEW}/invite`) },
    { id: 'shift', say: (t: Translate) => t('fleet.practice.shift', { tab: t('fleet.nav.sessions'), name: driverName('B'), plate: PLATE_DUE, couple: t('fleet.sessions.coupleCta') }), done: (calls) => calls.some((c) => c.method === 'POST' && /^\/v1\/sbg\/fleet\/drivers\/[^/]+\/vehicle-for-today$/.test(decodeURIComponent(c.path))) },
    { id: 'tired', say: (t: Translate) => t('fleet.practice.tired', { name: driverName('C'), dash: t('fleet.nav.dash'), tab: t('fleet.nav.sessions') }) },
    { id: 'dispatch', say: (t: Translate) => t('fleet.practice.dispatch', { dash: t('fleet.nav.dash'), card: t('fleet.dispatch.cardTitle'), put: t('fleet.dispatch.put', { name: driverName('A') }), code: LOAD_CODE }), done: (calls) => asked(calls, 'POST', `${OFFICE}/dispatch`) },
    { id: 'money', say: (t: Translate) => t('fleet.practice.money', { dash: t('fleet.nav.dash'), card: t('fleet.earn.cardTitle') }), done: (calls) => asked(calls, 'GET', `${OFFICE}/earnings/summary`) },
    { id: 'moneyRead', say: (t: Translate) => t('fleet.practice.moneyRead') },
  ];
}

const STEPS: Record<string, () => PracticeStep[]> = { manager: () => managerSteps() };

/** Put the strip for this round's lesson over the app. */
export function startCoach(run: PracticeRun): void {
  const steps = STEPS[run.lesson];
  if (steps) mountCoach(run, steps());
}
