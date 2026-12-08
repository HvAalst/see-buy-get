import { bagPlacesOf, capacityOf, hubLevelOf } from './hub-level';

describe('a hub’s level (hub plan part 3)', () => {
  it('is thin for one or two people and a small day', () => {
    expect(hubLevelOf({ people: 1, doors: 1 })).toBe('thin');
    expect(hubLevelOf({ people: 2, doors: 1, sortPerDay: 150 })).toBe('thin');
  });

  it('is standard past 150 parcels a day or past two people', () => {
    expect(hubLevelOf({ people: 1, doors: 1, sortPerDay: 151 })).toBe('standard');
    expect(hubLevelOf({ people: 3, doors: 1 })).toBe('standard');
    expect(hubLevelOf({ people: 10, doors: 1, sortPerDay: 2000 })).toBe('standard');
  });

  it('is a sort centre past 2000 a day, past ten people, or at two doors or more', () => {
    expect(hubLevelOf({ people: 1, doors: 1, sortPerDay: 2001 })).toBe('sort_centre');
    expect(hubLevelOf({ people: 11, doors: 1 })).toBe('sort_centre');
    expect(hubLevelOf({ people: 1, doors: 2 })).toBe('sort_centre');
  });
});

describe('a bag’s places on a vehicle', () => {
  it('a standard bag (or one with no size kept) is one place; a bigger bag the standard bags it holds, rounded up', () => {
    expect(bagPlacesOf(undefined)).toBe(1);
    expect(bagPlacesOf(10)).toBe(1);
    expect(bagPlacesOf(11)).toBe(2);
    expect(bagPlacesOf(30)).toBe(3);
    expect(bagPlacesOf(40)).toBe(4);
  });

  it('a bag’s capacity is its own when kept, else the standard 10', () => {
    expect(capacityOf({})).toBe(10);
    expect(capacityOf({ capacityUnits: 40 })).toBe(40);
  });
});
