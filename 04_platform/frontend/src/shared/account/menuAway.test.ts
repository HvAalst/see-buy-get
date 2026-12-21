import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SHEET_PARTS, tapIsAway } from './menuAway';

/*
 * 2026-12-01 — HELP CLOSED THE MOMENT AN ARTICLE WAS TAPPED (the owner: "the help page closes immediately after I try to
 * open a btn"). The Help sheet stands in the page, outside the account menu that opened it; the menu took a tap in it
 * for a tap away, closed, and took the Help with it — in every app that opens Help from that menu.
 */
describe('a tap away from an open menu', () => {
  const menu = { contains: (n: never) => (n as { inMenu?: boolean }).inMenu === true };
  const inSheet = { closest: (sel: string) => (sel === SHEET_PARTS ? {} : null) };
  const elsewhere = { closest: () => null };

  it('is a tap on the rest of the screen', () => {
    expect(tapIsAway(menu, elsewhere)).toBe(true);
    expect(tapIsAway(menu, null)).toBe(true);
    expect(tapIsAway(null, elsewhere)).toBe(true);
  });

  it('is not a tap in the menu itself', () => {
    expect(tapIsAway(menu, { inMenu: true, closest: () => null })).toBe(false);
  });

  it('is not a tap inside a sheet, or on its backdrop: the sheet answers that itself', () => {
    expect(tapIsAway(menu, inSheet)).toBe(false);
    expect(SHEET_PARTS).toBe('.sheet, .sheet__backdrop');
  });

  it('but a menu that stands inside a sheet closes on a tap elsewhere in that same sheet', () => {
    const sheetA = {};
    const sheetB = {};
    const select = { contains: () => false, closest: (sel: string) => (sel === '.sheet' ? sheetA : null) };
    expect(tapIsAway(select, { closest: () => sheetA })).toBe(true);
    // A second sheet opened over it is not its screen.
    expect(tapIsAway(select, { closest: () => sheetB })).toBe(false);
  });

  it('every menu that closes on an outside tap asks this one question', () => {
    for (const file of ['src/shared/account/AccountMenu.tsx', 'src/apps/tower/ConsoleMenu.tsx', 'src/apps/tower/ConsoleSelect.tsx']) {
      const src = readFileSync(file, 'utf8');
      expect(src, file).toContain('tapIsAway(');
      expect(src, file).not.toMatch(/!\w+\.current\?\.contains\(e\.target/);
    }
  });

  it('the sheet’s own class names are the ones the menu looks for', () => {
    const sheet = readFileSync('src/shared/ui/Sheet.tsx', 'utf8');
    expect(sheet).toContain('class="sheet__backdrop"');
    expect(sheet).toContain("class={map ? 'sheet sheet--full sheet--map' : full ? 'sheet sheet--full' : 'sheet'}");
  });
});

describe('the Help, opened from the account menu', () => {
  const src = readFileSync('src/shared/account/AccountMenu.tsx', 'utf8');

  it('is a sheet the menu keeps open after it has closed itself — not one drawn from inside the menu', () => {
    const menuStart = src.indexOf('<div class="acct__menu" role="menu">');
    const menuEnd = src.indexOf('<ProfileSheet open=');
    expect(menuStart).toBeGreaterThan(0);
    expect(menuEnd).toBeGreaterThan(menuStart);
    const helps = [...src.matchAll(/<HelpLink /g)].map((m) => m.index!);
    expect(helps).toHaveLength(1);
    // Beside the menu's other sheets, and opened by the menu's own state.
    expect(helps[0]).toBeGreaterThan(src.indexOf(') : null}', menuStart));
    expect(src).toContain("<HelpLink app={app} open={sheet === 'help'}");
    expect(src).toContain("setOpen(false); setSheet('help');");
    expect(src).toContain('tapIsAway(wrap.current, e.target)');
  });
});
