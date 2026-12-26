import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * 2026-12-05 — A NOTICE THAT LEADS TO A SHEET OPENS THAT SHEET, IN ONE TAP (the owner: "Improve as recommended"; a notice
 * with a place opens there in one tap). The shared navigation hands a `?go=` that is no screen to the app (nav-other.test);
 * this reads, from the source as the other guards do, that each app opens the sheet the server's notice names: the Driver
 * app's "Show my badge" (`badge`) and "Badge photo" (`badge-photo`), the Shop app's "People at the counter" and the Hub
 * app's "People on the floor" (`people`, for the owner: one of their people has no such sheet). A link renamed on either
 * side, or an app that stops handing it on, fails here.
 */
// 2026-12-08 — and a hub's load-out list, which its own service sends to the driver (hub plan part 5).
// 2026-12-15 (E6) — and a shop's hours below a shop's least, which ShopHoursService sends to the shop.
const server = ['notification-dispatcher.service.ts', 'hub-load-out.service.ts', 'shop-hours.service.ts'].map((f) => readFileSync(`../backend/src/modules/pudo/${f}`, 'utf8')).join(' ');
const source = (...path: string[]) => readFileSync(join(__dirname, ...path), 'utf8').replace(/\r\n/g, '\n');

/** The body of an app's `other: (key) => { … }`, to its own closing brace. */
function otherOf(src: string): string {
  const at = src.indexOf('other: (key) =>');
  if (at < 0) return '';
  const open = src.indexOf('{', at);
  let depth = 0;
  for (let i = open; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(open, i + 1);
    }
  }
  return '';
}

const SHEETS = [
  { app: 'driver', key: 'badge', opens: 'setBadgeAsk(' },
  { app: 'driver', key: 'badge-photo', opens: 'setBadgePhotoOpen(true)' },
  { app: 'driver', key: 'load-out', opens: 'setLoadOutsOpen(true)' },
  { app: 'agent', key: 'people', opens: 'setPeopleAsk(' },
  { app: 'mdp', key: 'people', opens: 'setPeopleAsk(' },
  // 2026-12-09 — a name SeeBuyGet refused opens the place's name; the office's hand-over opens "Hand my loads over".
  { app: 'agent', key: 'name', opens: 'setNameAsk(' },
  { app: 'mdp', key: 'name', opens: 'setNameAsk(' },
  { app: 'driver', key: 'hand-over', opens: 'setHandOverOpen(true)' },
  // 2026-12-09 (w6-hub round 2) — papers sent while placed from its address: its own pin, in the Shop app and the Hub app.
  { app: 'agent', key: 'pin', opens: 'setPinAsk(' },
  { app: 'mdp', key: 'pin', opens: 'setPinAsk(' },
  { app: 'mdp', key: 'clock', opens: 'setClockAsk(' },
  { app: 'agent', key: 'hours', opens: 'setHoursAsk(' },
];

describe('a notice’s link to a sheet', () => {
  it('is a link the server sends', () => {
    for (const { key } of SHEETS) expect(server, key).toContain(`'/?go=${key}'`);
  });

  it.each(SHEETS)('the $app app opens its sheet on ?go=$key', ({ app, key, opens }) => {
    const body = otherOf(source(app, 'app.tsx'));
    expect(body, `${app}: no other hook`).not.toBe('');
    expect(body).toContain(`'${key}'`);
    expect(body).toContain(opens);
    // 2026-12-09 (w6-hub round 2) — and is not turned away first: where the hook returns early for keys it does not know, the key
    // is among those it lets through (a planted defect left `pin` out of that line, and the lines below still named it).
    // Only an early return that comes before the key is first read can turn it away (the Driver app reads some keys above its own).
    const before = body.slice(0, body.indexOf(`'${key}'`));
    const early = before.match(/if \(([^)]*key !==[^)]*)\) return;/);
    if (early) expect(early[1], `${app}: ?go=${key} turned away before it is read`).toContain(`key !== '${key}'`);
  });

  it('the people sheet opens where it is — the shop’s home screen, the hub’s settings — for the owner only, and the ask is let go', () => {
    const shop = source('agent', 'screens', 'HomeScreen.tsx');
    expect(shop).toMatch(/if \(peopleAsk == null\) return;\s*if \(!staff\) setSheet\('people'\);\s*onPeopleShown\?\.\(\);/);
    // 2026-12-08 — the hub's people sheet moved with its settings, to a screen of their own (hub plan part 1).
    const hub = source('mdp', 'screens', 'SettingsScreen.tsx');
    expect(otherOf(source('mdp', 'app.tsx'))).toContain("actions.go('settings')");
    expect(hub).toMatch(/if \(peopleAsk == null\) return;\s*if \(!state\.staff\) setPeopleOpen\(true\);\s*onPeopleShown\?\.\(\);/);
    // The app hands the ask to every screen it draws that sheet on.
    for (const [app, screen] of [['agent', 'HomeScreen'], ['mdp', 'SettingsScreen']] as const) {
      const homes = source(app, 'app.tsx').match(new RegExp(`<${screen}\\b[^\\n]*`, 'g')) ?? [];
      expect(homes.length, app).toBeGreaterThan(0);
      for (const home of homes) expect(home, app).toContain('peopleAsk={peopleAsk} onPeopleShown={onPeopleShown}');
    }
  });

  it('the name opens where it is — the shop’s home screen, the hub’s settings — for the owner only, and the ask is let go', () => {
    expect(source('agent', 'screens', 'HomeScreen.tsx')).toMatch(/if \(nameAsk == null\) return;\s*if \(!staff\) setSheet\('name'\);\s*onNameShown\?\.\(\);/);
    expect(source('mdp', 'screens', 'SettingsScreen.tsx')).toMatch(/if \(nameAsk == null\) return;\s*if \(!state\.staff\) setNameOpen\(true\);\s*onNameShown\?\.\(\);/);
    for (const [app, screen] of [['agent', 'HomeScreen'], ['mdp', 'SettingsScreen']] as const) {
      const homes = source(app, 'app.tsx').match(new RegExp(`<${screen}\\b[^\\n]*`, 'g')) ?? [];
      for (const home of homes) expect(home, app).toContain('nameAsk={nameAsk} onNameShown={onNameShown}');
    }
    // The driver's hand-over sheet is drawn by the app itself, wherever they are, when its notice asks.
    expect(source('driver', 'app.tsx')).toMatch(/\{handOverOpen \? <HandOverSheet open actions=\{actions\}/);
  });

  it('the pin opens where it is — the shop’s map on its home screen, the hub’s on its settings — for the owner only, and the ask is let go', () => {
    expect(source('agent', 'screens', 'HomeScreen.tsx')).toMatch(/if \(pinAsk == null\) return;\s*if \(!staff\) setSheet\('location'\);\s*onPinShown\?\.\(\);/);
    expect(source('mdp', 'screens', 'SettingsScreen.tsx')).toMatch(/if \(pinAsk == null\) return;\s*if \(!state\.staff\) setPinOpen\(true\);\s*onPinShown\?\.\(\);/);
    expect(source('mdp', 'screens', 'SettingsScreen.tsx')).toMatch(/\{state\.staff \? null : <HubPinSheet open=\{pinOpen\}/);
    for (const [app, screen] of [['agent', 'HomeScreen'], ['mdp', 'SettingsScreen']] as const) {
      const homes = source(app, 'app.tsx').match(new RegExp(`<${screen}\\b[^\\n]*`, 'g')) ?? [];
      expect(homes.length, app).toBeGreaterThan(0);
      for (const home of homes) expect(home, app).toContain('pinAsk={pinAsk} onPinShown={onPinShown}');
    }
  });
});

/*
 * 2026-12-09 — AN OFFICE HAND-OVER NOT CONFIRMED AT THE MEETING OPENS THE VEHICLE (w4-console 1): the server's notice to the fleet
 * office names the broken-down vehicle beside its screen (`?go=vehicles&vehicle=<id>`); the Fleet app goes to Vehicles and asks for
 * that vehicle's upkeep sheet, which opens once the vehicle is listed, and the ask is let go. A link renamed on either side, an app
 * that stops listening, or a screen that stops opening the sheet fails here.
 */
describe('a notice’s link to one vehicle, in the Fleet app', () => {
  it('is a link the server sends, the vehicle beside its screen', () => {
    expect(server).toContain('return `/?go=vehicles&vehicle=${encodeURIComponent(vehicleId)}`;');
    // 2026-12-09 (w4-console gaps 1, 4) — on the office's notice of a breakdown, of loads handed on by pass and of a hand-over not
    // confirmed; and the driver handing over, reminded, opens "Hand my loads over".
    for (const call of ['link: vehicleLink(b.vehicleId)', '{ link: vehicleLink(p.fromVehicleId) }', 'link: vehicleLink(p.vehicleId)']) expect(server).toContain(call);
    expect(server).toMatch(/said\('dispatch2\.handover\.remind\.body'[^\n]*\n\s*link: '\/\?go=hand-over',/);
  });

  it('the Fleet app listens for a vehicle: Vehicles, and that vehicle asked for — through the latest `go`', () => {
    const app = source('fleet', 'app.tsx');
    expect(app).toMatch(/onLaunch\('vehicle', \(vehicleId\) => \{\s*goLatest\.current\('vehicles'\);\s*setCareAsk\(\{ vehicleId, at: Date\.now\(\) \}\);/);
    expect(app).toMatch(/const goLatest = useRef\(actions\.go\);\s*goLatest\.current = actions\.go;/);
    expect(app).toContain('<VehiclesScreen state={state} actions={actions} back={formsBack.vehicle} sbg={sbg} careAsk={careAsk} onCareShown={onCareShown} />');
    expect(app).toContain('careAsk={careAsk} onCareShown={() => setCareAsk(null)}');
  });

  it('Vehicles opens the upkeep sheet of the vehicle asked for once it is listed, and lets the ask go', () => {
    expect(source('fleet', 'screens', 'VehiclesScreen.tsx')).toMatch(
      /if \(careAsk == null\) return;\s*const asked = state\.vehicles\.find\(\(v\) => v\.vehicleId === careAsk\.vehicleId\)[^;]*;\s*if \(!asked\) return;\s*setCareFor\(asked\);\s*onCareShown\?\.\(\);/,
    );
  });
});
