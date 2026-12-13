import { qrMatrix, qrPath } from '../../shared/qr';
import type { MessageKey, Translate } from '../../shared/i18n';

/*
 * 2026-12-13 — BUS DRIVERS ON THE ROUTES (the counter reviewed by common practice, round C; backend CorridorService). A bus driver
 * with no app is handed parcels at a counter on their card: its badge and six-digit code typed, or its QR code scanned — never
 * the badge alone. Staff add them to a route's list here, print their card, and give a new one when it is lost or its code seen.
 */
export interface BusDriverRow {
  driverDid: string;
  badgeId: string;
  name: string;
  corridorId: string;
  vehicleType: 'bus' | 'truck';
  capacityKg: number;
  cardCode?: string;
  cardQr?: string;
  cardIssuedAt?: string;
  cardHistory?: Array<{ at: string; by?: string; why: string }>;
}

export interface BusDriverForm {
  name: string;
  corridorId: string;
}

export const EMPTY_BUS_DRIVER_FORM: BusDriverForm = { name: '', corridorId: '' };

/** What still stops the driver being added, said before the server has to say it. */
export function busDriverBlocker(form: BusDriverForm): MessageKey | null {
  if (!form.name.trim()) return 'tower.busDrivers.needName';
  if (!form.corridorId) return 'tower.busDrivers.needRoute';
  return null;
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

/**
 * The card to print, as a page of its own: credit-card size, the QR code a counter scans, the driver's name and route, the
 * badge, and the code a counter types after it. Black on white, as every printed code of ours. Null for a card not given yet.
 */
export function busCardHtml(driver: BusDriverRow, route: string, t: Translate): string | null {
  if (!driver.cardQr || !driver.cardCode) return null;
  const matrix = qrMatrix(driver.cardQr, { ecc: 'Q' });
  const span = matrix.length + 8;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="36mm" height="36mm" viewBox="0 0 ${span} ${span}" shape-rendering="crispEdges" role="img" aria-label="${esc(t('tower.busDrivers.cardQrLabel', { badge: driver.badgeId }))}"><rect width="${span}" height="${span}" fill="#fff"/><g transform="translate(4 4)"><path d="${qrPath(matrix)}" fill="#000"/></g></svg>`;
  return [
    '<!doctype html><html><head><meta charset="utf-8">',
    `<title>${esc(t('tower.busDrivers.cardTitle', { name: driver.name }))}</title>`,
    '<style>body{font-family:system-ui,sans-serif;margin:16px;color:#000;background:#fff}.card{width:85.6mm;height:54mm;border:1px solid #000;border-radius:3mm;padding:3mm;box-sizing:border-box;display:flex;gap:3mm;align-items:center}.k{font-size:8pt}.n{font-size:12pt;font-weight:700;margin:1mm 0}.b{font:10pt monospace}.c{font:700 15pt monospace;letter-spacing:1.5px}.hint{margin-top:8mm;font-size:10pt;max-width:120mm}@media print{.hint{display:none}}</style>',
    '</head><body><div class="card">',
    svg,
    '<div>',
    `<div class="k">SeeBuyGet · ${esc(t('tower.busDrivers.cardKind'))}</div>`,
    `<div class="n">${esc(driver.name)}</div>`,
    `<div class="k">${esc(route)}</div>`,
    `<div class="b">${esc(driver.badgeId)}</div>`,
    `<div class="k">${esc(t('tower.busDrivers.cardCodeLabel'))}</div>`,
    `<div class="c">${esc(driver.cardCode)}</div>`,
    '</div></div>',
    `<p class="hint">${esc(t('tower.busDrivers.cardPrintHint'))}</p>`,
    '</body></html>',
  ].join('');
}
