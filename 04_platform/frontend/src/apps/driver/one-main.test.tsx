import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { LoadsScreen } from './screens/LoadsScreen';
import type { DriverActions, DriverState } from './useDriverApp';
import type { Claimable } from './types';

/*
 * 2026-12-22 — ONE FILLED BUTTON A SCREEN, AND ONE CARD A LOAD (the owner: "fix the spacing, alignment and the no more than 1 CTA
 * rule in the driver app"). My loads drew "I was paid" and "Find more work" both filled, under loose links each at its own
 * indent. Held to here:
 *  - over the whole Driver app: a filled button outside a sheet is one of those named below, each the main one of its screen. A
 *    card on a screen never brings a second; one of the screens that gives its filled one up when there is something better to do.
 *  - My loads: with a load, none at all; with none, "Find more work". Everything to do about a load stands on its card, as lines.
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
  'screens/OffersScreen.tsx OffersScreen': 'claim the offer; with none, try another road',
  'screens/SignInScreen.tsx SignInScreen': 'go on signing in',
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
    // Two on one screen only where one takes the other's place: an offer to claim, or none.
    const twice = found.filter((f, i) => found.indexOf(f) !== i);
    expect(twice).toEqual(['screens/OffersScreen.tsx OffersScreen']);
  });

  it('My loads: none with a load on it, “Find more work” with none', () => {
    expect(filled(screen([claim()]))).toBe(0);
    expect(filled(screen([claim({ status: 'claimed' }), claim({ ref: 'f2' })]))).toBe(0);
    const empty = screen([]);
    expect(filled(empty)).toBe(1);
    expect(empty).toContain(t('driver.loads.findMore'));
  });

  it('everything to do about a load is a line on its card, in order, its icon first', () => {
    const html = screen([claim()]);
    const card = html.slice(html.indexOf('class="loadcard"'), html.indexOf('</li>', html.indexOf('class="loadcard"')));
    const lines = card.slice(card.indexOf('class="loadcard__acts"'));
    const at = [t('driver.passage.sayHub'), t('driver.held.open'), t('common.paidDirect.ask'), t('common.cmr.open'), t('driver.tamper.open')].map((words) => lines.indexOf(words));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    for (const button of lines.match(/<button.*?<\/button>/gs) ?? []) expect(button).toMatch(/^<button[^>]*><svg[^>]*class="btn__ic"/);
    // Who it is for, and that its packages carry labels, on the load itself.
    expect(card).toContain(t('driver.loads.forWhom', { name: 'Noor Bakker' }));
    expect(card).toContain(t('driver.loads.labelled', { code: 'FRT-010' }));
  });
});
