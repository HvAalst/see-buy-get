// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { NAV_GROUPS, SCREEN_META, groupsFor } from './nav';
import { offered } from './staffRoles';
import { StaffScreen } from './screens/StaffScreen';
import type { StaffRow } from './api';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-25 — WHO IS ON STAFF, ON A PAGE OF ITS OWN (the owner: "can there be an environment where all staff members are
 * managed? Or is that only with my name and setup key?"). The list sat at the foot of "At a glance" and was not found. It
 * is in the menu now, under Staff tools, for staff who hold administration; it arrives open, with everybody on it; and the
 * words above it say where a company's own sign-ins are kept, since that was the other half of the question.
 */
const staff: StaffRow[] = [
  { operatorId: 'op_1', email: 'amina@example.test', name: 'Amina Wanjiru', createdAt: '2026-12-01T08:00:00.000Z', twoStep: true, roles: ['admin', 'support'], countries: ['*'] },
  { operatorId: 'op_2', email: 'daniel@example.test', name: 'Daniel Kiptoo', createdAt: '2026-12-02T08:00:00.000Z', twoStep: true, roles: ['vetting'], countries: ['KE'] },
];

describe('the menu offers the staff page to administration', () => {
  it('under Staff tools, first, named as its list is', () => {
    const tools = NAV_GROUPS.find((g) => g.key === 'tools')!;
    expect(tools.screens[0]).toBe('staff');
    expect(SCREEN_META.staff.labelKey).toBe('tower.staff.title');
  });

  it('to somebody who holds administration, and to nobody who does not', () => {
    expect(offered('staff', ['admin'])).toBe(true);
    for (const roles of [['support'], ['vetting'], ['money'], ['languages'], []]) expect(offered('staff', roles)).toBe(false);
    // A company's own administrator is never offered it: the app lists it among the screens of staff alone.
    const app = readFileSync('src/apps/tower/app.tsx', 'utf8');
    const staffOnly = app.match(/\.\.\.\(isOperator \? \(\[([^\]]*)\] as Screen\[\]\) : \[\]\)/)?.[1] ?? '';
    expect(staffOnly).toContain("'staff'");
    expect(groupsFor(['money', 'company']).flatMap((g) => g.screens)).not.toContain('staff');
  });
});

describe('the staff page', () => {
  let host: HTMLElement;
  let actions: TowerActions;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    const known: Record<string, unknown> = { staff: vi.fn(async () => ({ data: { items: staff, waiting: [] }, error: null })) };
    const api = new Proxy(known, { get: (o, k: string) => o[k] ?? (() => new Promise(() => undefined)) });
    actions = { client: () => ({ api, client: { sbg: { request: () => new Promise(() => undefined) } } }), go: vi.fn(), refresh: vi.fn(async () => undefined) } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const stateFor = (who: unknown) => ({ who, catalogue: null }) as unknown as TowerState;
  const draw = async (who: unknown) => {
    await act(async () => render(<StaffScreen state={stateFor(who)} actions={actions} />, host));
    await act(async () => void (await new Promise((r) => setTimeout(r, 10))));
  };
  const text = () => host.textContent ?? '';

  it('arrives open, with everybody on staff, their roles and the way to add a person', async () => {
    await draw({ mode: 'operator', name: 'Amina Wanjiru', named: true, roles: ['admin'], countries: ['*'] });
    expect(host.querySelector('h1.cons__title')?.textContent).toBe(t('tower.staff.title'));
    // Open without a tap: the list is the page.
    expect(host.querySelector('.cfold--open')).not.toBeNull();
    expect(text()).toContain('Amina Wanjiru');
    expect(text()).toContain('Daniel Kiptoo');
    expect(text()).toContain(t('tower.roles.vetting'));
    expect([...host.querySelectorAll('button')].some((b) => (b.textContent ?? '').trim() === t('tower.staff.add'))).toBe(true);
  });

  it('says where a company’s own sign-ins are kept, by the name of that screen', async () => {
    await draw({ mode: 'operator', name: 'Amina Wanjiru', named: true, roles: ['admin'], countries: ['*'] });
    const lede = host.querySelector('.cons__head .cons__lede')?.textContent ?? '';
    expect(lede).toBe(t('tower.staff.pageLede'));
    // 2026-12-25 — with the company itself: opened from The companies, on its own page of people.
    expect(lede).toContain(t('tower.nav.companies'));
    expect(lede).toContain(t('tower.nav.copeople'));
    expect(lede).not.toContain(t('tower.nav.rates'));
  });

  it('shows no list to a company’s administrator, whatever opened the page', async () => {
    await draw({ mode: 'company', name: 'Kilima Traders', entityId: 'ent_1' });
    expect(text()).not.toContain('Amina Wanjiru');
    expect(host.querySelector('.cfold')).toBeNull();
  });
});
