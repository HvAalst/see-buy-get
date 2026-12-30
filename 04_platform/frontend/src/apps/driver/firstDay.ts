/**
 * 2026-12-30 — THE FIRST TIME SIGNED IN, KEPT UNTIL IT WAS SEEN: what comes after an office's invitation (the app on the phone, a practice
 * round — screens/FirstDaySheet.tsx). Kept on the phone and not in the page, because putting the app on the phone opens it anew.
 */
const KEY = 'sbg.driver.firstDay';

export function firstDayWaits(): boolean {
  try {
    return globalThis.localStorage?.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function setFirstDay(waits: boolean): void {
  try {
    if (waits) globalThis.localStorage?.setItem(KEY, '1');
    else globalThis.localStorage?.removeItem(KEY);
  } catch {
    /* storage blocked: it shows once, on this page */
  }
}
