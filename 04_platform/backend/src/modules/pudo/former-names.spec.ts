import { afterRename, FORMER_NAME_DAYS, FORMER_NAMES_KEPT, formerlyOf, formerNamesNow, nameRefusedBack, nextRenameAt, renameChecked, renamedTo, renameStanding, shopNameMatches } from './former-names';

/*
 * 2026-12-09 — A RENAMED SHOP IS STILL FOUND BY ITS FORMER NAME, FOR 90 DAYS (P3; settled by common practice: "formerly …").
 */
const DAY = 86_400_000;
const NOW = Date.parse('2026-12-09T12:00:00.000Z');
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();

describe('a shop’s former names', () => {
  it('a former name finds the shop for 90 days, and not a moment after', () => {
    const shop = { shopName: 'Riverside Parcel Point', formerNames: [{ name: 'Old Market Stall', until: ago(FORMER_NAME_DAYS) }] };
    expect(shopNameMatches(shop, 'market stall', NOW)).toBe(true);
    expect(formerlyOf(shop, NOW)).toEqual({ formerly: 'Old Market Stall' });
    expect(shopNameMatches(shop, 'market stall', NOW + 1)).toBe(false);
    expect(formerlyOf(shop, NOW + 1)).toEqual({});
    // Its current name always finds it.
    expect(shopNameMatches(shop, 'riverside', NOW + 400 * DAY)).toBe(true);
  });

  it('the latest former name is the one shown beside; every one still in its 90 days finds it', () => {
    const shop = { shopName: 'C', formerNames: [{ name: 'A Shop', until: ago(60) }, { name: 'B Shop', until: ago(10) }] };
    expect(formerNamesNow(shop, NOW)).toEqual(['B Shop', 'A Shop']);
    expect(formerlyOf(shop, NOW)).toEqual({ formerly: 'B Shop' });
    expect(shopNameMatches(shop, 'a shop', NOW)).toBe(true);
  });

  it('a rename keeps the name left behind first, takes the new name out, and keeps the last ten', () => {
    const at = new Date(NOW).toISOString();
    expect(afterRename({ shopName: 'B', formerNames: [{ name: 'A', until: ago(5) }] }, 'A', at)).toEqual([{ name: 'B', until: at }]);
    const many = Array.from({ length: 12 }, (_, i) => ({ name: `Name ${i}`, until: ago(i + 1) }));
    const next = afterRename({ shopName: 'Now', formerNames: many }, 'Next', at);
    expect(next).toHaveLength(FORMER_NAMES_KEPT);
    expect(next[0]).toEqual({ name: 'Now', until: at });
  });

  it('a shop never renamed has no former name and is found by its name alone', () => {
    expect(formerlyOf({ shopName: 'Mama Njeri' }, NOW)).toEqual({});
    expect(shopNameMatches({ shopName: 'Mama Njeri' }, 'kisumu', NOW)).toBe(false);
  });
});

describe('a name once every 30 days, and a name staff refuse', () => {
  const at = (days: number) => new Date(NOW + days * DAY).toISOString();
  const TOO_SHORT = 'refuse.agent.shopNameTooShort' as const;

  it('a first rename never waits; the next waits 30 days from the last, and the refusal names that day', () => {
    expect(nextRenameAt({ shopName: 'A' }, NOW)).toBeUndefined();
    const shop = { shopName: 'Bee Shop', formerNames: [{ name: 'Aye Shop', until: at(0) }] };
    expect(nextRenameAt(shop, NOW + 29 * DAY)).toBe(NOW + 30 * DAY);
    expect(nextRenameAt(shop, NOW + 30 * DAY)).toBeUndefined();
    expect(() => renameChecked(shop, 'C Shop', TOO_SHORT, NOW + DAY)).toThrow('The name was changed less than 30 days ago: it can be changed again from 8 Jan 2027');
    expect(renameChecked(shop, '  C   Shop ', TOO_SHORT, NOW + 30 * DAY)).toBe('C Shop');
    // The same name again is no rename, and is never refused for it.
    expect(renameChecked(shop, 'Bee Shop', TOO_SHORT, NOW + DAY)).toBe('Bee Shop');
    expect(renameStanding(shop, NOW + DAY)).toEqual({ renameFrom: at(30) });
    // The latest of several former names counts.
    expect(nextRenameAt({ shopName: 'C', formerNames: [{ name: 'A', until: at(-50) }, { name: 'B', until: at(-5) }] }, NOW)).toBe(NOW + 25 * DAY);
  });

  it('staff refuse a name: back to the latest earlier name, which leaves the history; the refused name is never kept; why is needed', () => {
    const shop = { shopName: 'Rude', formerNames: [{ name: 'Older', until: at(-60) }, { name: 'Fair', until: at(-1) }] };
    expect(() => nameRefusedBack(shop, '  ', NOW)).toThrow('Say why the name is refused: the place is shown your words');
    const back = nameRefusedBack(shop, '  Offensive.  ', NOW);
    expect(back).toEqual({ previous: 'Fair', formerNames: [{ name: 'Older', until: at(-60) }], nameRefused: { name: 'Rude', reason: 'Offensive.', at: at(0) } });
    expect(() => nameRefusedBack({ shopName: 'First' }, 'Offensive.', NOW)).toThrow('First is the name it signed up with, checked with its papers: there is no earlier name to go back to');
    // A hub's name is read the same way.
    expect(nameRefusedBack({ name: 'Hub Rude', formerNames: [{ name: 'Hub Fair', until: at(-1) }] }, 'Misleading.', NOW).previous).toBe('Hub Fair');
  });

  it('after a refusal the next rename does not wait, and may not be the refused name in any case', () => {
    const shop = { shopName: 'Fair', formerNames: [{ name: 'Older', until: at(-2) }], nameRefused: { name: 'Rude Name', reason: 'Offensive.', at: at(0) } };
    expect(nextRenameAt(shop, NOW)).toBeUndefined();
    expect(renameStanding(shop, NOW)).toEqual({ nameRefused: shop.nameRefused });
    expect(() => renameChecked(shop, ' rude  NAME ', TOO_SHORT, NOW)).toThrow('SeeBuyGet refused that name: choose another');
    expect(renameChecked(shop, 'New Fair', TOO_SHORT, NOW)).toBe('New Fair');
    expect(renamedTo(shop, 'New Fair', NOW).formerNames[0]).toEqual({ name: 'Fair', until: at(0) });
  });
});
