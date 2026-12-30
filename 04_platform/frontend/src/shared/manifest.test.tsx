import { fiscalFigures } from './fiscal-codes';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from './i18n';
import { ManifestBody, ManifestSheet, type ManifestView } from './ui/ManifestSheet';

/*
 * 2026-11-24 — THE MASTER MANIFEST, READ (the owner's brief, feature 3): plates and driver, what wants a look first, totals,
 * each thing aboard with its codes, and the crossings.
 */
const m: ManifestView = {
  manifestId: 'man_veh_1_20261124060000',
  vehicleId: 'veh_1',
  truckPlate: 'NL-12-AB',
  trailerPlate: 'WT-99-ZZ',
  driverDid: 'did:drv',
  driverName: 'Piet',
  shiftStartedAt: '2026-11-24T06:00:00.000Z',
  items: [
    { kind: 'freight', ref: 'frt_1', label: 'FRT-1', state: 'aboard', from: 'Bucharest yard', to: 'Venlo depot', weightKg: 800, declaredValue: { amount: 3000, currency: 'EUR' }, valueRon: 15000, fiscalCodes: [{ country: 'RO', kind: 'UIT', code: 'RO1234567890', validThrough: '2026-11-24', status: 'expiring_soon', expiresAt: '2026-11-24T21:59:59.999Z' }], flags: ['over_500kg', 'over_ron_10000', 'code_expiring'] },
    { kind: 'bag', ref: 'BAG-7', label: 'BAG-7', state: 'to_collect', from: 'Grachten Winkel', to: 'Sofia Central Hub', weightKg: 12.3, parcels: 3, flags: [] },
  ],
  totalWeightKg: 812.3,
  totalValue: [{ amount: 3000, currency: 'EUR' }],
  totalValueRon: 15000,
  flagged: 1,
  crossings: [{ freightCode: 'FRT-1', kind: 'at_border', post: 'Nădlac', at: '2026-11-24T10:00:00.000Z' }],
  at: '2026-11-24T12:00:00.000Z',
};

describe('the master manifest, read', () => {
  it('says the plates with the trailer, the driver, the totals and the value', () => {
    const html = renderToString(<ManifestBody m={m} />);
    expect(html).toContain(t('common.aboard.platesWithTrailer', { truck: 'NL-12-AB', trailer: 'WT-99-ZZ' }));
    expect(html).toContain('Piet');
    // 2026-12-30 — what is still to collect is not aboard: said apart.
    expect(html).toContain(t('common.aboard.nowAboard', { count: 1, kg: '800' }));
    expect(html).toContain(t('common.aboard.nowCollect', { count: 1, kg: '12.3' }));
    expect(html).toContain(t('common.aboard.parcels', { count: 3 }));
    expect(html).toContain('EUR');
    // A server that does not say the room yet: no figure, and no bar of nothing.
    expect(html).not.toContain('room__bar');
  });

  /* 2026-12-30 — THE ROOM LEFT (the owner: "It should carry atleast what is aboard and the remaining empty space"). */
  const room = { capacityKg: 3000, aboardKg: 800, toCollectKg: 12.3, freeKg: 2187.7 };
  const withRoom = (over: Partial<NonNullable<ManifestView['room']>> = {}) => renderToString(<ManifestBody m={{ ...m, room: { ...room, ...over } }} />);

  it('says the room left first, what it may carry, and draws it with a pattern for each part beside its words', () => {
    const html = withRoom();
    expect(html).toContain(t('common.aboard.free', { kg: '2,187.7' }));
    expect(html).toContain(t('common.aboard.mayCarry', { kg: '3,000' }));
    expect(html.indexOf('room__free')).toBeLessThan(html.indexOf('room__key'));
    expect(html).toContain('<div class="room__bar" aria-hidden="true">');
    // The same mark in the bar and before its words.
    expect(html.match(/class="room__in"/g)).toHaveLength(2);
    expect(html.match(/class="room__ahead"/g)).toHaveLength(2);
    expect(html).not.toContain('room__kept');
    expect(html).not.toContain('m³');
  });

  it('full, over what it may carry, and room kept for parcels taken on ahead: each in words', () => {
    expect(withRoom({ freeKg: 0 })).toContain(t('common.aboard.full'));
    const over = withRoom({ capacityKg: 700, freeKg: 0, overKg: 112.3 });
    expect(over).toContain(t('common.aboard.over', { kg: '112.3' }));
    expect(over).not.toContain(t('common.aboard.full'));
    // The bar holds everything aboard, however much too much it is.
    const widths = [...over.matchAll(/width:([\d.]+)%/g)].map((x) => Number(x[1]));
    expect(widths.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(100.01);
    expect(withRoom({ promisedKg: 100, freeKg: 2087.7 })).toContain(t('common.aboard.promised', { kg: '100' }));
  });

  it('the places for bags, and its load space: free of it only where everything said its volume', () => {
    expect(withRoom({ bagPlaces: 12, freeBagPlaces: 11 })).toContain(t('common.aboard.bagPlaces', { free: 11, places: 12 }));
    expect(withRoom({ spaceM3: 20, freeM3: 14.5 })).toContain(t('common.aboard.space', { free: '14.5', space: '20' }));
    const unknown = withRoom({ spaceM3: 20, noVolume: 2 });
    expect(unknown).toContain(t('common.aboard.spaceUnknown', { space: '20', count: 2 }));
  });

  it('puts what wants a look first, each flag in words, then every thing aboard with its codes', () => {
    const html = renderToString(<ManifestBody m={m} />);
    expect(html).toContain(t('common.aboard.flag.over500kg', fiscalFigures()));
    expect(html).toContain(t('common.aboard.flag.codeExpiring'));
    expect(html.indexOf(t('common.aboard.flag.over500kg', fiscalFigures()))).toBeLessThan(html.indexOf('Grachten Winkel'));
    expect(html).toContain('RO1234567890');
    expect(html).toContain(t('common.aboard.toCollect'));
  });

  it('lists the crossings its loads passed', () => {
    expect(renderToString(<ManifestBody m={m} />)).toContain('Nădlac');
    expect(renderToString(<ManifestBody m={{ ...m, crossings: [] }} />)).not.toContain(t('common.aboard.crossings'));
  });

  it('nothing aboard: says so', () => {
    expect(renderToString(<ManifestBody m={{ ...m, items: [], flagged: 0, totalValue: [], crossings: [] }} />)).toContain(t('common.aboard.none'));
  });

  it('closed, the sheet shows nothing and fetches nothing', () => {
    let asked = 0;
    const fetch = async () => (asked++, { data: m });
    expect(renderToString(<ManifestSheet open={false} onClose={() => undefined} fetchManifest={fetch} fetchCsv={fetch} />)).not.toContain('NL-12-AB');
    expect(asked).toBe(0);
  });
});
