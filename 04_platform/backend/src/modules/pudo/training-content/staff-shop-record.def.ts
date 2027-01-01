import type { TrainingModule } from '../training.types';
import { en } from './staff-shop-record.en';

/**
 * 2026-12-14 — STAFF, VETTING, DEEPER: THE JOINING REQUIREMENTS AND THE CRIMINAL RECORD. Required of whoever holds vetting, beside
 * `staff.vetting` (which alone opens vetting's screens). In English only, against the clock, like every staff module. Its source
 * is the code: AgentService.unmetRequirementsSaid and decideKyc (a shop's six requirements, its declared record), DriverService
 * .decideKyc and FleetMoveService.decideRideAlone (a driver's record, ticked by staff or by the driver's fleet), and the console's
 * "Joining the network" (QueuesScreen: ApprovalRowView, DriverApplicationRow). Ids are never renamed: records are kept under them.
 * The choices of a scene are read in the order written, so the best one moves.
 */
export const STAFF_SHOP_RECORD: TrainingModule = {
  def: {
    id: 'staff.shop-record',
    audience: 'staff',
    staffRole: 'vetting',
    // 2 (2026-12-15): a criminal record asked only where the country's law asks it, of shops, hubs and drivers apart (E5).
    // Asked again: what a row shows, and when a driver may be let in without a tick, changed.
    // 3 (2027-01-01): the papers are looked at in steps, each beside what they told us, and what is not the same takes two. Nobody is asked again.
    version: 3,
    asksAgainFrom: 2,
    minutes: 12,
    pages: [
      { id: 'six', icon: 'check', help: 'sign-up', picture: 'staff.shopKit' },
      { id: 'record', icon: 'scale' },
      { id: 'row', icon: 'search', picture: 'staff.letIn' },
      { id: 'blocked', icon: 'block' },
      { id: 'after', icon: 'camera', help: 'shop-papers' },
      { id: 'drivers', icon: 'truck', picture: 'staff.driverTick' },
      { id: 'ask', icon: 'person' },
      { id: 'tick', icon: 'lock' },
    ],
    scenes: [
      { id: 'declare', options: ['tick', 'note', 'own'], best: 'own' },
      { id: 'forgot', options: ['tick', 'own', 'refuse'], best: 'own' },
      { id: 'ask', options: ['check', 'carry', 'skip'], best: 'check' },
      { id: 'lapsed', options: ['year', 'past', 'refuse'], best: 'refuse' },
      { id: 'hours', options: ['refuse', 'wait', 'type'], best: 'refuse' },
      { id: 'colleague', options: ['tick', 'leave', 'refuse'], best: 'leave' },
    ],
    pool: [
      { id: 'six', options: ['float', 'slots', 'staff'], right: 'slots' },
      { id: 'hours', options: ['eight', 'twelve', 'ten'], right: 'ten' },
      { id: 'android', options: ['blocked', 'join', 'update'], right: 'blocked' },
      { id: 'who', options: ['staff', 'owner', 'paper'], right: 'owner' },
      { id: 'certificate', options: ['copy', 'nothing', 'tick'], right: 'tick' },
      { id: 'notdeclared', options: ['lets', 'asks', 'refused'], right: 'refused' },
      { id: 'idphoto', options: ['decide', 'year', 'never'], right: 'decide' },
      { id: 'kept', options: ['id', 'licence', 'all'], right: 'licence' },
      { id: 'bike', options: ['moto', 'van', 'bike'], right: 'bike' },
      { id: 'fleettick', options: ['box', 'nobox', 'paper'], right: 'nobox' },
      { id: 'askalways', options: ['no', 'fleet', 'yes'], right: 'yes' },
      { id: 'undo', options: ['no', 'yes', 'second'], right: 'no' },
      { id: 'two', options: ['second', 'admin', 'one'], right: 'one' },
      { id: 'othername', options: ['alone', 'two', 'change'], right: 'two' },
      { id: 'counter', options: ['queue', 'nowhere', 'papers'], right: 'nowhere' },
    ],
    draw: 10,
    passPercent: 80,
    secondsEach: 60,
    langs: ['en'],
  },
  words: { en },
};
