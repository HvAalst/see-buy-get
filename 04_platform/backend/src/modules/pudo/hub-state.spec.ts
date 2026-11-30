import { HUB_STATES, hubStateOf, isHubState } from './hub-state';

describe('what a hub’s card says of it, as one word (2026-11-30)', () => {
  it('down comes before full; full is a floor with no place left, or none once what is coming has arrived', () => {
    expect(hubStateOf(true, { floorFull: true, noRoom: true })).toBe('down');
    expect(hubStateOf(true, {})).toBe('down');
    expect(hubStateOf(false, { floorFull: true })).toBe('full');
    expect(hubStateOf(false, { noRoom: true })).toBe('full');
    expect(hubStateOf(false, { floorFull: false, noRoom: false })).toBe('working');
    expect(hubStateOf(false, {})).toBe('working');
  });

  it('only the states there are can be asked for', () => {
    for (const s of HUB_STATES) expect(isHubState(s)).toBe(true);
    for (const s of ['', 'DOWN', 'offline', undefined, 1, ['down']]) expect(isHubState(s)).toBe(false);
  });
});
