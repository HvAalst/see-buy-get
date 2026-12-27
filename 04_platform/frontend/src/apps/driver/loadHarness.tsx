import { renderToString } from 'preact-render-to-string';
import { LoadRow, LoadSheet, type LoadActs } from './screens/MyLoad';
import type { DriverActions, DriverState } from './useDriverApp';
import type { Claimable } from './types';

/*
 * 2026-12-27 — A LOAD AS MY LOADS SHOWS IT, for the tests: its line in the list, and its sheet as a tap on the line opens it (MyLoad.tsx).
 * Only tests import this. It is not part of any app.
 */
const nothing = () => undefined;
export const NO_ACTS: LoadActs = { take: nothing, gate: nothing, temp: nothing, passage: nothing, broken: nothing, authority: nothing, paid: nothing, tamper: nothing, readSeal: nothing, reportBag: nothing, showTag: nothing, shop: nothing };

/** What a driver's screen knows beside the load itself, where a test says no other. */
export const stateWith = (over: Record<string, unknown> = {}): DriverState =>
  ({ vehicle: { vehicleClass: 'truck', capacityKg: 9000, plate: 'KDC 123C' }, driver: { badgeId: 'B-1' }, remaining: 8100, claims: [], departures: [], held: {}, coming: {}, said: {}, loose: [], session: { currency: 'KES' }, busy: null, error: null, ...over }) as unknown as DriverState;

/** Its line in the list. */
export const lineOf = (claim: Claimable, over: Record<string, unknown> = {}): string => renderToString(<LoadRow claim={claim} state={stateWith(over)} onOpen={nothing} />);

/** Its sheet, opened. */
export const sheetOf = (claim: Claimable, over: Record<string, unknown> = {}): string =>
  renderToString(<LoadSheet claim={claim} state={stateWith(over)} actions={{} as DriverActions} hasBadge acts={NO_ACTS} onClose={nothing} />);
