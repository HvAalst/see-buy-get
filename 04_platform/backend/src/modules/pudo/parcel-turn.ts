import type { Parcel } from './pudo.types';

/** Whole minutes from one moment to another, never fewer than none. */
export const minutesBetween = (from: number, to: number): number => Math.max(0, Math.round((to - from) / 60_000));

/**
 * 2026-12-27 — WHEN A PARCEL WAS READY where it is collected, and when it was collected, by its chain of custody: the shop it goes to took it
 * over from whoever brought it, else (at its door, from a driver's own hands) its receiver did. NaN where it did not come to that. One
 * its sender brought to the very shop it is collected from was brought by nobody: it made no trip.
 */
export function turnOf(p: Pick<Parcel, 'custody' | 'destAgentDid'>): { ready: number; collected: number } {
  const legs = p.custody ?? [];
  const at = (i: number): number => Date.parse(legs[i]?.from ?? '');
  const i = legs.findIndex((l, n) => n > 0 && l.holderKind === 'shop' && l.holderId === p.destAgentDid && legs[n - 1].holderKind !== 'sender');
  if (i > 0) return { ready: at(i), collected: legs[i + 1]?.holderKind === 'receiver' ? at(i + 1) : NaN };
  const last = legs.length - 1;
  return { ready: legs[last]?.holderKind === 'receiver' && legs[last - 1]?.holderKind === 'driver' ? at(last) : NaN, collected: NaN };
}
