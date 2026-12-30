// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { LOCALE_ENDONYMS, getLocale, setLocale, t } from '../../shared/i18n';
import { dropDriverInvite, heldDriverInvite, type DriverInvitationView } from '../../shared/driverInvite';
import { tap, withText } from '../../shared/taps';
import './english';
import { choosePin } from './api';
import { InviteElsewhere } from './screens/InviteElsewhere';
import { SignInScreen } from './screens/SignInScreen';
import { WelcomeScreen, type WelcomeScreenProps } from './screens/WelcomeScreen';

/*
 * 2026-12-30 — THE FIRST TIME IN THE DRIVER APP, FROM THE OFFICE'S INVITATION, tapped through (the owner: "We must keep the onboarding
 * friction low for them since they might be less literate. from changing language, to … actualy start using the app").
 */
const CODE = 'ABCDEFGHJK';
const PHONE = '+254700000417';
const open: DriverInvitationView = { state: 'open', name: 'Amina', fleet: 'Example Haulage', phoneEnding: '417', again: false, until: '2027-01-13T10:00:00.000Z' };

let host: HTMLElement;
let asked: Array<{ method: string; path: string; body: Record<string, unknown> }>;
/** What each door answers: a status and a body; null is no signal. */
let doors: Record<string, [number, unknown] | null>;

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const say = (key: Parameters<typeof t>[0], params?: Record<string, string>) => t(key, params);
const shown = () => host.textContent ?? '';
const step = () => host.querySelector('[data-welcome]')?.getAttribute('data-welcome');
const type = async (id: string, digits: string) => {
  const box = host.querySelector<HTMLInputElement>(`#${id}`)!;
  await act(async () => {
    box.value = digits;
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
};
const go = async () => {
  await act(async () => void host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  await settle();
};
const button = (words: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(words));

const mount = async (over: Partial<WelcomeScreenProps> = {}) => {
  const props = {
    invite: { code: CODE, lang: 'en' as const },
    onPhoneConfirmed: vi.fn(),
    onSetPin: vi.fn(async () => 'ok' as const),
    onSignIn: vi.fn(async () => true),
    onDone: vi.fn(),
    onLeave: vi.fn(),
    error: null,
    ...over,
  };
  await act(async () => render(<WelcomeScreen {...props} />, host));
  await settle();
  return props;
};

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  asked = [];
  doors = {
    '': [200, open],
    '/ways': [200, { ways: ['sms'] }],
    '/code': [200, { sent: true, via: 'sms' }],
    '/confirm': [200, { phone: PHONE, hasPin: false, again: false }],
  };
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input), 'https://example.com');
    const raw = typeof init?.body === 'string' ? init.body : input instanceof Request ? await input.clone().text() : '';
    const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
    asked.push({ method, path: url.pathname, body: raw ? JSON.parse(raw) : {} });
    const rest = url.pathname.split(`/driver-invites/${CODE}`)[1];
    const answer = rest === undefined ? ([200, {}] as [number, unknown]) : doors[rest];
    if (answer === null || answer === undefined) throw new TypeError('no signal');
    return new Response(JSON.stringify(answer[1]), { status: answer[0], headers: { 'content-type': answer[0] < 400 ? 'application/json' : 'application/problem+json' } });
  });
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  setLocale('en');
  localStorage.clear();
  dropDriverInvite();
});

describe('an invitation of the office, opened', () => {
  it('asks the language first where nobody said one, each in its own letters, and goes on in it', async () => {
    localStorage.clear();
    await mount({ invite: { code: CODE } });
    expect(step()).toBe('lang');
    await tap(withText(host, 'button', LOCALE_ENDONYMS.sw) ?? button(say('common.otherLanguages')));
    if (step() === 'lang') await tap(withText(host, 'button', LOCALE_ENDONYMS.sw));
    await settle();
    expect(getLocale()).toBe('sw');
    expect(step()).toBe('hello');
  });

  it('says who invites them and the four things to do, each with a picture; and goes from the code to the digits to in, with no number and no email typed', async () => {
    const p = await mount();
    expect(shown()).toContain(say('driver.welcome.title', { fleet: 'Example Haulage' }));
    expect(host.querySelectorAll('.welcome__step svg')).toHaveLength(4);
    expect(host.querySelectorAll('input')).toHaveLength(0);

    await go();
    expect(step()).toBe('code');
    expect(shown()).toContain('417');
    // The last digit is the tap.
    await type('welcome-code', '424242');
    expect(asked.find((a) => a.path.endsWith('/confirm'))?.body).toEqual({ otp: '424242' });
    expect(p.onPhoneConfirmed).toHaveBeenCalledWith(PHONE);
    expect(step()).toBe('pin');

    // One that is easy to guess is not taken: said, and the button stays shut.
    await type('welcome-pin', '12345');
    await go();
    expect(p.onSetPin).not.toHaveBeenCalled();
    await type('welcome-pin', '73915');
    await go();
    expect(p.onSetPin).toHaveBeenCalledWith(PHONE, '', '73915', undefined);
    expect(p.onDone).toHaveBeenCalledTimes(1);
    expect(shown()).not.toContain('@');
  });

  it('says a wrong code is wrong and leaves the boxes empty for the next try', async () => {
    doors['/confirm'] = [400, { type: 'about:blank', title: 'Not right', status: 400, code: 'VALIDATION', detail: 'That code is not right', retryable: false }];
    const p = await mount();
    await go();
    await type('welcome-code', '111111');
    expect(step()).toBe('code');
    expect(host.querySelector<HTMLInputElement>('#welcome-code')!.value).toBe('');
    expect(host.querySelector('[role="alert"], .errnote, .note')).not.toBeNull();
    expect(p.onPhoneConfirmed).not.toHaveBeenCalled();
  });

  it('has one way on, a new code, where the number has to be confirmed again', async () => {
    await mount({ error: { status: 403, code: 'PHONE_NOT_VERIFIED', title: 'x', detail: 'Confirm your number again.', retryable: false } });
    await go();
    await type('welcome-code', '424242');
    expect(step()).toBe('pin');
    const main = [...host.querySelectorAll('.btn--primary')];
    expect(main.map((b) => b.textContent)).toEqual([say('driver.welcome.newCode')]);
    await tap(main[0] as HTMLElement);
    await settle();
    expect(step()).toBe('code');
    expect(host.querySelectorAll('.btn--primary')).toHaveLength(1);
  });

  it('asks somebody who has five digits already for those, and lets them choose new ones where they are lost', async () => {
    doors['/confirm'] = [200, { phone: PHONE, hasPin: true, again: false }];
    const p = await mount();
    await go();
    await type('welcome-code', '424242');
    expect(step()).toBe('known');
    await type('welcome-known', '61842');
    await go();
    expect(p.onSignIn).toHaveBeenCalledWith(PHONE, '61842');
    expect(p.onDone).toHaveBeenCalledTimes(1);
    await tap(button(say('driver.welcome.known.lost')));
    expect(step()).toBe('pin');
  });

  it('lets somebody in again on a new phone: two things to do, and new digits, not the old ones', async () => {
    doors[''] = [200, { ...open, again: true }];
    doors['/confirm'] = [200, { phone: PHONE, hasPin: true, again: true }];
    await mount();
    expect(shown()).toContain(say('driver.welcome.titleAgain'));
    expect(host.querySelectorAll('.welcome__step')).toHaveLength(2);
    await go();
    await type('welcome-code', '424242');
    expect(step()).toBe('pin');
  });

  it('gives way to the ordinary sign-in, with why, where it lets nobody in; with no signal it can be tried again', async () => {
    for (const state of ['used', 'ended'] as const) {
      doors[''] = [200, { ...open, state }];
      const p = await mount();
      expect(p.onLeave).toHaveBeenCalledWith(state);
      await act(async () => render(null, host));
    }
    doors[''] = [404, { type: 'about:blank', title: 'Not found', status: 404, code: 'NOT_FOUND', detail: 'x', retryable: false }];
    const gone = await mount();
    expect(gone.onLeave).toHaveBeenCalledWith('unknown');
    await act(async () => render(null, host));

    doors[''] = null;
    const p = await mount();
    expect(shown()).toContain(say('driver.welcome.away'));
    expect(p.onLeave).not.toHaveBeenCalled();
    doors[''] = [200, open];
    await tap(button(say('driver.welcome.tryAgain')));
    await settle();
    expect(step()).toBe('hello');
    await tap(button(say('driver.welcome.otherWay')));
    expect(p.onLeave).toHaveBeenCalledWith();
  });

  it('is the driver’s way back in with a new PIN: its code goes along to the door that keeps it', async () => {
    localStorage.setItem('sbg.driverInvite', JSON.stringify({ code: CODE, at: Date.now() }));
    await choosePin(PHONE, '73915');
    expect(asked.find((a) => a.path.endsWith('/identity/enroll'))?.body).toMatchObject({ phone: PHONE, pin: '73915', driverInvite: CODE });
    dropDriverInvite();
    asked = [];
    await choosePin(PHONE, '73915');
    expect(asked.find((a) => a.path.endsWith('/identity/enroll'))?.body).not.toHaveProperty('driverInvite');
  });
});

describe('the ordinary sign-in', () => {
  const signIn = async (over: Record<string, unknown>) => {
    await act(async () => render(<SignInScreen onSignIn={async () => true} onSendCode={(async () => null) as never} onSetPin={(async () => 'ok') as never} onPhoneConfirmed={() => undefined} error={null} {...over} />, host));
    await settle();
  };
  it('says why the invitation opened nothing, and what to do', async () => {
    await signIn({ inviteOver: 'used' });
    expect(shown()).toContain(say('driver.welcome.over.used'));
    expect(shown()).toContain(say('driver.welcome.over.usedDetail'));
    await signIn({ inviteOver: 'ended' });
    expect(shown()).toContain(say('driver.welcome.over.ended'));
    expect(shown()).toContain(say('driver.welcome.over.detail'));
  });
  it('says, in the server’s own words, that their office lets them in again', async () => {
    await signIn({ error: { status: 403, code: 'FORBIDDEN', title: 'x', detail: 'Ask Example Haulage for a new invitation.', params: { field: 'pin', why: 'ask-fleet' }, retryable: false } });
    expect(shown()).toContain('Ask Example Haulage for a new invitation.');
  });
});

describe('an invitation opened where somebody is signed in', () => {
  const hold = () => localStorage.setItem('sbg.driverInvite', JSON.stringify({ code: CODE, at: Date.now() }));
  const signedIn = async (name: string) => {
    const onSignOut = vi.fn();
    await act(async () => render(<InviteElsewhere name={name} onSignOut={onSignOut} />, host));
    await settle();
    return onSignOut;
  };
  it('is put away without a word where it is their own', async () => {
    hold();
    await signedIn('Amina');
    expect(shown()).toBe('');
    expect(heldDriverInvite()).toBeNull();
  });
  it('says whose it is, and hands the phone over in one tap', async () => {
    hold();
    const onSignOut = await signedIn('Bekele');
    expect(shown()).toContain(say('driver.welcome.elsewhere.title', { name: 'Amina', fleet: 'Example Haulage' }));
    await tap(button(say('driver.welcome.elsewhere.go', { name: 'Amina' })));
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(heldDriverInvite()).toMatchObject({ code: CODE });
  });
});

describe('the frame around it', () => {
  it('draws the welcome in place of the sign-in with no install strip over it, and what comes after it once the agreement is settled', () => {
    const app = readFileSync('src/apps/driver/app.tsx', 'utf8').replace(/\r\n/g, '\n');
    expect(app).toContain('{invited ? null : <AppLayer app="driver" chats={null} />}');
    expect(app).toMatch(/onDone=\{\(\) => \{\s*dropDriverInvite\(\);/);
    expect(app).toMatch(/firstDay && agreed/);
  });
});
