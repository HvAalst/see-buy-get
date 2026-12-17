// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../shared/i18n';
import { resetLaunchForTests } from '../../shared/launch';
import { tap } from '../../shared/taps';
import './english';
import { SHOP_A, SHOP_B, SHOP_C, runSendApp, standInDoors, standInServer, wizardDoors } from './hookHarness';
import { hoursNowLine } from './logic';
import { clockTime, weekDayName } from '../../shared/shopWeek';
import { SendScreen } from './screens/SendScreen';

/*
 * 2026-12-17 — A SHOP CLOSED BY ITS HOURS IS STILL PICKED (the coordinator's correction). A sender at 21:00 chooses the shop they
 * drop off at tomorrow: being outside its hours is not "not taking parcels". The picker offers a shop by its switch ("close for
 * now") and its planned days, as before, and SAYS its hours beside: "Open now", or "Closed now, opens at 08:00" on its own clock.
 */
const DIMS = { l: '30', w: '20', h: '10', kg: '2.5' };
let app: Awaited<ReturnType<typeof runSendApp>> | null = null;
let host: HTMLElement;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetLaunchForTests();
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  await app?.stop();
  app = null;
  history.replaceState(null, '', '/');
});

describe('a shop’s hours, as the picker says them', () => {
  it('open now; closed now and when it opens, today or on a weekday; nothing where its switch is off or the reply is older', () => {
    expect(hoursNowLine({ openState: 'open', openNow: true }, t)).toBe(t('send.point.openNow'));
    expect(hoursNowLine({ openState: 'open', openNow: false, opensAt: { day: 'thu', at: '08:00', today: true } }, t, 'en-GB')).toBe('Closed now, opens at 08:00');
    expect(hoursNowLine({ openState: 'open', openNow: false, opensAt: { day: 'fri', at: '07:30', today: false } }, t, 'en-GB')).toBe('Closed now, opens Friday at 07:30');
    // 2026-12-17 — the time as the reader's locale writes one: twelve hours where it does.
    expect(hoursNowLine({ openState: 'open', openNow: false, opensAt: { day: 'fri', at: '17:30', today: false } }, t, 'en-US')).toMatch(/^Closed now, opens Friday at 5:30\sPM$/);
    expect(hoursNowLine({ openState: 'open', openNow: false }, t)).toBe(t('send.point.closedNow'));
    expect(hoursNowLine({ openState: 'closed', openNow: false }, t)).toBeNull();
    expect(hoursNowLine({ openState: 'open' }, t)).toBeNull();
  });

  it('a weekday in the reader’s language, Sunday first', () => {
    // 2026-12-17 — one weekday name for every app (shared/shopWeek.ts weekDayName).
    expect(['sun', 'mon', 'sat'].map((d) => weekDayName(d, 'en'))).toEqual(['Sunday', 'Monday', 'Saturday']);
    expect(weekDayName('fri', 'nl')).toBe('vrijdag');
    expect(weekDayName('someday', 'en')).toBe('someday');
  });
});

describe('the Send app’s shop picker', () => {
  it('offers a shop closed by its hours, says when it opens, and lets the sender pick it; a shop switched off stays unpickable', async () => {
    const points = [
      { ...SHOP_A, openNow: false, opensAt: { day: 'fri', at: '08:00', today: false } },
      { ...SHOP_B, openNow: true },
      { ...SHOP_C, openState: 'closed', openNow: false },
    ];
    app = await runSendApp(standInServer(), standInDoors(wizardDoors({ 'GET /v1/sbg/network/points': { data: points } })));
    await app.act((a) => a.setDims(DIMS));
    await app.act((a) => a.submitParcel());
    await app.act((a) => a.loadPoints());
    expect(app.state.step).toBe('from');
    await act(async () => render(<SendScreen state={app!.state} actions={app!.actions} />, host));
    const row = (name: string) => [...host.querySelectorAll<HTMLButtonElement>('.rows button.row')].find((b) => b.querySelector('.row__t')?.textContent === name)!;
    expect(row(SHOP_A.shopName).disabled).toBe(false);
    expect(row(SHOP_A.shopName).textContent).toContain(t('send.point.opensOn', { day: weekDayName('fri', undefined), time: clockTime('08:00', undefined) }));
    expect(row(SHOP_B.shopName).disabled).toBe(false);
    expect(row(SHOP_B.shopName).textContent).toContain(t('send.point.openNow'));
    expect(row(SHOP_C.shopName).disabled).toBe(true);
    expect(row(SHOP_C.shopName).textContent).toContain(t('send.point.closedNow'));
    expect(row(SHOP_C.shopName).textContent).not.toContain('opens');
    await tap(row(SHOP_A.shopName));
    expect(app.state.fromDid).toBe(SHOP_A.did);
  });

  it('pins and the choose button go by the switch, never by the hours', () => {
    const screen = readFileSync(join(__dirname, 'screens/SendScreen.tsx'), 'utf8');
    expect(screen).toContain("pins={offered.filter((p) => p.location && p.openState === 'open')");
    expect(screen).toContain("chooseDisabled={preview?.openState === 'closed' || (from && preview?.freeSlots === 0)}");
    expect(screen).not.toMatch(/openNow\s*===\s*false\s*\|\||disabled=\{[^}]*openNow/);
  });

  it('2026-12-17 — the shop’s sheet carries its whole week, and a closure within a fortnight is said once, under the week', () => {
    const screen = readFileSync(join(__dirname, 'screens/SendScreen.tsx'), 'utf8');
    expect(screen).toContain('extra={preview ? <ShopWeek card={{ week: preview.week, clock: preview.clock, closedDays: preview.closures }} /> : null}');
    expect(screen).toContain('...(!closuresWithin(shop.closures, shop.clock, Date.now()).length && closedDaysLine(shop, t) ?');
  });
});
