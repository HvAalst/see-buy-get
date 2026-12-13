import { describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { qrMatrix, qrPath } from '../../shared/qr';
import { EMPTY_BUS_DRIVER_FORM, busCardHtml, busDriverBlocker, type BusDriverRow } from './busDrivers';

/*
 * 2026-12-13 — the bus driver's card the console prints (the counter reviewed by common practice, round C). A counter hands parcels
 * to a bus driver on this card: the QR code scanned, or the badge and the code under it typed. The card must carry both, readable.
 */
const driver = (over: Partial<BusDriverRow> = {}): BusDriverRow => ({
  driverDid: 'did:glos:bus-1a2b3c',
  badgeId: 'BADGE-4F2A9C1D',
  name: 'Juma <Odhiambo>',
  corridorId: 'cor_1',
  vehicleType: 'bus',
  capacityKg: 800,
  cardCode: '482913',
  cardQr: 'BADGE-4F2A9C1D-482913:7kq2m9xw4p',
  cardIssuedAt: '2026-12-13T09:00:00.000Z',
  ...over,
});

describe("a bus driver's card, as the console prints it", () => {
  it('carries the badge, the code typed after it, and a QR code of the whole card', () => {
    const html = busCardHtml(driver(), 'Nairobi – Nakuru', t)!;
    expect(html).toContain('BADGE-4F2A9C1D');
    expect(html).toContain('482913');
    expect(html).toContain('Nairobi – Nakuru');
    // The QR code is of what a counter scans (badge, code and the secret after them), not the badge alone.
    expect(html).toContain(qrPath(qrMatrix('BADGE-4F2A9C1D-482913:7kq2m9xw4p', { ecc: 'Q' })));
    expect(html).not.toContain(qrPath(qrMatrix('BADGE-4F2A9C1D', { ecc: 'Q' })));
    // Said in words, never a key.
    expect(html).not.toContain('tower.busDrivers');
    expect(html).toContain(t('tower.busDrivers.cardCodeLabel'));
  });

  it("writes the driver's name as text, never as markup", () => {
    const html = busCardHtml(driver(), 'Route <b>', t)!;
    expect(html).toContain('Juma &lt;Odhiambo&gt;');
    expect(html).not.toContain('<Odhiambo>');
    expect(html).toContain('Route &lt;b&gt;');
  });

  it('prints nothing for a card not given yet', () => {
    expect(busCardHtml(driver({ cardQr: undefined }), 'r', t)).toBeNull();
    expect(busCardHtml(driver({ cardCode: undefined }), 'r', t)).toBeNull();
  });
});

describe('adding a bus driver to a route', () => {
  it('asks the name first, then the route, and nothing more', () => {
    expect(busDriverBlocker(EMPTY_BUS_DRIVER_FORM)).toBe('tower.busDrivers.needName');
    expect(busDriverBlocker({ name: '   ', corridorId: 'cor_1' })).toBe('tower.busDrivers.needName');
    expect(busDriverBlocker({ name: 'Juma', corridorId: '' })).toBe('tower.busDrivers.needRoute');
    expect(busDriverBlocker({ name: 'Juma', corridorId: 'cor_1' })).toBeNull();
  });
});
