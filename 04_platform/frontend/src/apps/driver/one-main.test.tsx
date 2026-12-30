import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { lineOf, sheetOf } from './loadHarness';
import { LoadsScreen } from './screens/LoadsScreen';
import type { DriverActions, DriverState } from './useDriverApp';
import type { Claimable } from './types';

/*
 * 2026-12-22 — ONE FILLED BUTTON A SCREEN, AND ONE CARD A LOAD (the owner: "fix the spacing, alignment and the no more than 1 CTA
 * rule in the driver app"). My loads drew "I was paid" and "Find more work" both filled, under loose links each at its own
 * indent. Held to here:
 *  - over the whole Driver app: a filled button outside a sheet is one of those named below, each the main one of its screen. A
 *    card on a screen never brings a second; one of the screens that gives its filled one up when there is something better to do.
 *  - My loads: with a load, none at all; with none, "Find more work". Everything to do about a load stands on its sheet, as lines, with
 *    the one filled button at its foot: what comes next (2026-12-27, when the list became one line a load).
 */
const FILLED: Record<string, string> = {
  'app.tsx UpdateGate': 'the whole screen: a version too old to go on with',
  'screens/BadgePhotoSheet.tsx BadgePhotoSheet': 'inside its sheet, one of two questions at a time',
  'screens/BoardScreen.tsx BoardScreen': 'look again, only on an empty board',
  'screens/FleetSheet.tsx RideAloneCard': 'inside the fleet sheet, only with no offer beside it',
  'screens/FleetSheet.tsx OfferCard': 'inside the fleet sheet, only when it is the one offer',
  'screens/HomeScreen.tsx OffShift': 'start the shift',
  'screens/HomeScreen.tsx OnShift': 'find work',
  'screens/LoadsScreen.tsx LoadsScreen': 'find more work, only with nothing aboard',
  'screens/MyLoad.tsx LoadSheet': 'the load’s own sheet: what comes next with it, one of three',
  'screens/OffersScreen.tsx OffersScreen': 'claim the offer; with none, try another road',
  'screens/RatingSheet.tsx RatingSheet': 'inside its sheet: say something before staff decide, or object to a pause, never both',
  'screens/SignInScreen.tsx SignInScreen': 'go on signing in',
  'screens/WelcomeScreen.tsx WelcomeScreen': 'the one way on of each step; try again with no signal; a new code where the number has to be confirmed again, in its place',
};

/** Every `<Button>` that can be filled and stands in no sheet, by the component that draws it. */
function filledOutsideSheets(dir: string): string[] {
  const out: string[] = [];
  for (const file of (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))) {
    const source = ts.createSourceFile(file, readFileSync(join(dir, file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const walk = (n: ts.Node, tags: string[], drawnBy: string): void => {
      if ((ts.isFunctionDeclaration(n) || ts.isVariableDeclaration(n)) && n.name && /^[A-Z]/.test(n.name.getText())) drawnBy = n.name.getText();
      const open = ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : undefined;
      if (open) {
        const tag = open.tagName.getText();
        const variant = open.attributes.properties.find((p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === 'variant')?.initializer?.getText();
        if (tag === 'Button' && (!variant || variant.includes('primary')) && !tags.some((x) => x.endsWith('Sheet'))) out.push(`${file.replace(/\\/g, '/')} ${drawnBy}`);
        tags = [...tags, tag];
      }
      ts.forEachChild(n, (c) => walk(c, tags, drawnBy));
    };
    walk(source, [], '');
  }
  return out;
}

const claim = (over: Partial<Claimable> = {}): Claimable =>
  ({ kind: 'freight', ref: 'f1', code: 'FRT-010', status: 'in_transit', pickupLabel: 'Leiden', destLabel: 'Katwijk', weightKg: 3, lockedPrice: 7, paidByShipper: true, forName: 'Noor Bakker', labelled: true, passage: { crosses: false, posts: [] }, ...over }) as unknown as Claimable;
const screen = (claims: Claimable[]) =>
  renderToString(
    <LoadsScreen
      state={{ claims, session: { currency: 'EUR' }, remaining: 100, busy: null, said: {}, held: {}, coming: {}, driver: { did: 'd1', badgeId: 'B-1' }, vehicle: { vehicleClass: 'bike', capacityKg: 120 }, departures: [], loose: [] } as unknown as DriverState}
      actions={{} as unknown as DriverActions}
      sbg={null}
    />,
  );
const filled = (html: string) => (html.match(/btn--primary/g) ?? []).length;

/** A wrapper with no class and no style of its own, holding two parts or more: its card or sheet no longer spaces them. */
function bareWrappers(dir: string): string[] {
  const out: string[] = [];
  const parts = (list: readonly ts.JsxChild[]): number =>
    list.reduce((n, c) => n + (ts.isJsxText(c) ? (c.getText().trim() ? 1 : 0) : ts.isJsxExpression(c) ? (c.expression ? 1 : 0) : ts.isJsxFragment(c) ? parts(c.children) : 1), 0);
  for (const file of (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))) {
    const source = ts.createSourceFile(file, readFileSync(join(dir, file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const walk = (n: ts.Node): void => {
      if (ts.isJsxElement(n) && n.openingElement.tagName.getText() === 'div') {
        const names = n.openingElement.attributes.properties.map((a) => a.name?.getText());
        if (!names.includes('class') && !names.includes('style') && parts(n.children) > 1) out.push(`${file}:${source.getLineAndCharacterOfPosition(n.getStart()).line + 1}`);
      }
      ts.forEachChild(n, walk);
    };
    walk(source);
  }
  return out;
}

describe('one step of space inside a card or a sheet', () => {
  it('no wrapper holds several parts without spacing them (class="parts")', () => {
    expect(bareWrappers('src/apps/driver')).toEqual([]);
    expect(readFileSync('src/apps/driver/driver.css', 'utf8')).toMatch(/\.parts > \* \+ \* \{\s*margin-top: 12px;/);
  });
});

describe('one filled button a screen, in the Driver app', () => {
  it('no card or list brings a second: every filled one outside a sheet is its screen’s own', () => {
    const found = filledOutsideSheets('src/apps/driver');
    expect(found.filter((f) => !(f in FILLED))).toEqual([]);
    // Each still there, so a name above is never left behind for a button that is gone.
    expect(Object.keys(FILLED).filter((f) => !found.includes(f))).toEqual([]);
    // Two on one screen only where one takes the other's place: an offer to claim, or none; a load to take on, to check, or to read the seal of.
    const twice = found.filter((f, i) => found.indexOf(f) !== i);
    expect(twice).toEqual(['screens/MyLoad.tsx LoadSheet', 'screens/MyLoad.tsx LoadSheet', 'screens/OffersScreen.tsx OffersScreen', 'screens/WelcomeScreen.tsx WelcomeScreen', 'screens/WelcomeScreen.tsx WelcomeScreen']);
  });

  it('My loads: none with a load on it, “Find more work” with none', () => {
    expect(filled(screen([claim()]))).toBe(0);
    expect(filled(screen([claim({ status: 'claimed' }), claim({ ref: 'f2' })]))).toBe(0);
    const empty = screen([]);
    expect(filled(empty)).toBe(1);
    expect(empty).toContain(t('driver.loads.findMore'));
  });

  it('2026-12-27 — the list says a load in one line: which, what next, from and to, its weight and pay; nothing to do about it, nothing of its papers', () => {
    const line = lineOf(claim({ status: 'claimed' }));
    for (const said of ['FRT-010', t('driver.loads.pickup'), t('driver.loads.from'), 'Leiden', t('driver.loads.to'), 'Katwijk', '3 kg']) expect(line).toContain(said);
    for (const not of [t('common.cmr.open'), t('driver.tamper.open'), t('driver.loads.forWhom', { name: 'Noor Bakker' }), t('driver.loads.labelled', { code: 'FRT-010' }), t('driver.paidByShipper')]) expect(line).not.toContain(not);
    expect(line.match(/<button/g)).toHaveLength(1);
    // With the driver already, where it was picked up is said on its sheet alone.
    expect(lineOf(claim())).not.toContain('Leiden');
    expect(sheetOf(claim())).toContain('Leiden');
  });

  it('a load’s sheet: one filled button, what comes next, at its foot; to collect, on the road, a bag to take or to read', () => {
    const bag = (over: Partial<Claimable>) => claim({ kind: 'tote', paidByShipper: undefined, lockedPrice: undefined, forName: undefined, labelled: undefined, passage: undefined, ...over });
    for (const [c, next] of [[claim({ status: 'claimed' }), 'driver.loads.pickup'], [claim(), 'driver.loads.deliver'], [bag({}), 'driver.loads.loadOn'], [bag({ pickupLabel: 'on board', bagSeal: { closedWith: 'seal' } } as Partial<Claimable>), 'driver.bag.read']] as const) {
      const html = sheetOf(c);
      expect(filled(html), next).toBe(1);
      expect(html.slice(html.indexOf('loadsheet__foot')), next).toContain(t(next));
    }
    // A bag read and on board: nothing comes next here, so nothing is filled.
    expect(filled(sheetOf(bag({ pickupLabel: 'on board', bagSeal: { closedWith: 'seal', taken: { at: '2026-12-27T08:00:00Z' } } } as unknown as Partial<Claimable>)))).toBe(0);
  });

  it('everything to do about a load is a line on its sheet, in order, its icon first', () => {
    const html = sheetOf(claim());
    const lines = html.slice(html.indexOf('class="loadcard__acts"'), html.indexOf('loadsheet__foot'));
    const at = [t('driver.passage.sayHub'), t('common.paidDirect.ask'), t('driver.loads.papersTitle'), t('common.cmr.open'), t('driver.loads.wrongTitle'), t('driver.held.open'), t('driver.tamper.open'), t('driver.loads.couldNotDeliver')].map((words) => lines.indexOf(words));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    for (const button of lines.match(/<button.*?<\/button>/gs) ?? []) expect(button).toMatch(/^<button[^>]*><svg[^>]*class="btn__ic"/);
    // Who it is for, and that its packages carry labels, on the load itself.
    expect(html).toContain(t('driver.loads.forWhom', { name: 'Noor Bakker' }));
    expect(html).toContain(t('driver.loads.labelled', { code: 'FRT-010' }));
    // Still to collect, the other way out is handing it back.
    const collecting = sheetOf(claim({ status: 'claimed' }));
    expect(collecting).toContain(t('driver.loads.handBackOpen'));
    expect(collecting).not.toContain(t('driver.loads.couldNotDeliver'));
  });
});
