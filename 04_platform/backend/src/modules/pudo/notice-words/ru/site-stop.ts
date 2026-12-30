import type { EN_SITE_STOP } from '../en/site-stop';

/** Русский — version 1 of en/site-stop.ts (2026-12-30), what a driver reads of it (driver-phrases.ts). Generated from translations/ru: edit there, not here. */
export const RU_SITE_STOP: Partial<Record<keyof typeof EN_SITE_STOP, string>> = {
  'refuse.breakdown.officeNamedAnother': 'Офис передал ваши грузы {name}: этот пропуск принадлежит {other}. Ничего не передавайте',
  'refuse.breakdown.noSuchOfficeHandOver': 'Офис в это время не сделал передачи при этой поломке',
};
