import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToString } from 'preact-render-to-string';
import { readerLocale, t } from '../i18n';
import { OutOfServiceNote, outOfServiceLine, outOfServiceSince } from './OutOfServiceNote';

/*
 * 2026-12-09 — ONE VEHICLE OUT OF SERVICE BY SEEBUYGET STAFF, AS ITS FLEET AND ITS DRIVER READ IT (w2-fleet 1): “Out of service —
 * SeeBuyGet staff”, since when, staff's words, and what still happens — in words and with its icon, never by its look alone;
 * never who of staff. Said wherever the vehicle is read: the Fleet app's vehicles and upkeep sheet, the Driver app's vehicles
 * and its shift.
 */
const AT = '2026-12-09T08:00:00.000Z';
const when = new Date(AT).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });
const order = { reason: 'Brakes failed the roadside check', at: AT };

describe('a vehicle out of service, as its fleet and its driver read it', () => {
  it('says “Out of service — SeeBuyGet staff”, since when, and staff’s words; the driver on a shift in it reads what they still do', () => {
    const html = renderToString(<OutOfServiceNote order={order} />);
    expect(html).toContain(t('vehicle.outOfService.title'));
    expect(html).toContain(t('vehicle.outOfService.detail', { when, reason: order.reason }));
    const onShift = renderToString(<OutOfServiceNote order={order} onShift />);
    expect(onShift).toContain(t('vehicle.outOfService.onShift', { when, reason: order.reason }));
    expect(onShift).not.toContain(t('vehicle.outOfService.detail', { when, reason: order.reason }));
    // Said with words and an icon, never by its look alone.
    expect(html).toMatch(/<svg/);
    expect(outOfServiceLine(order, t)).toBe(t('vehicle.outOfService.line', { when, reason: order.reason }));
    expect(outOfServiceSince(order, t)).toBe(t('vehicle.outOfService.since', { when }));
  });

  it('is drawn wherever the vehicle is read: the upkeep sheet, the Fleet app’s vehicles, the Driver app’s vehicles and its shift (read from their source)', () => {
    const read = (...p: string[]) => readFileSync(join('src', ...p), 'utf8');
    expect(read('shared', 'upkeep', 'VehicleCare.tsx')).toMatch(/\{care\.outOfService \? <OutOfServiceNote order=\{care\.outOfService\} \/> : null\}/);
    expect(read('apps', 'fleet', 'screens', 'VehiclesScreen.tsx')).toMatch(/\{v\.outOfService \? <span class=\{paperLineClass\('lapsed'\)\}>\{outOfServiceLine\(v\.outOfService, t\)\}<\/span> : null\}/);
    const home = read('apps', 'driver', 'screens', 'HomeScreen.tsx');
    // 2026-12-21 — the vehicles a driver chooses from are the start sheet's first step now.
    expect(read('apps', 'driver', 'screens', 'StartShiftSheet.tsx')).toMatch(/\{v\.outOfService \? <span class="row__s">\{outOfServiceSince\(v\.outOfService, t\)\}<\/span> : null\}/);
    expect(home).toMatch(/const shiftOrder = v\.outOfService \?\? state\.vehicles\.find\(\(r\) => r\.vehicleId === v\.vehicleId\)\?\.outOfService;/);
    expect(home).toMatch(/\{shiftOrder \? <OutOfServiceNote order=\{shiftOrder\} onShift \/> : null\}/);
  });
});
