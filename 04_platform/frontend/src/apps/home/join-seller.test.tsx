// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { readDeviceKey, saveDeviceKey } from '../../shared/account/pin';
import './english';
import { readJoinLater } from './joinMemory';
import { JoinScreen } from './screens/JoinScreen';
import { LaterBox } from './screens/LaterBox';
import { useHomeApp } from './useHomeApp';

/*
 * 2026-12-30 — SOMEBODY WHO SELLS IN CHATS SIGNS UP (the owner: "make it accessible for social sellers"), tapped through on the front
 * page with a stand-in server. Whoever chose Store is asked how they sell. In chats: a number and its code, the name their buyers know,
 * a PIN with a recovery email behind it — then the Store app, which finds who they are and is left no PIN and no token. In a web shop:
 * the steps a store always had. A number that is a web shop's is refused where it is typed, and signs in nobody after that.
 */
const PHONE = '+254712000123';
const AGREED = { versions: { terms: 1, privacy: 1, cookies: 1 }, country: 'KE' };
type Reply = { body?: unknown; status?: number };
type Call = { path: string; body: Record<string, unknown>; bearer: string | null };

let host: HTMLElement;
let calls: Call[];
let answers: Record<string, (body: Record<string, unknown>) => Reply>;
let page: ReturnType<typeof useHomeApp>;

function Page() {
  page = useHomeApp();
  return page.state.screen === 'join' ? <JoinScreen state={page.state} actions={page.actions} /> : <p>front</p>;
}
const settle = (ms = 10) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const asked = (path: string) => calls.filter((c) => c.path.endsWith(path));
const title = () => host.querySelector('h1')?.textContent;
const button = (words: string) => withText(host, 'button', words) as HTMLButtonElement | undefined;
const set = (p: Parameters<typeof page.actions.setForm>[0]) => act(async () => page.actions.setForm(p));
const way = (sells: 'chat' | 'web') => host.querySelector(`[data-sells="${sells}"]`) as HTMLButtonElement | null;
const joinAs = () => button(t('home.join.joinAs', { role: t('home.role.seller.labelLower') }))!;
const type = (id: string, value: string) =>
  act(async () => {
    const el = document.getElementById(id) as HTMLInputElement;
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
/** Every step named in the bar at the top, in order. */
const named = () => [...host.querySelectorAll('.steps__list > li')].map((li) => li.querySelector('span:not(.steps__mark)')?.textContent);
const open = async () => {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => render(<Page />, host));
};
const close = async () => {
  await act(async () => render(null, host));
  host.remove();
};
/** A number nobody has yet, from the question to the name. */
const toTheName = async () => {
  await tap(way('chat')!);
  await set({ country: 'KE', phone: PHONE });
  await tap(button(t('home.join.phone.cta')));
  await settle();
  await set({ code: '482913' });
  await tap(button(t('home.join.code.cta')));
  await settle();
};

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  calls = [];
  answers = {
    '/auth/phone/request': () => ({ body: { sent: true } }),
    '/auth/phone/verify': () => ({ body: { verified: true } }),
    '/identity/enroll': (b) => (b.email ? { status: 201, body: { token: { access_token: 'tok_new' }, device: 'dvc_new' } } : { status: 400, body: { code: 'FIELD_REQUIRED', params: { field: 'email' } } }),
    '/identity/login': (b) => (b.pin === '48261' ? { body: { token: { access_token: 'tok_known' } } } : { status: 401, body: { code: 'AUTH_FAILED' } }),
    '/vendors/signups': () => ({ status: 201, body: { vendorId: 'ven_7f3a', did: 'did:glos:vendor:7f3a' } }),
    '/join/steps': () => ({ body: { ok: true } }),
  };
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input), 'http://stand-in.test');
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    calls.push({ path: url.pathname, body, bearer: new Headers(init?.headers).get('authorization') });
    const key = Object.keys(answers).find((k) => url.pathname.endsWith(k));
    if (!key) return new Promise<Response>(() => undefined);
    const r = answers[key](body);
    return new Response(JSON.stringify(r.body ?? null), { status: r.status ?? 200, headers: { 'content-type': 'application/json' } });
  });
  await open();
  await act(async () => page.actions.startJoin('vendor'));
});
afterEach(async () => {
  await close();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('how do you sell?', () => {
  it('is the first thing a store is asked: two answers, each with a sign and what it gives, and no steps over it yet', () => {
    expect(title()).toBe(t('home.join.how.title'));
    for (const [w, head, sub] of [
      ['chat', 'home.join.how.chat', 'home.join.how.chatSub'],
      ['web', 'home.join.how.web', 'home.join.how.webSub'],
    ] as const) {
      expect(way(w)!.textContent).toBe(t(head) + t(sub));
      expect(way(w)!.querySelector('.row__ic svg')).toBeTruthy();
    }
    expect(t('home.join.how.chat')).toContain('Telegram, TikTok, Instagram, WhatsApp');
    expect(host.querySelector('.steps--pinned')).toBeNull();
    // Nothing is typed yet, so there is nothing to finish later.
    expect(host.querySelector('[data-finish-later]')).toBeNull();
  });

  it('is asked of a store only', async () => {
    for (const id of ['driver', 'pudo', 'mdp', 'fleet']) {
      await act(async () => page.actions.startJoin(id as never));
      expect([id, page.state.step]).toEqual([id, 'phone']);
    }
  });

  it('Back from the number is back to it, and from it out of the sign-up; the other answer changes the steps and keeps what was typed', async () => {
    await tap(way('chat')!);
    await set({ country: 'KE', phone: PHONE });
    expect(page.state.role?.kind).toBe('seller');
    await act(async () => page.actions.back());
    expect([page.state.step, title()]).toEqual(['how', t('home.join.how.title')]);

    await tap(way('web')!);
    expect([page.state.role?.kind, page.state.step, page.state.form.phone, page.state.form.country]).toEqual(['vendor', 'phone', PHONE, 'KE']);
    expect(named()).toEqual([t('home.join.steps.phone'), t('home.join.steps.code'), t('home.join.steps.aboutPlace', { place: t('home.role.vendor.appNoun') }), t('home.join.steps.login')]);
    // Its lines are a web shop's own: it signs in with an email address and a password.
    expect(host.textContent).toContain(t('home.join.phone.ledeStore'));
    expect(host.textContent).toContain(t('home.join.ready.vendor'));
    await tap(button(t('home.join.phone.cta')));
    await settle();
    await set({ code: '482913' });
    await tap(button(t('home.join.code.cta')));
    await settle();
    expect(page.state.step).toBe('about');
    expect(document.getElementById('seller-name')).toBeNull();
    expect(asked('/vendors/signups')).toEqual([]);

    await act(async () => page.actions.revisit('phone'));
    await act(async () => page.actions.back());
    await act(async () => page.actions.back());
    expect(page.state.screen).not.toBe('join');
  });
});

describe('a seller in chats, from the question to the Store app', () => {
  it('a number, its code, the name, a PIN and a recovery email — made under their own sign-in, and handed to the Store app', async () => {
    localStorage.setItem('glos-vendor-email', 'old@webshop.example');
    await tap(way('chat')!);
    expect(host.textContent).toContain(t('home.join.phone.ledeSeller'));
    expect(host.textContent).toContain(t('home.join.ready.seller'));
    expect(named()).toEqual([t('home.join.steps.phone'), t('home.join.steps.code'), t('home.join.steps.sellerName'), t('home.join.steps.pin')]);
    expect(host.innerHTML).toContain('step 1 of 4');
    await act(async () => page.actions.back());
    await toTheName();

    expect([page.state.step, title()]).toEqual(['about', t('home.join.steps.sellerName')]);
    expect(host.innerHTML).toContain('step 3 of 4');
    expect(host.querySelector('label[for="seller-name"]')!.textContent).toBe(t('home.join.seller.name'));
    // A name is asked, and nothing else: no address, no ID number, no papers.
    expect(host.querySelectorAll('.card input, .card select, .card textarea')).toHaveLength(1);
    expect(button(t('home.continue'))!.disabled).toBe(true);
    await type('seller-name', ' H ');
    expect(button(t('home.continue'))!.disabled).toBe(true);
    await type('seller-name', '  Hana Shoes ');
    await tap(button(t('home.continue')));

    expect([page.state.step, title()]).toEqual(['pin', t('home.join.pin.titleDriver')]);
    await set({ pin: '48261' });
    // The texts are agreed to where the account is made.
    expect(joinAs().disabled).toBe(true);
    expect(host.textContent).toContain(t('agreement.needed'));
    await set({ agreement: AGREED as never });
    await tap(joinAs());
    await settle();
    // The first PIN wants an address behind it: asked on the same step, not said as an error.
    expect([page.state.step, page.state.pinEmail, page.state.error, title()]).toEqual(['pin', 'first', null, t('home.join.pin.emailTitle')]);
    expect(asked('/vendors/signups')).toEqual([]);
    await set({ recoveryEmail: 'hana@example.com', recoveryCode: '654321' });
    await tap(joinAs());
    await settle();

    expect(asked('/identity/enroll').slice(-1)[0].body).toMatchObject({ phone: PHONE, pin: '48261', email: 'hana@example.com', emailCode: '654321', agreement: AGREED });
    const [made, ...more] = asked('/vendors/signups');
    expect(more).toEqual([]);
    expect([made.body, made.bearer]).toEqual([{ phone: PHONE, name: 'Hana Shoes', country: 'KE', agreement: AGREED }, 'Bearer tok_new']);
    // The way of a web shop was not taken.
    expect(calls.some((c) => c.path.endsWith('/v1/sbg/vendors'))).toBe(false);

    expect([page.state.step, title()]).toEqual(['done', t('home.join.done.title')]);
    expect(host.textContent).toContain(t('home.join.done.ledeWelcome', { name: 'Hana Shoes' }));
    for (const k of ['home.join.done.seller1', 'home.join.done.seller2', 'home.join.done.seller3', 'home.join.done.seller4'] as const) expect(host.textContent).toContain(t(k));
    // A web shop's last screen is another one: no shop system to connect.
    expect(host.innerHTML).not.toContain('go=connect');
    expect(host.querySelector('.scr__cta a.btn')!.getAttribute('href')).toBe('/vendor/?go=store');

    // What the Store app opens on: who they are and their number, and nothing that opens the account.
    expect(['glos-seller-did', 'glos-seller-phone', 'glos-vendor-id', 'glos-vendor-email'].map((k) => localStorage.getItem(k))).toEqual(['did:glos:vendor:7f3a', PHONE, 'ven_7f3a', null]);
    expect(readDeviceKey(PHONE)).toBe('dvc_new');
    const left = [localStorage, sessionStorage].flatMap((s) => Array.from({ length: s.length }, (_, i) => `${s.key(i)}=${s.getItem(s.key(i)!)}`)).join('\n');
    expect(left).toContain('glos-seller-did');
    expect(left).not.toMatch(/tok_new|48261|654321/);
  });

  it('nothing in it says that we hold their money', () => {
    const words = (['how.chatSub', 'seller.lede', 'phone.ledeSeller', 'ready.seller', 'done.seller1', 'done.seller2', 'done.seller3', 'done.seller4'] as const).map((k) => t(`home.join.${k}`)).join(' ');
    expect(words).toContain('They pay you, not us');
    expect(words).not.toMatch(/escrow|deposit|guarantee|protected|safe payment|refund|please|!/i);
  });

  it('each step is counted once, as a store’s, with the one gone on from — and the question is not', async () => {
    await toTheName();
    await type('seller-name', 'Hana Shoes');
    await tap(button(t('home.continue')));
    await set({ pin: '48261', agreement: AGREED as never });
    await tap(joinAs());
    await settle();
    await set({ recoveryEmail: 'hana@example.com', recoveryCode: '654321' });
    await tap(joinAs());
    await settle();
    expect(asked('/join/steps').map((c) => [c.body.role, c.body.step, c.body.after])).toEqual([
      ['vendor', 'phone', undefined],
      ['vendor', 'code', 'phone'],
      ['vendor', 'about', 'code'],
      ['vendor', 'pin', 'about'],
      ['vendor', 'done', 'pin'],
    ]);
  });
});

describe('a number that has its account', () => {
  it('on this phone: no code, the name, the PIN they have — and selling is added to it', async () => {
    saveDeviceKey(PHONE, 'dvc_here');
    await tap(way('chat')!);
    await set({ country: 'KE', phone: PHONE });
    expect(host.querySelector('[data-number-known]')?.textContent).toBe(t('home.join.phone.known'));
    await tap(button(t('home.join.pin.cta')));
    expect(page.state.step).toBe('about');
    await type('seller-name', 'Hana Shoes');
    await tap(button(t('home.continue')));
    expect(title()).toBe(t('home.join.pin.titleSame'));
    expect(host.textContent).toContain(t('account.carry.samePin'));
    await set({ pin: '59372', agreement: AGREED as never });
    await tap(joinAs());
    await settle();
    // A wrong PIN is refused where it is typed, and makes nothing.
    expect([page.state.step, page.state.error?.code, asked('/vendors/signups').length]).toEqual(['pin', 'AUTH_FAILED', 0]);
    await set({ pin: '48261' });
    await tap(joinAs());
    await settle();
    expect(page.state.step).toBe('done');
    expect([asked('/auth/phone/request').length, asked('/identity/enroll').length]).toEqual([0, 0]);
    expect(asked('/vendors/signups').map((c) => [c.bearer, c.body.name])).toEqual([['Bearer tok_known', 'Hana Shoes']]);
  });

  it('the same number in a web shop asks its code: a web shop has no PIN', async () => {
    saveDeviceKey(PHONE, 'dvc_here');
    await tap(way('web')!);
    await set({ country: 'KE', phone: PHONE });
    expect(host.querySelector('[data-number-known]')).toBeNull();
    expect(button(t('home.join.phone.cta'))).toBeTruthy();
  });
});

describe('a number that is a web shop’s already', () => {
  const SAID = 'This number belongs to the store Kilimani Books. Sign in there with its email address and password';
  const refused = async () => {
    answers['/vendors/signups'] = () => ({ status: 409, body: { code: 'DUPLICATE', message: SAID, params: { field: 'phone' } } });
    saveDeviceKey(PHONE, 'dvc_here');
    await tap(way('chat')!);
    await set({ country: 'KE', phone: PHONE });
    await tap(button(t('home.join.pin.cta')));
    await type('seller-name', 'Hana Shoes');
    await tap(button(t('home.continue')));
    await set({ pin: '48261', agreement: AGREED as never });
    await tap(joinAs());
    await settle();
  };

  it('is told at the number, in the server’s own sentence, with the way to its app — and nothing is handed over', async () => {
    await refused();
    expect([page.state.step, page.state.error?.code]).toEqual(['phone', 'DUPLICATE']);
    expect(host.textContent).toContain(SAID);
    expect(button(t('home.join.done.openApp', { name: t('home.role.vendor.appNoun') }))).toBeTruthy();
    expect(['glos-seller-did', 'glos-seller-phone', 'glos-vendor-id'].map((k) => localStorage.getItem(k))).toEqual([null, null, null]);
    // What they typed is still there.
    expect([page.state.form.phone, page.state.form.displayName]).toEqual([PHONE, 'Hana Shoes']);
  });

  it('another number asks its own code, and is made under its own sign-in — never under the first one’s', async () => {
    await refused();
    expect(page.state.person).toBeNull();
    answers['/vendors/signups'] = () => ({ status: 201, body: { vendorId: 'ven_2', did: 'did:glos:vendor:2' } });
    await set({ phone: '+254712000999' });
    await tap(button(t('home.join.phone.cta')));
    await settle();
    expect(host.textContent).not.toContain(SAID);
    await set({ code: '482913' });
    await tap(button(t('home.join.code.cta')));
    await settle();
    expect(page.state.step).toBe('about');
    await tap(button(t('home.continue')));
    await set({ pin: '48261' });
    await tap(joinAs());
    await settle();
    await set({ recoveryEmail: 'hana@example.com', recoveryCode: '654321' });
    await tap(joinAs());
    await settle();
    expect(asked('/vendors/signups').slice(-1)[0]).toMatchObject({ bearer: 'Bearer tok_new', body: { phone: '+254712000999' } });
    expect([page.state.step, localStorage.getItem('glos-seller-phone')]).toEqual(['done', '+254712000999']);
  });

  it('a check of the number that is gone goes back to the number too', async () => {
    await refused();
    answers['/vendors/signups'] = () => ({ status: 400, body: { code: 'PHONE_NOT_VERIFIED' } });
    await tap(button(t('home.join.pin.cta')));
    await tap(button(t('home.continue')));
    await set({ pin: '48261' });
    await tap(joinAs());
    await settle();
    expect([page.state.step, page.state.error?.code, page.state.person]).toEqual(['phone', 'PHONE_NOT_VERIFIED', null]);
  });
});

describe('a sign-up that is not finished in one go', () => {
  it('“Finish later” keeps that they sell in chats, says so on the front page, and goes on as that — counted as one sign-up', async () => {
    await toTheName();
    await type('seller-name', 'Hana Shoes');
    await act(async () => page.actions.finishLater());
    expect(page.state.later).toMatchObject({ roleId: 'vendor', sells: 'chat' });
    expect(readJoinLater()).toMatchObject({ roleId: 'vendor', step: 'about', form: { sells: 'chat', displayName: 'Hana Shoes' } });
    const box = document.createElement('div');
    document.body.appendChild(box);
    await act(async () => render(<LaterBox later={page.state.later!} onGoOn={() => undefined} onRemove={() => undefined} />, box));
    expect(box.textContent).toContain(t('home.role.seller.labelLower'));
    await act(async () => render(null, box));

    await close();
    await open();
    expect(page.state.later).toMatchObject({ roleId: 'vendor', sells: 'chat' });
    calls = [];
    await act(async () => page.actions.goOnLater());
    // The number again, with the rest filled in — never the question again.
    expect([page.state.step, page.state.role?.kind, page.state.form.displayName]).toEqual(['phone', 'seller', 'Hana Shoes']);
    await act(async () => page.actions.revisit('about'));
    expect(asked('/join/steps')).toEqual([]);
    await act(async () => page.actions.revisit('pin'));
    expect(asked('/join/steps').map((c) => [c.body.step, c.body.after])).toEqual([['pin', 'about']]);
  });

  it('the page thrown away by the phone comes back at the step, as a seller in chats', async () => {
    await toTheName();
    await type('seller-name', 'Hana Shoes');
    await act(async () => void window.dispatchEvent(new Event('pagehide')));
    await close();
    await open();
    await settle();
    expect([page.state.screen, page.state.role?.kind, page.state.step, page.state.form.displayName]).toEqual(['join', 'seller', 'about', 'Hana Shoes']);
  });
});
