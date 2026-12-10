// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, type VNode } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../shared/i18n';
import { tap, withText } from '../shared/taps';
import { SignInScreen as DriverSignIn } from './driver/screens/SignInScreen';
import { SignInScreen as FleetSignIn } from './fleet/screens/SignInScreen';
import { SignInScreen as BusinessSignIn } from './business/screens/SignInScreen';
import { SignInScreen as PartnerSignIn } from './partner/screens/SignInScreen';
import { AuthScreen as SendSignIn } from './genesis/screens/AuthScreen';
import { StaffSignIn } from './agent/screens/StaffSignIn';
import { mdpConfig } from './mdp/api';
import { HUB_STAFF_WORDS } from './mdp/staffWords';

/*
 * 2026-12-10 — A PHONE NUMBER'S COUNTRY CODE IS CHOSEN FROM A SHEET, ON EVERY SIGN-IN (the coordinator: as phone apps do). The code
 * beside the number opens a sheet of every country by name and code, searched by either; a choice closes it and the code follows;
 * the number is typed as at home and the screen is told the whole of it. Enter in the search never sends the sign-in form under it.
 * Tapped through on each app's sign-in that asks for a number: the Driver, Fleet, Business, Partner and Send apps, and the Shop's
 * and the Hub's own people signing in at the counter or on the floor.
 */
const BIZ_STATE = { phase: 'signedOut', step: 'phone', phone: '', phoneKnown: false, pin: '', code: '', devCode: '', email: '', emailCode: '', agreement: null, emailReset: false, busy: false, error: null, memberships: null, business: null, section: 'home', note: null };

type Case = { name: string; view: (told: (n: string) => void) => VNode; told: 'state' | 'field' };
const CASES: Case[] = [
  { name: 'the Driver app', told: 'field', view: () => <DriverSignIn onSignIn={async () => false} onSendCode={async () => null} onSetPin={async () => 'failed'} error={null} /> },
  { name: 'the Fleet app', told: 'field', view: () => <FleetSignIn actions={{} as never} error={null} busy={false} company={null} /> },
  { name: 'the Business app', told: 'state', view: (told) => <BusinessSignIn state={BIZ_STATE as never} actions={{ set: (p: { phone?: string }) => p.phone !== undefined && told(p.phone), setStep: () => undefined } as never} narrow /> },
  { name: 'the Partner app', told: 'state', view: (told) => <PartnerSignIn state={BIZ_STATE as never} actions={{ set: (p: { phone?: string }) => p.phone !== undefined && told(p.phone), setStep: () => undefined } as never} narrow /> },
  { name: 'the Send app', told: 'state', view: (told) => <SendSignIn state={{ authMode: 'login', authStep: 'phone', authPhone: '', authPin: '', authBusy: false, authError: null, phoneKnown: false } as never} actions={{ setAuthPhone: told, authBack: () => undefined } as never} /> },
  { name: 'the Shop’s people at its counter', told: 'field', view: () => <StaffSignIn onBack={() => undefined} onSession={async () => undefined} /> },
  { name: 'the Hub’s people on its floor', told: 'field', view: () => <StaffSignIn place="hub" config={mdpConfig()} words={HUB_STAFF_WORDS} onBack={() => undefined} onSession={async () => undefined} /> },
];

describe.each(CASES)('the country code on $name’s sign-in', ({ view, told: how }) => {
  let host: HTMLElement;
  beforeEach(() => {
    // Where Cloudflare reads the visitor to be: never answered here, so the first guess stands.
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    globalThis.localStorage?.clear();
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });

  const codeButton = () => host.querySelector('button.phonefield__code') as HTMLButtonElement;
  const number = () => host.querySelector('.phonefield > input') as HTMLInputElement;
  const search = () => document.body.querySelector('.choice__search input') as HTMLInputElement | null;
  const typeInto = async (el: HTMLInputElement, value: string) =>
    act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });

  it('opens a sheet of every country, searched by its code; a choice closes it, the code follows, and the whole number is told', async () => {
    const told = vi.fn();
    await act(async () => render(view(told), host));
    expect(codeButton()).toBeTruthy();
    // Never the phone's own popup list.
    expect(host.querySelector('.phonefield select')).toBeNull();
    expect(codeButton().getAttribute('aria-label')).toContain(t('common.phone.country'));
    await tap(codeButton());
    expect(codeButton().getAttribute('aria-expanded')).toBe('true');
    const sheet = document.body.querySelector('[role="dialog"][aria-label="' + t('common.phone.country') + '"]');
    expect(sheet).toBeTruthy();
    expect(sheet!.querySelectorAll('[role="option"]').length).toBeGreaterThan(150);
    // Enter in the search finds; it never sends the form under the sheet.
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    search()!.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    await typeInto(search()!, '+256');
    const rows = [...sheet!.querySelectorAll('[role="option"]')];
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('+256');
    await tap(rows[0]);
    expect(document.body.querySelector('.choice__search')).toBeNull();
    expect(codeButton().textContent).toContain('+256');
    await typeInto(number(), '0772 123 456');
    if (how === 'state') expect(told).toHaveBeenLastCalledWith('+256772123456');
    else expect(number().value).toBe('0772 123 456');
    // Opened again, the country in use is the one ticked.
    await tap(codeButton());
    const on = [...document.body.querySelectorAll('[role="option"][aria-selected="true"]')];
    expect(on).toHaveLength(1);
    expect(on[0].textContent).toContain('+256');
  });

  it('a name in the reader’s language finds it too; a search that finds nothing says so; closed, nothing changes', async () => {
    await act(async () => render(view(vi.fn()), host));
    const before = codeButton().textContent;
    await tap(codeButton());
    await typeInto(search()!, 'Ugan');
    expect([...document.body.querySelectorAll('[role="option"]')].map((r) => r.textContent)).toEqual([expect.stringContaining('+256')]);
    await typeInto(search()!, 'zzzz');
    expect(document.body.textContent).toContain(t('common.noMatches'));
    await tap(document.body.querySelector('.sheet__backdrop'));
    expect(document.body.querySelector('.choice__search')).toBeNull();
    expect(codeButton().textContent).toBe(before);
    expect(withText(document.body, '[role="option"]', 'zzzz')).toBeUndefined();
  });
});
