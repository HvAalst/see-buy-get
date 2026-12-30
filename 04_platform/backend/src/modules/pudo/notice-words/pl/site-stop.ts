import type { EN_SITE_STOP } from '../en/site-stop';

/** Polski — version 1 of en/site-stop.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/pl: edit there, not here. */
export const PL_SITE_STOP: Partial<Record<keyof typeof EN_SITE_STOP, string>> = {
  'refuse.breakdown.officeNamedAnother': 'Biuro przekazało twoje ładunki kierowcy {name}: ten identyfikator należy do kierowcy {other}. Nic nie przekazuj.',
  'refuse.breakdown.noSuchOfficeHandOver': 'Biuro nie dokonało przekazania o tym czasie w tej awarii',
};
