// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { runHook, settle } from '../../shared/hookHarness';
import { formatDate, t } from '../../shared/i18n';
import { resetLaunchForTests } from '../../shared/launch';
import { tap, withText } from '../../shared/taps';
import type { CarrierPermit } from './carrier';
import './english';
import { applyReady, blankApply, type ApplyForm } from './logic';
import { rememberPerson } from './api';
import { PermitPanel } from './screens/CarrierHome';
import { ChooseScreen } from './screens/ChooseScreen';
import { HoldNote } from './screens/HoldNote';
import { VisitScreen } from './screens/VisitScreen';
import { usePartnerApp } from './usePartnerApp';

/*
 * 2026-12-26 — SEEBUYGET.COM/PARTNER (the owner: "it should run on SeeBuyGet.com/partner because that would allow us to put marketing and
 * informative content specific for partners on the landing page"; "I recommend that staff can put the partner activities on hold").
 * Held to here: somebody nobody knows here reads the page, and everybody else goes on to signing in as before — a phone that signed in
 * here, the installed app, a link of a notice; the page is one tap away from the sign-in and back; the form is sent only when it can be
 * answered, says what is missing, and shows the reference; and a company on hold reads since when, why, and what goes on.
 */

/** The server, stood in: every call written down; nobody is signed in, and an application gets a reference. */
let calls: Array<{ door: string; body: unknown }> = [];
let refuse = false;
const before = globalThis.fetch;
beforeEach(() => {
  calls = [];
  refuse = false;
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState(null, '', '/partner/');
  resetLaunchForTests();
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const asked = typeof input === 'object' && 'url' in input ? input : null;
    const url = new URL(asked ? asked.url : String(input), 'http://stand.in');
    const door = `${(asked?.method ?? init?.method ?? 'GET').toUpperCase()} ${url.pathname}`;
    calls.push({ door, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
    const [status, body] =
      door === 'POST /v1/sbg/partner-applications'
        ? refuse
          ? [429, { code: 'RATE_LIMITED', status: 429, title: 'Too many', detail: 'Try again in a while.', retryable: true }]
          : [201, { reference: 'SBG-APP-7K2' }]
        : [401, { code: 'UNAUTHORIZED', status: 401, title: 'Signed out', detail: 'Sign in.', retryable: false }];
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
});

let host: HTMLElement | null = null;
afterEach(async () => {
  if (host) await act(async () => render(null, host!));
  host = null;
  document.body.innerHTML = '';
  globalThis.fetch = before;
  vi.unstubAllGlobals();
});
const draw = async (node: ComponentChildren) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => render(node, host!));
  await settle();
  return host;
};
const button = (words: string) => withText(document.body, 'button', words) as HTMLButtonElement | undefined;
const typeInto = async (words: string, value: string) => {
  const el = withText(host!, '.cfield__label', words)!.closest('.cfield')!.querySelector('input, textarea') as HTMLInputElement;
  await act(async () => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

describe('who reads the page, and who goes on to signing in', () => {
  const opened = async () => {
    const app = await runHook(usePartnerApp);
    await settle(20);
    const { phase, step, phone } = app.current.state;
    return { app, at: { phase, step, phone } };
  };

  it('somebody nobody knows here reads it first; signing in is one tap, and the page one tap back', async () => {
    const { app, at } = await opened();
    expect(at.phase).toBe('visit');
    await app.act((a) => a.actions.leavePage());
    expect(app.current.state).toMatchObject({ phase: 'signin', step: 'login', phoneKnown: false });
    await app.act((a) => a.actions.showPage());
    expect(app.current.state.phase).toBe('visit');
    await app.stop();
  });

  it('a phone that signed in here before goes straight to its PIN', async () => {
    rememberPerson('person-1', '+256700000001');
    const { app, at } = await opened();
    expect(at).toEqual({ phase: 'signin', step: 'login', phone: '+256700000001' });
    await app.stop();
  });

  it('so does a link that says so — a notice, our email to a company we go on with — and the installed app', async () => {
    history.replaceState(null, '', '/partner/?go=signin');
    resetLaunchForTests();
    const linked = await opened();
    expect(linked.at.phase).toBe('signin');
    await linked.app.stop();
    history.replaceState(null, '', '/partner/');
    resetLaunchForTests();
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('standalone'), addEventListener: () => undefined, removeEventListener: () => undefined }));
    const installed = await opened();
    expect(installed.at.phase).toBe('signin');
    await installed.app.stop();
  });

  it('the form’s own address opens the page: a place on it is no reason to sign in', async () => {
    history.replaceState(null, '', '/partner/#apply');
    resetLaunchForTests();
    const { app, at } = await opened();
    expect(at.phase).toBe('visit');
    await app.stop();
  });

  it('somebody signed in and in no partner yet finds the page beside the empty list', () => {
    const html = renderToString(<ChooseScreen state={{ memberships: [], phone: '+256700000001', busy: false, error: null } as never} actions={{} as never} />);
    expect(html).toContain(t('partner.land.about'));
  });

  it('the app draws the page for a visitor, and the hold first on Home', () => {
    const app = readFileSync(join('src', 'apps/partner/app.tsx'), 'utf8');
    expect(app).toMatch(/state\.phase === 'visit'\) return[^;]*<VisitScreen onSignIn=\{actions\.leavePage\} \/>/);
    expect(app).toContain("section === 'home' && state.permit?.heldAt ? <HoldNote");
  });
});

describe('the form', () => {
  const full: ApplyForm = { company: 'Nile Couriers', country: 'UG', contact: 'Grace A.', email: 'grace@nile.example', phone: '+256700000001', about: 'Two vans between Kampala and Jinja.', website: '' };

  it('says the first thing that is missing, in the order it is asked; whole, nothing', () => {
    const without = (p: Partial<ApplyForm>) => applyReady({ ...full, ...p });
    expect(applyReady(full)).toBeNull();
    expect(applyReady(blankApply(''))).toBe('partner.land.form.needCompany');
    expect([without({ company: ' ' }), without({ country: '' }), without({ contact: '' }), without({ email: 'grace@' }), without({ phone: '12' }), without({ about: 'Vans.' })]).toEqual([
      'partner.land.form.needCompany',
      'partner.land.form.needCountry',
      'partner.land.form.needContact',
      'partner.land.form.needEmail',
      'partner.land.form.needPhone',
      'partner.land.form.needAbout',
    ]);
  });

  const fill = async () => {
    await typeInto(t('partner.land.form.company'), ' Nile Couriers ');
    await tap(withText(host!, '.cfield__label', t('partner.land.form.country'))!.closest('.cfield')!.querySelector('button'));
    await tap(withText(document.body, '[role="option"]', 'Uganda'));
    await typeInto(t('partner.land.form.contact'), 'Grace A.');
    await typeInto(t('partner.land.form.email'), 'grace@nile.example');
    await typeInto(t('partner.land.form.phone'), '+256700000001');
    await typeInto(t('partner.land.form.about'), 'Two vans between Kampala and Jinja.');
  };

  /** Sent: the button or Enter, which a page turns into the same event. */
  const send = async () => {
    await act(async () => void host!.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await settle();
  };

  it('is sent once it is whole, trimmed and with its language; the reference and where the answer goes are shown in its place', async () => {
    await draw(<VisitScreen onSignIn={() => undefined} />);
    expect(button(t('partner.land.form.send'))!.disabled).toBe(true);
    // Enter in a form that is not whole sends nothing.
    await send();
    expect(calls.filter((c) => c.door.startsWith('POST'))).toEqual([]);
    await fill();
    expect(button(t('partner.land.form.send'))!.disabled).toBe(false);
    await send();
    expect(calls.filter((c) => c.door.startsWith('POST')).map((c) => c.body)).toEqual([
      { company: 'Nile Couriers', country: 'UG', contact: 'Grace A.', email: 'grace@nile.example', phone: '+256700000001', about: 'Two vans between Kampala and Jinja.', locale: 'en' },
    ]);
    expect(host!.querySelector('[role="status"]')!.textContent).toContain('SBG-APP-7K2');
    expect(host!.textContent).toContain(t('partner.land.sent.body', { email: 'grace@nile.example' }));
    expect(host!.querySelector('form')).toBeNull();
  });

  it('refused: said, and nothing typed is lost', async () => {
    refuse = true;
    await draw(<VisitScreen onSignIn={() => undefined} />);
    await fill();
    await send();
    expect(host!.querySelector('form .cerr')).not.toBeNull();
    expect((host!.querySelector('form textarea') as HTMLTextAreaElement).value).toBe('Two vans between Kampala and Jinja.');
  });

  it('the field no person sees is kept from everybody: no tab stop, no name read out', async () => {
    const el = await draw(<VisitScreen onSignIn={() => undefined} />);
    const trap = el.querySelector('input[name="website"]')!;
    expect([trap.getAttribute('tabindex'), trap.getAttribute('aria-hidden'), trap.getAttribute('autocomplete')]).toEqual(['-1', 'true', 'off']);
    expect(readFileSync(join('src', 'apps/partner/partner.css'), 'utf8')).toMatch(/\.pa-land__trap\s*\{/);
  });

  it('the parts of the price are told apart by their number, on the bar and before the words; the tab says what the page is for', async () => {
    const el = await draw(<VisitScreen onSignIn={() => undefined} />);
    expect([...el.querySelectorAll('.pa-split__part')].map((x) => x.textContent)).toEqual(['1', '2', '3']);
    expect(el.querySelectorAll('ol.pa-split__list li')).toHaveLength(3);
    expect(readFileSync(join('src', 'apps/partner/partner.css'), 'utf8')).toMatch(/\.pa-split__list\s*\{[^}]*list-style:\s*decimal/);
    expect(document.title).toBe(t('pages.for.partners.metaTitle'));
  });

  it('signing in is offered at the top and for somebody who is a partner already', async () => {
    const onSignIn = vi.fn();
    await draw(<VisitScreen onSignIn={onSignIn} />);
    await tap(button(t('partner.app.signIn.loginCta')));
    await tap(button(t('partner.land.already')));
    expect(onSignIn).toHaveBeenCalledTimes(2);
  });

  it('answers what companies ask first, with the same words as the public page', async () => {
    const el = await draw(<VisitScreen onSignIn={() => undefined} />);
    for (const n of [1, 2, 3, 4, 5] as const) {
      expect(el.textContent).toContain(t(`pages.for.partners.q${n}`));
      expect(el.textContent).toContain(t(`pages.for.partners.a${n}`));
    }
    expect(el.textContent).toContain(t('pages.for.partners.title'));
    // One heading of the first level, and links to the terms, the data page and the cookies.
    expect(el.querySelectorAll('h1')).toHaveLength(1);
    for (const at of ['terms/', 'privacy/', 'cookies/']) expect([...el.querySelectorAll('a')].some((a) => a.getAttribute('href')?.endsWith(at)), at).toBe(true);
  });
});

describe('on hold', () => {
  const at = '2026-12-26T08:00:00Z';
  it('since when, why in our staff’s words, what goes on, and the office one tap away — as an alert', () => {
    const html = renderToString(<HoldNote at={at} reason="Your insurance policy ran out" office={{ name: 'SeeBuyGet Uganda', phone: '+256414000000', email: 'office@example.org' } as never} />);
    expect(html).toContain('role="alert"');
    for (const said of [t('partner.hold.title', { date: formatDate(at) }), 'Your insurance policy ran out', t('partner.hold.what'), t('partner.hold.answer'), 'tel:+256414000000']) expect(html).toContain(said);
  });

  it('the permission says nothing twice: the hold is said above it, what it says it paid and never came is said here', () => {
    const permit = (pauses: CarrierPermit['pauses']): CarrierPermit => ({ entityId: 'nile', name: 'Nile Couriers', country: 'UG', state: 'given', sells: false, pauses, possible: true, missing: [], agreedAt: at });
    const html = (p: CarrierPermit) => renderToString(<PermitPanel p={p} payDays={7} busy={false} error={null} onAsk={() => undefined} onGo={() => undefined} t={t as never} />);
    expect(html(permit(['hold']))).not.toContain('Why:');
    const denied = html(permit(['denied']));
    expect(denied).toContain(t('partner.sell.why.denied'));
    expect(denied).toContain(t('partner.sell.openPay'));
  });
});
