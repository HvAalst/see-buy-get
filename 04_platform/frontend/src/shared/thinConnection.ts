/**
 * 2026-12-21 — THE BROWSER SAYS THE CONNECTION IS THIN: data saving on, slower than 4G, or slower than 1.5 Mbit/s (the speed
 * mapOrWords.ts shows a map at unasked). Where it says nothing (Safari, Firefox), not thin. The map's Map/Simple switch is
 * offered only then (the owner: "the map and simple can be hidden when not necessary"). Its own module, with nothing to
 * import: every map reads it, and the front door's first download carries every map.
 */
export const THIN_BELOW_MBPS = 1.5;

export function thinConnection(c: { saveData?: boolean; effectiveType?: string; downlink?: number } | null | undefined): boolean {
  if (!c) return false;
  if (c.saveData) return true;
  if (c.effectiveType && c.effectiveType !== '4g') return true;
  return typeof c.downlink === 'number' && c.downlink < THIN_BELOW_MBPS;
}

/** Is the phone's connection thin now, as its browser says. */
export function thinNow(): boolean {
  if (typeof navigator === 'undefined') return false;
  return thinConnection((navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; downlink?: number } }).connection);
}
