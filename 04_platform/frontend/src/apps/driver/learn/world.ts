import { t } from '../../../shared/i18n';
export { wordsFirst } from '../../../shared/learn/practice-words';
import type { PracticeAnswer, PracticeCall, PracticeLesson } from '../../../shared/learn/practice-boot';
import { exampleAt, exampleDay, practiceCountry, practiceCurrency } from '../../../shared/learn/practice-examples';
import { PRACTICE_DRIVER } from './boot';

/**
 * 2026-12-30 — THE EXAMPLE WORLD OF THE DRIVER APP'S PRACTICE ROUND: a driver of an example fleet, one truck on their list, and one load their
 * office put on them. It answers the real Driver app (shared/learn/practice-boot.ts puts it in the server's place), so each answer has the
 * shape the server's own has: the shift starts with any five digits, the load is collected and handed over with the app's own checks and
 * photographs, and the shift ends. Nothing here is kept beyond the page, and nothing is sent anywhere — a photograph neither.
 *
 * The examples are in the money and the country the address says; no name of anybody is in them.
 */
export const VEHICLE = 'veh_practice_d';
export const PLATE = 'EX 204D';
export const LOAD = 'frt_practice_d';
export const LOAD_CODE = 'EX-LD-4';

const refuse = (status: number, code: string, detail: string): PracticeAnswer => ({ refuse: { status, code, detail } });

export function driverWorld(asked: URLSearchParams, opened = Date.now()): PracticeLesson['answer'] {
  const country = practiceCountry(asked);
  const currency = practiceCurrency(asked);
  const mine = `/v1/sbg/fleet/drivers/${PRACTICE_DRIVER}`;
  let onShift = false;
  let startedAt = '';
  let load: 'claimed' | 'in_transit' | 'delivered' = 'claimed';

  const driver = () => ({
    driverId: 'practice',
    did: PRACTICE_DRIVER,
    displayName: t('driver.practice.world.driver'),
    badgeId: 'DRV-TRYD',
    status: 'ACTIVE',
    managerDid: 'did:sbg:fleet:practice',
    fleetName: t('driver.practice.world.fleet'),
    workCountry: country,
    licence: { classes: ['truck'], number: 'EX-LIC-4', expiresAt: exampleDay(600, opened) },
    papers: [{ kind: 'licence', state: 'ok', expiresAt: exampleDay(600, opened), daysLeft: 600 }],
    offRoad: [],
  });
  const vehicle = () => ({ vehicleId: VEHICLE, qr: `sbg:vehicle:${VEHICLE}`, plate: PLATE, vehicleClass: 'truck', capacityKg: 5000, pricePerKm: 1, maxParcelKg: 30, allowsFragile: true, coldChain: false, carriesBulk: false, verified: true, energy: 'diesel', equipment: ['MAN'] });
  const claims = () =>
    onShift && load !== 'delivered'
      ? [
          {
            kind: 'freight',
            ref: LOAD,
            code: LOAD_CODE,
            pickupLabel: load === 'claimed' ? t('driver.practice.world.from') : 'on board',
            destLabel: t('driver.practice.world.to'),
            weightKg: 400,
            packages: 1,
            status: load,
            // No price: what a load pays their fleet is not what a driver is paid, and an example must not promise it.
            assignedBy: { at: exampleAt(-30, opened) },
            forName: t('driver.practice.world.receiver'),
            loadChecklist: [
              { key: 'secured', label: t('driver.practice.world.check.secured') },
              { key: 'doors', label: t('driver.practice.world.check.doors') },
            ],
            unloadChecklist: [
              { key: 'place', label: t('driver.practice.world.check.place') },
              { key: 'whole', label: t('driver.practice.world.check.whole') },
            ],
          },
        ]
      : [];
  const session = () => ({
    active: onShift,
    currency,
    ...(onShift ? { startedAt, vehicle: vehicle(), assignment: { work: null }, hours: { onDuty: 0, limit: 13, over: false, restHours: 9 } } : {}),
  });

  return (call: PracticeCall): PracticeAnswer | null => {
    const path = decodeURIComponent(call.path);
    const { method } = call;
    const body = (call.body ?? {}) as Record<string, unknown>;

    if (method === 'GET') {
      if (path === mine) return { data: driver() };
      if (path === `${mine}/session`) return { data: session() };
      if (path === `${mine}/vehicles`) return { data: { vehicles: [{ vehicleId: VEHICLE, plate: PLATE, vehicleClass: 'truck', capacityKg: 5000, verified: true, busy: false }] } };
      if (path === `${mine}/claims`) return { data: { claims: claims(), remainingCapacityKg: load === 'in_transit' ? 4600 : 5000, remainingTotes: 40, loose: [] } };
      if (path === `${mine}/legs`) return { data: { legs: [] } };
      if (path === `${mine}/trips`) return { data: [] };
      if (path === `${mine}/roster`) return { data: { days: [] } };
      if (path === `${mine}/departures`) return { data: { items: [] } };
      if (path === `${mine}/jobs`) return { data: { items: [], total: 0 } };
      if (path === `${mine}/offers` || path === `/v1/sbg/drivers/${PRACTICE_DRIVER}/fleet-offers`) return { data: [] };
      return null;
    }

    if (method === 'POST') {
      if (path === '/v1/sbg/media') return { status: 201, data: { mediaId: 'practice-photo' } };
      if (path === `${mine}/ping` || path === `${mine}/locate`) return { data: { ok: true } };
      if (path === `${mine}/start-session`) {
        if (!/^\d{5}$/.test(String(body.pin ?? ''))) return refuse(400, 'PIN_WRONG', t('driver.practice.world.fiveDigits'));
        if (body.vehicleId !== VEHICLE) return refuse(409, 'INVALID_STATE', t('driver.practice.world.thisVehicle', { plate: PLATE }));
        onShift = true;
        startedAt = new Date().toISOString();
        return { status: 201, data: session() };
      }
      if (path === `/v1/sbg/dispatch/freight/${LOAD}/pickup` && load === 'claimed') {
        load = 'in_transit';
        return { data: { id: LOAD, status: load } };
      }
      if (path === `/v1/sbg/dispatch/freight/${LOAD}/deliver` && load === 'in_transit') {
        load = 'delivered';
        return { data: { id: LOAD, status: load } };
      }
      if (path === `${mine}/end-session`) {
        // The load aboard goes to its door first: that is the day being practised.
        if (load !== 'delivered') return refuse(409, 'INVALID_STATE', t('driver.practice.world.loadFirst', { code: LOAD_CODE }));
        onShift = false;
        return { data: { ended: true } };
      }
    }
    return null;
  };
}

/** A round as the practice machinery needs it. */
export function driverLesson(_lesson: string, asked: URLSearchParams): PracticeLesson {
  return { answer: driverWorld(asked), notPart: () => t('learn.practice.notPart') };
}
