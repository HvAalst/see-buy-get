// @vitest-environment happy-dom
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { formatDate, t, type MessageKey } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { heldInvitation, keepInvitation, type InvitationView } from '../../shared/invitation';
import './english';
import { FLEET_PAPERS } from './logic';
import { InvitationScreen } from './screens/InvitationScreen';

/*
 * 2026-12-28 — THE PAGE AN INVITATION TO A CONTRACT OPENS ON (the owner: "Make the invitation attractive with images, how it works, the
 * name of the inviter and mention the docs that are needed and that SBG will check it before they can go live"). For each direction: who
 * asks, that we checked them, the four steps with a picture each, the papers, the check, and the one button; the code kept for the app
 * it leads to. And one that is used, over, not known or not read says so, with no button into nothing.
 */
const CODE = 'ABCDEFGHJK';
const carrier: InvitationView = { kind: 'carrier', state: 'open', from: 'Unga Mills', fromCountry: 'KE', to: 'Rift Haulage', until: '2027-01-27T10:00:00.000Z' };
const contract: InvitationView = { kind: 'contract', state: 'open', from: 'Rift Haulage', fromCountry: 'KE', to: 'Unga Mills', until: '2027-01-27T10:00:00.000Z', reference: 'RH-77', startsOn: '2027-01-01', endsOn: '2027-12-31' };

let host: HTMLElement;
const asked: string[] = [];
const server = (status: number, body?: unknown) =>
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(String(url));
    return new Response(JSON.stringify(body ?? {}), { status });
  });
const open = async (search = '?code=ABCDE-FGHJK') => {
  history.replaceState(null, '', `/invitation/${search}`);
  await act(async () => render(<InvitationScreen />, host));
  await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
};
const text = () => (host.textContent ?? '').replace(/\s+/g, ' ');

beforeEach(() => {
  localStorage.clear();
  asked.length = 0;
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

describe('a business asks its carrier', () => {
  it('says who asks and that we checked them, how it works in pictures, the papers, and that we check the fleet before it goes live', async () => {
    server(200, carrier);
    await open();
    expect(host.querySelector('h1')!.textContent).toBe('Unga Mills wants a contract with you');
    expect(text()).toContain(t('home.invitation.checked'));
    expect(text()).toContain('Rift Haulage');
    expect(text()).toContain(t('home.invitation.until', { date: formatDate(carrier.until) }));
    // Four steps, a picture each, and every picture is there to be shown.
    const steps = [...host.querySelectorAll('.inv__steps li')];
    expect(steps).toHaveLength(4);
    for (const img of host.querySelectorAll('img')) expect(existsSync(join('src/apps/home/public', img.getAttribute('src')!)), img.getAttribute('src')!).toBe(true);
    for (const li of steps) expect(li.querySelector('img')).toBeTruthy();
    // The papers are the four the sign-up asks for, by the same words.
    const papers = [...host.querySelectorAll('.inv__papers li')].map((li) => li.textContent);
    expect(papers).toHaveLength(FLEET_PAPERS.length);
    expect(papers).toEqual((['registration', 'licence', 'ownerId', 'address'] as const).map((p) => t(`home.fleet.papers.${p}` as MessageKey)));
    expect(withText(host, 'h2', t('home.invitation.carrier.checkTitle'))).toBeTruthy();
    expect(text()).toContain(t('home.invitation.carrier.check'));
    // No sentence with a hole left in it.
    expect(text()).not.toMatch(/\{\w+\}/);
  });
  it('leads to the fleet’s sign-up, or to the Fleet app of whoever is here already, with the code kept for both', async () => {
    server(200, carrier);
    await open();
    expect(host.querySelector('a.btn--primary')!.getAttribute('href')).toBe('/?join=fleet');
    expect(host.querySelector('.inv__acts a.land__link')!.getAttribute('href')).toBe('/fleet/');
    expect(heldInvitation('carrier')).toBe(CODE);
    // The letters to type by hand, in an app that cannot see what this browser keeps.
    expect(host.querySelector('.inv__letters')!.textContent).toBe('ABCDE-FGHJK');
  });
});

describe('a carrier offers its contract', () => {
  it('says whose, its number and days, and leads to the Business app, where the business’s own two papers are asked', async () => {
    server(200, contract);
    await open();
    expect(host.querySelector('h1')!.textContent).toBe('Rift Haulage offers you a contract');
    expect(host.querySelector('.inv__paper')!.textContent).toBe(`Contract RH-77${formatDate('2027-01-01')} to ${formatDate('2027-12-31')}`);
    expect(host.querySelectorAll('.inv__papers li')).toHaveLength(2);
    expect(host.querySelector('a.btn--primary')!.getAttribute('href')).toBe('/business/');
    expect(withText(host, 'h2', t('home.invitation.contract.checkTitle'))).toBeTruthy();
    expect(heldInvitation('contract')).toBe(CODE);
    expect(text()).not.toMatch(/\{\w+\}/);
  });
});

describe('one that no longer works', () => {
  it('used, or over: said, with what to do; no sign-up button, and the phone lets it go', async () => {
    for (const [state, says, next] of [
      ['used', 'home.invitation.used', 'home.invitation.usedNote'],
      ['ended', 'home.invitation.ended', 'home.invitation.endedNote'],
    ] as const) {
      keepInvitation('carrier', CODE);
      server(200, { ...carrier, state });
      await open();
      expect(text()).toContain(t(says, { date: formatDate(carrier.until) }));
      expect(text()).toContain(t(next, { from: 'Unga Mills' }));
      expect(host.querySelector('a.btn--primary')).toBeNull();
      expect(heldInvitation('carrier')).toBeNull();
      await act(async () => render(null, host));
    }
  });
  it('not known: its letters stand ready to be corrected, and the right code opens it', async () => {
    server(404);
    await open();
    expect(host.querySelector('[role=alert]')!.textContent).toContain(t('home.invitation.gone'));
    const box = host.querySelector('#inv-code') as HTMLInputElement;
    expect(box.value).toBe('ABCDE-FGHJK');
    server(200, carrier);
    await act(async () => {
      box.value = 'kjhgf edcba';
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => void host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
    expect(asked[asked.length - 1]).toMatch(/invitations\/KJHGFEDCBA$/);
    expect(host.querySelector('h1')!.textContent).toBe('Unga Mills wants a contract with you');
    // A reload shows the same one.
    expect(location.search).toBe('?code=KJHGF-EDCBA');
  });
  it('no signal: said as that, never as an invitation that does not exist', async () => {
    server(503);
    await open();
    expect(host.querySelector('[role=alert]')!.textContent).toContain(t('home.invitation.away'));
    expect(text()).not.toContain(t('home.invitation.gone'));
  });
  it('without a code: asks for it, and asks the server nothing', async () => {
    server(200, carrier);
    await open('');
    expect(asked).toEqual([]);
    expect(text()).toContain(t('home.invitation.lede'));
    expect(host.querySelector('[role=alert]')).toBeNull();
    await tap(host.querySelector('button[type=submit]'));
    expect(asked).toEqual([]);
  });
});
