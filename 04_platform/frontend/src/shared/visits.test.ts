// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEVICE_APPS } from '../apps/home/logic';
import { setCountedHere } from './counting';
import { SIGNED_IN_KEYS, signedInHere } from './signedInHere';
import { forgetSteps, sendSteps, startSteps } from './steps';
import { VISIT_AS, VISIT_FROM, VISIT_LANDED, VISIT_STAGES, VISIT_TAPS, cameFrom, carryOnVisit, forgetVisit, landedOn, startVisit, startVisitIn, visitBegan, visitBooked, visitFinished, visitWentOn } from './visits';

/*
 * 2026-12-28 — VISITS TO OUR SITE (visits.ts). What these hold: each step of a visit is counted once, and never one without the steps before it; what
 * leaves the phone are words of our own lists and numbers; a visit goes on over a link to another page of ours, by its address alone; nothing is
 * written on the phone; and a page opened afresh, a paper somebody holds, or somebody who works with us is no new visitor.
 */
const SITE = 'https://seebuyget.com';
type Sum = { at: string; from: string; landed: string; first?: string; as?: string; n: number };
let sent: Array<{ visits?: Sum[] }>;

const at = (path: string, referrer = '') => {
  (window as unknown as { happyDOM: { setURL: (u: string) => void } }).happyDOM.setURL(`${SITE}${path}`);
  Object.defineProperty(document, 'referrer', { configurable: true, value: referrer });
};
/** A page of ours opens: nothing is remembered but what its address says. */
const open = (path: string, referrer = '', more: { known?: boolean; installed?: boolean } = {}) => {
  forgetVisit();
  at(path, referrer);
  startVisit({ path: new URL(`${SITE}${path}`).pathname, known: false, installed: false, ...more });
};
/** The Send or the Shop app opens in a browser: by somebody new there, or not. */
const openIn = (app: 'send' | 'shop', address: string, referrer = '', newcomer = true) => {
  forgetVisit();
  at(address, referrer);
  startVisitIn(app, () => newcomer);
};
const counted = async () => {
  sent = [];
  await sendSteps();
  return (sent[0]?.visits ?? []).map(({ at: stage, from, landed, first, as, n }) => [stage, from, landed, first, as, n].filter((x) => x !== undefined).join(' '));
};
const click = (selector: string) => {
  const e = new MouseEvent('click', { bubbles: true, cancelable: true });
  document.querySelector(selector)!.dispatchEvent(e);
  return e;
};

beforeEach(() => {
  // The page of the test stays where it is: this browser follows a link before the page has heard of the tap, and no real one does.
  Object.assign((window as unknown as { happyDOM: { settings: { navigation: object } } }).happyDOM.settings.navigation, { disableMainFrameNavigation: true, disableFallbackToSetURL: true });
  forgetSteps();
  sent = [];
  localStorage.clear();
  sessionStorage.clear();
  startSteps({ baseUrl: 'https://x', clientId: 'home/v1', headers: () => ({}), fetch: (async (_: string, init: RequestInit) => {
    sent.push(JSON.parse(init.body as string));
    return new Response('{"counting":true}', { status: 200 });
  }) as unknown as typeof fetch });
  document.body.innerHTML = `
    <p id="words">Send a parcel</p>
    <a id="send" href="/send/" data-tap="send"><span id="in-send">Send</span></a>
    <section data-tap="question"><button id="ask" type="button">What does it cost?</button></section>
    <a id="plain" href="/help/start/">Read this</a>
    <a id="here" href="#earn" data-tap="earn">Earn</a>
    <a id="driver" href="/driver/">Driver app</a>
    <a id="away" href="https://example.org/">Another site</a>
    <a id="tab" href="/help/" target="_blank">Help</a>`;
});
afterEach(() => {
  forgetVisit();
  forgetSteps();
  vi.unstubAllGlobals();
  setCountedHere(true);
});

describe('where they came from, in groups', () => {
  const from = (referrer: string, search = '', installed = false) => cameFrom({ referrer, search, installed });

  it('an assistant, a chat or social app, a search engine, another site; or nothing known', () => {
    expect(['https://chatgpt.com/', 'https://www.perplexity.ai/search', 'https://gemini.google.com/app'].map((r) => from(r))).toEqual(['ai', 'ai', 'ai']);
    expect(['https://l.facebook.com/', 'https://t.co/x', 'android-app://com.whatsapp/', 'https://web.telegram.org/', 'https://lnkd.in/x'].map((r) => from(r))).toEqual(['social', 'social', 'social', 'social', 'social']);
    expect(['https://www.google.com/', 'https://google.co.ke/', 'https://www.bing.com/', 'android-app://com.google.android.googlequicksearchbox/'].map((r) => from(r))).toEqual(['search', 'search', 'search', 'search']);
    // An email opened in the browser is another site, and no search.
    expect(['https://mail.google.com/', 'https://www.nation.africa/', 'https://notgoogle.com/', 'https://mygoogle.com/'].map((r) => from(r))).toEqual(['site', 'site', 'site', 'site']);
    expect([from(''), from('', '', true), from('not an address')]).toEqual(['direct', 'icon', 'direct']);
  });

  it('what the address itself says goes first: a poster or an advertisement of ours, an invitation, an assistant that names itself', () => {
    expect(from('https://www.google.com/', '?via=poster')).toBe('poster');
    expect(from('', '?via=ad')).toBe('ad');
    expect([from('https://www.google.com/', '?gclid=1'), from('', '?utm_source=facebook&utm_medium=paid')]).toEqual(['ad', 'ad']);
    expect(from('android-app://com.whatsapp/', '?invite=abc')).toBe('invite');
    expect([from('', '?utm_source=chatgpt.com'), from('', '?utm_source=facebook'), from('', '?utm_source=newsletter')]).toEqual(['ai', 'social', 'direct']);
  });
});

describe('the page they came in on', () => {
  it('by its address', () => {
    expect(['/', '/help/start/', '/towns/kisii/', '/directory/ke/', '/for/fleets/', '/cookies/', '/@mama-njeri', '/x'].map((p) => landedOn(p))).toEqual(['front', 'help', 'town', 'directory', 'about', 'about', 'profile', 'other']);
    expect([landedOn('/', '?join=driver'), landedOn('/', '?go=agents')]).toEqual(['join', 'other']);
  });

  it('whoever holds a paper, an email’s link or a store’s address is no visitor', () => {
    // 2026-12-30 — a legal adviser reading our questions is no visitor of the site.
    expect([landedOn('/legal-advice/', '', '#ABCDE-FGHJK'), landedOn('/legal-advice')]).toEqual([null, null]);
    // Nor is whoever opens an order link from a chat.
    expect([landedOn('/order/', '', '#ABCDE-FGHJK'), landedOn('/order'), landedOn('/order/', '?example')]).toEqual([null, null, null]);
    expect([landedOn('/', '', '#doc=k'), landedOn('/', '', '#report=k'), landedOn('/', '', '#link=k'), landedOn('/', '?note=k'), landedOn('/', '?store=k')]).toEqual([null, null, null, null, null]);
  });
});

describe('a visit', () => {
  it('opened, tapped, begun, finished: each once, by where they came from and what they tapped first', async () => {
    open('/', 'https://www.google.com/');
    click('#words'); // a finger on the page is no tap
    expect(await counted()).toEqual(['open search front 1']);
    click('#here');
    click('#ask');
    expect(await counted()).toEqual(['tap search front earn 1']);
    visitBegan('pudo');
    visitBegan('pudo');
    visitFinished('pudo');
    visitFinished('pudo');
    expect(await counted()).toEqual(['begin search front earn pudo 1', 'finish search front earn pudo 1']);
  });

  it('what is tapped is named by the screen; else it is something on the front page, or on another page of ours', async () => {
    for (const [path, what] of [['/', 'question'], ['/', 'other'], ['/help/', 'page']]) {
      open(path);
      click(what === 'question' ? '#ask' : '#plain');
      expect((await counted())[1].split(' ')[3]).toBe(what);
    }
  });

  it('never finishes without having begun: what was not seen on the way is counted with it', async () => {
    open('/?join=driver');
    visitFinished('driver');
    expect(await counted()).toEqual(['open direct join 1', 'tap direct join other 1', 'begin direct join other driver 1', 'finish direct join other driver 1']);
  });

  it('goes on over a link to another page of ours: the address carries it at the tap, and is as it was a moment after', async () => {
    open('/', 'https://chatgpt.com/');
    let went = '';
    const link = document.querySelector('#send') as HTMLAnchorElement;
    window.addEventListener('click', (e) => { went = link.getAttribute('href')!; e.preventDefault(); }, { once: true });
    click('#in-send');
    expect(went).toBe('/send/?via=ai.front.send.1');
    await new Promise((done) => setTimeout(done, 5));
    expect(link.getAttribute('href')).toBe('/send/');
    expect(await counted()).toEqual(['open ai front 1', 'tap ai front send 1']);

    // The Send app, opened by it: nothing is counted twice, and the word is out of the address.
    forgetVisit();
    at(`${went}&from=nairobi`, `${SITE}/`);
    startVisitIn('send', () => true);
    expect(location.pathname + location.search).toBe('/send/?from=nairobi');
    visitBegan('sender');
    visitFinished('sender');
    visitBooked();
    expect(await counted()).toEqual(['begin ai front send sender 1', 'finish ai front send sender 1', 'book ai front send sender 1']);
  });

  it('is not carried to an app it does not go on in, to another site, to another tab, or within the page', () => {
    open('/', 'https://www.google.com/');
    for (const id of ['#driver', '#away', '#tab', '#here']) {
      const was = document.querySelector(id)!.getAttribute('href');
      let went = '';
      window.addEventListener('click', (e) => { went = document.querySelector(id)!.getAttribute('href')!; e.preventDefault(); }, { once: true });
      click(id);
      expect(went, id).toBe(was);
    }
  });

  it('a link the screen answers itself keeps its address', () => {
    open('/', 'https://www.google.com/');
    const link = document.querySelector('#send') as HTMLAnchorElement;
    link.addEventListener('click', (e) => e.preventDefault());
    click('#send');
    expect(link.getAttribute('href')).toBe('/send/');
  });

  it('an address somebody passed on, or made up, carries no visit', async () => {
    for (const [via, referrer] of [['ai.front.send.1', ''], ['ai.front.send.1', 'https://example.org/'], ['amina.front.send.1', `${SITE}/`], ['ai.front.send.9', `${SITE}/`], ['ai.front.send.1.more', `${SITE}/`]]) {
      forgetVisit();
      at(`/send/?via=${via}`, referrer);
      carryOnVisit();
      visitBegan('sender');
      expect(await counted(), via).toEqual([]);
      expect(location.search).toBe('');
    }
    // The Business app opened by its own address is no visit to the site: whoever opens it so is at work there.
    at('/business/', 'https://www.google.com/');
    carryOnVisit();
    visitFinished('business');
    expect(await counted()).toEqual([]);
  });

  it('starts in the Send app and the Shop app too, of somebody new who came by the poster’s code; the word is out of the address', async () => {
    openIn('send', '/send/?via=poster');
    expect(location.pathname + location.search).toBe('/send/');
    click('#ask');
    visitBegan('sender');
    visitFinished('sender');
    visitBooked();
    expect(await counted()).toEqual(['open poster send 1', 'tap poster send question 1', 'begin poster send question sender 1', 'finish poster send question sender 1', 'book poster send question sender 1']);

    // The Shop app has no sign-up of its own: its link takes the visit to the site’s.
    openIn('shop', '/agent/?via=poster');
    const link = document.querySelector('#plain') as HTMLAnchorElement;
    link.setAttribute('href', '/?join=pudo');
    link.dataset.tap = 'join-pudo';
    let went = '';
    window.addEventListener('click', (e) => { went = link.getAttribute('href')!; e.preventDefault(); }, { once: true });
    click('#plain');
    expect(went).toBe('/?join=pudo&via=poster.shop.join-pudo.1');
    open(went, `${SITE}/agent/`);
    visitBegan('pudo');
    visitFinished('pudo');
    expect(await counted()).toEqual(['open poster shop 1', 'tap poster shop join-pudo 1', 'begin poster shop join-pudo pudo 1', 'finish poster shop join-pudo pudo 1']);
  });

  it('counts nobody there who used the app before, and nobody whose address asks for something: not even as known', async () => {
    openIn('send', '/send/?via=poster', '', false);
    click('#ask');
    visitBooked();
    expect(location.search).toBe('');
    for (const address of ['/send/?t=SBG-1', '/send/?from=nairobi&to=kisumu', '/send/#k=secret', '/agent/?practice=1']) {
      openIn('send', address);
      visitFinished('sender');
    }
    expect(await counted()).toEqual([]);
    // What only says where they came from asks for nothing.
    openIn('send', '/send/?utm_source=facebook&fbclid=x');
    expect(await counted()).toEqual(['open social send 1']);
  });

  it('the Send page loaded again, or come to from another page of ours without the word, is no new visit', async () => {
    openIn('send', '/send/', `${SITE}/help/`);
    expect(await counted()).toEqual([]);
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: 'reload' }] as never);
    openIn('send', '/send/');
    expect(await counted()).toEqual([]);
    visitBegan('sender');
    expect(await counted()).toEqual(['begin again again again sender 1']);
    vi.restoreAllMocks();
  });

  it('from the site to the Shop app a visit goes on, whoever is new there or not', async () => {
    open('/', 'https://www.google.com/');
    const link = document.querySelector('#send') as HTMLAnchorElement;
    link.setAttribute('href', '/agent/');
    let went = '';
    window.addEventListener('click', (e) => { went = link.getAttribute('href')!; e.preventDefault(); }, { once: true });
    click('#send');
    expect(went).toBe('/agent/?via=search.front.send.1');
    await counted();
    openIn('shop', went, `${SITE}/`, false);
    visitBegan('pudo');
    expect(await counted()).toEqual(['begin search front send pudo 1']);
  });

  it('a page loaded again is no new visit; a sign-up made after it is counted, and what came before is not known', async () => {
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: 'reload' }] as never);
    open('/', 'https://www.google.com/');
    click('#ask');
    expect(await counted()).toEqual([]);
    visitBegan('fleet');
    expect(await counted()).toEqual(['begin again again again fleet 1']);
    vi.restoreAllMocks();
    open('/help/', `${SITE}/driver/`);
    expect(await counted()).toEqual([]);
  });

  it('a sign-up kept on the phone and gone on with was begun before: only its end is counted', async () => {
    open('/');
    click('#ask');
    visitWentOn();
    visitBegan('fleet');
    visitFinished('fleet');
    expect(await counted()).toEqual(['open direct front 1', 'tap direct front question 1', 'finish direct front question fleet 1']);
  });

  it('somebody who has signed in to one of our apps here is counted once, as that, and not followed', async () => {
    open('/', 'https://www.google.com/', { known: true });
    click('#send');
    visitFinished('driver');
    expect(await counted()).toEqual(['known 1']);
  });

  it('writes nothing on the phone, and what leaves are words of our lists and numbers', async () => {
    const kept = [vi.spyOn(Storage.prototype, 'setItem')];
    open('/?invite=secret-token', 'https://www.google.com/search?q=amina');
    click('#ask');
    visitBegan('vendor');
    await sendSteps();
    expect(kept[0]).not.toHaveBeenCalled();
    expect(document.cookie).toBe('');
    const words = new Set<string>([...VISIT_STAGES, ...VISIT_FROM, ...VISIT_LANDED, ...VISIT_TAPS, ...VISIT_AS]);
    for (const { n, ...v } of sent[0].visits!) {
      expect(typeof n).toBe('number');
      for (const word of Object.values(v)) expect(words.has(word as string), String(word)).toBe(true);
    }
    expect(JSON.stringify(sent)).not.toMatch(/amina|secret/);
    vi.restoreAllMocks();
  });

  it('counts nothing of who turned the counting off', async () => {
    setCountedHere(false);
    open('/', 'https://www.google.com/');
    click('#ask');
    visitFinished('driver');
    expect(await counted()).toEqual([]);
    // Nor does a link carry anything along for them.
    let went = '';
    window.addEventListener('click', (e) => { went = document.querySelector('#send')!.getAttribute('href')!; e.preventDefault(); }, { once: true });
    click('#send');
    expect(went).toBe('/send/');
  });

  it('a country that does not count says so once: no link carries anything along after that', async () => {
    forgetSteps();
    startSteps({ baseUrl: 'https://x', clientId: 'home/v1', headers: () => ({}), fetch: (async () => new Response('{"counting":false}', { status: 200 })) as unknown as typeof fetch });
    open('/', 'https://www.google.com/');
    await sendSteps();
    let went = '';
    window.addEventListener('click', (e) => { went = document.querySelector('#send')!.getAttribute('href')!; e.preventDefault(); }, { once: true });
    click('#send');
    expect(went).toBe('/send/');
  });

  it('is kept while there is no signal, and sent with the next', async () => {
    forgetSteps();
    let up = false;
    startSteps({ baseUrl: 'https://x', clientId: 'home/v1', headers: () => ({}), fetch: (async (_: string, init: RequestInit) => {
      if (!up) throw new TypeError('no signal');
      sent.push(JSON.parse(init.body as string));
      return new Response('{"counting":true}', { status: 200 });
    }) as unknown as typeof fetch });
    open('/');
    await sendSteps();
    up = true;
    open('/');
    expect(await counted()).toEqual(['open direct front 2']);
  });
});

describe('the lists', () => {
  const server = readFileSync('../backend/src/modules/pudo/visit-days.types.ts', 'utf8');
  const listOf = (name: string) => [...new RegExp(`export const ${name} = \\[([^\\]]*)\\]`).exec(server)![1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

  it('are the server’s, word for word', () => {
    expect([listOf('VISIT_STAGES'), listOf('VISIT_FROM'), listOf('VISIT_LANDED'), listOf('VISIT_TAPS'), listOf('VISIT_AS')]).toEqual([[...VISIT_STAGES], [...VISIT_FROM], [...VISIT_LANDED], [...VISIT_TAPS], [...VISIT_AS]]);
  });

  it('every name a screen gives is in the list, and every name in the list is given by a screen', () => {
    // The site's own screens, and what somebody new is shown in the Send and the Shop app.
    const files = import.meta.glob(['../apps/home/**/*.tsx', '../apps/genesis/app.tsx', '../apps/genesis/screens/SendScreen.tsx', '../apps/agent/screens/ShopWelcome.tsx', './ui/AllAppsLink.tsx', './ui/InstallBar.tsx', '!**/*.test.*'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const all = Object.values(files).join('\n');
    const given = new Set([...all.matchAll(/data-tap="([^"]+)"|\btap: '([^']+)'/g)].map((m) => m[1] ?? m[2]));
    expect(all).toContain('data-tap={`join-${role.id}`}');
    expect(all).toContain('data-tap={`join-${role}`}');
    for (const name of given) expect(VISIT_TAPS as readonly string[], name).toContain(name);
    expect(VISIT_TAPS.filter((n) => !given.has(n) && !n.startsWith('join-'))).toEqual(['page', 'other', 'again']);
  });

  it('who has signed in here is looked up under the same names as the front page’s own list; a browser that refuses to be asked has nobody', () => {
    expect([...SIGNED_IN_KEYS].sort()).toEqual(DEVICE_APPS.map((app) => app.key).sort());
    expect(signedInHere()).toBe(false);
    localStorage.setItem('glos-driver-did', 'did:x');
    expect(signedInHere()).toBe(true);
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('refused'); } });
    expect(signedInHere()).toBe(false);
  });
});
