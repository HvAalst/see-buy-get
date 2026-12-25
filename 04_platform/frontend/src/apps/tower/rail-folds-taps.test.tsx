// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import { ConsoleRail } from './ConsoleNav';
import { groupsFor } from './nav';
import type { Screen } from './useTowerApp';

/*
 * 2026-12-20 — THE SIDEBAR FOLDS (the owner: "the side bar is very crowded, fold it into a few categories under icons; when
 * the category is clicked, only these links open"). Tapped through: only the group holding the open screen shows its links;
 * pressing another group opens it and closes the first, without moving anybody; a closed work group still shows its count;
 * a group of one screen goes straight there; opening a screen elsewhere opens its group.
 */
const ALL: Screen[] = ['network', 'pilot', 'messages', 'cases', 'approvals', 'iddisputes', 'ledger', 'corridors', 'borders', 'settings', 'companies', 'languages', 'pictures'];
let host: HTMLDivElement;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(() => {
  render(null, host);
  host.remove();
});

const draw = (screen: Screen, onGo = vi.fn(), counts: Partial<Record<Screen, number | null>> = {}) => {
  act(() => {
    render(<ConsoleRail groups={groupsFor(ALL)} screen={screen} counts={counts} onGo={onGo} />, host);
  });
  return onGo;
};
const links = () => [...host.querySelectorAll('.cons__railitem')].map((b) => b.textContent?.trim() ?? '');
const fold = (labelKey: Parameters<typeof t>[0]) =>
  [...host.querySelectorAll<HTMLButtonElement>('.cons__railfold')].find((b) => b.textContent?.includes(t(labelKey)))!;

describe('the console sidebar, folded into groups', () => {
  it('shows only the open screen’s group’s links, and every group as one row', () => {
    draw('corridors');
    expect(host.querySelectorAll('.cons__railfold').length).toBe(6); // seven groups; Money holds one screen and is a link
    expect(links()).toContain(t('tower.nav.corridors'));
    expect(links()).toContain(t('tower.nav.borders'));
    expect(links()).not.toContain(t('tower.nav.messages'));
    expect(fold('tower.group.places').getAttribute('aria-expanded')).toBe('true');
    expect(fold('tower.group.waiting').getAttribute('aria-expanded')).toBe('false');
  });

  it('opens another group and closes the first, without going anywhere', async () => {
    const onGo = draw('corridors');
    await act(() => tap(fold('tower.group.waiting')));
    expect(links()).toContain(t('tower.nav.messages'));
    expect(links()).not.toContain(t('tower.nav.corridors'));
    expect(onGo).not.toHaveBeenCalled();
    await act(() => tap(fold('tower.group.waiting')));
    expect(links()).not.toContain(t('tower.nav.messages'));
  });

  it('keeps a closed work group’s count in sight, and none on a group that is not work', () => {
    draw('corridors', vi.fn(), { approvals: 2, iddisputes: 1, corridors: 9 });
    expect(fold('tower.group.checks').querySelector('.cons__railcount')?.textContent).toBe('3');
    expect(fold('tower.group.setup').querySelector('.cons__railcount')).toBeNull();
  });

  it('goes straight to a group of one screen', async () => {
    const onGo = draw('corridors');
    const money = [...host.querySelectorAll<HTMLButtonElement>('.cons__railitem')].find((b) => b.textContent?.includes(t('tower.nav.ledger')))!;
    await act(() => tap(money));
    expect(onGo).toHaveBeenCalledWith('ledger');
  });

  it('opens the group of a screen opened from elsewhere', () => {
    draw('corridors');
    draw('iddisputes');
    expect(fold('tower.group.checks').getAttribute('aria-expanded')).toBe('true');
    expect(links()).toContain(t('tower.nav.iddisputes'));
  });
});
