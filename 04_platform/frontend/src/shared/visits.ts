import { listening, visitCame } from './steps';

/**
 * 2026-12-28 — VISITS TO OUR SITE (the owner: "what new visitors click first on our site and the conversion rate to sign up"). The site counts, by
 * itself, that it was opened by a new visitor, what was tapped first, that a sign-up was begun and finished; and the Send, Shop and Business apps
 * go on with a visit that came to them from the site. The sums leave with the rest of what is counted (steps.ts), under the same rules: never where somebody
 * turned the counting off, and in no country that did not switch it on (backend visit-days.service.ts).
 *
 * A VISIT CAN START IN THE SEND AND THE SHOP APP TOO (the same day: the two codes on the shop poster open them). Only of somebody new there, in a
 * browser, who came for nothing in particular: the installed app, a parcel's link, a notice and whoever was there before are no visit to a site.
 *
 * NOTHING IS WRITTEN ON THE PHONE. A visit is in memory while the page is open. A link to another page of ours loads that page afresh, so the link
 * carries four words of our own lists in its address (`?via=search.front.earn.1`: came from a search engine, on the front page, tapped "earn" first,
 * and no further yet). It is put there at the tap, only where this browser is counted, taken out as the next page opens, and says nothing of who. A page opened afresh in any other way
 * (a reload, the phone closed it) is no new visit, and what came before is not known any more: `again`.
 *
 * WHERE THEY CAME FROM is told apart here into a few groups; the address of the page before never leaves the phone.
 *
 * A NEW VISITOR is somebody on a browser that has not signed in to one of our apps. Whoever has is counted once, as that, and not followed further.
 */

/** The server's own lists (visit-days.types.ts), held to them by visits.test.ts. */
export const VISIT_STAGES = ['open', 'tap', 'begin', 'finish', 'book'] as const;
export const VISIT_FROM = ['search', 'ai', 'social', 'site', 'invite', 'poster', 'ad', 'icon', 'direct', 'again'] as const;
export const VISIT_LANDED = ['front', 'send', 'shop', 'join', 'help', 'town', 'directory', 'about', 'profile', 'other', 'again'] as const;
/** What can be tapped first, by the `data-tap` nearest to it on the screen. */
export const VISIT_TAPS = ['send', 'track', 'agents', 'verify', 'earn', 'business', 'price', 'near', 'journey', 'join-pudo', 'join-driver', 'join-mdp', 'join-vendor', 'join-fleet', 'roles', 'question', 'help', 'freight', 'signin', 'language', 'install', 'foot', 'start', 'measure', 'how', 'page', 'other', 'again'] as const;
export const VISIT_AS = ['pudo', 'driver', 'mdp', 'vendor', 'fleet', 'sender', 'business'] as const;
export type VisitFrom = (typeof VISIT_FROM)[number];
export type VisitLanded = (typeof VISIT_LANDED)[number];
export type VisitTap = (typeof VISIT_TAPS)[number];
export type VisitAs = (typeof VISIT_AS)[number];

/** What an address of ours carries of a visit; and, on a poster or in an advertisement of ours, one word that says so (`?via=poster`). */
const VIA = 'via';
const TAP = 1;
const BEGIN = 2;

interface Visit {
  from: VisitFrom;
  landed: VisitLanded;
  first?: VisitTap;
  /** How far it came: a place in VISIT_STAGES, counted up to and with that one. */
  done: number;
}
let visit: Visit | null = null;
let stop: (() => void) | null = null;

const one = <T extends string>(list: readonly T[], word: string | undefined): word is T => (list as readonly string[]).includes(word ?? '');

/** The sites told apart: an assistant that answers questions, a chat or social app, a search engine. An app says its own name, not an address. */
const GROUPS: ReadonlyArray<readonly [VisitFrom, RegExp]> = [
  ['ai', /(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|copilot\.microsoft\.com|you\.com|mistral\.ai|meta\.ai|deepseek\.com)$/],
  ['social', /(^|\.)(facebook\.com|fb\.com|messenger\.com|instagram\.com|threads\.(net|com)|t\.co|x\.com|twitter\.com|linkedin\.com|lnkd\.in|tiktok\.com|youtube\.com|reddit\.com|pinterest\.com|whatsapp\.com|wa\.me|telegram\.(org|me)|t\.me|viber\.com)$|^(com\.(whatsapp|facebook|instagram|twitter|linkedin|zhiliaoapp)|org\.telegram)/],
  ['search', /^(www\.|m\.)?google\.[a-z.]{2,6}$|(^|\.)(bing\.com|duckduckgo\.com|yahoo\.com|ecosia\.org|yandex\.[a-z.]{2,6}|baidu\.com|qwant\.com|startpage\.com|search\.brave\.com)$|googlequicksearchbox/],
];
const groupOf = (host: string): VisitFrom | undefined => GROUPS.find(([, is]) => is.test(host))?.[0];

/** Where they came from: what our own address says of it first, then the page before, by its group. */
export function cameFrom(at: { search: string; referrer: string; installed: boolean }): VisitFrom {
  const q = new URLSearchParams(at.search);
  const said = q.get(VIA);
  if (said === 'poster' || said === 'ad') return said;
  if (q.has('gclid') || /^(cpc|ppc|paid|ads?)/i.test(q.get('utm_medium') ?? '')) return 'ad';
  if (q.has('invite')) return 'invite';
  const source = (q.get('utm_source') ?? '').toLowerCase();
  const named = source && (groupOf(source) ?? groupOf(`${source}.com`));
  if (named) return named;
  let host = '';
  try {
    host = new URL(at.referrer).hostname.toLowerCase();
  } catch {
    /* none, or not an address */
  }
  return host ? (groupOf(host) ?? 'site') : at.installed ? 'icon' : 'direct';
}

/**
 * The page of ours they came in on, by its address without the language. Nothing for an address that opens somebody's paper, an email's link or a
 * store's record: whoever holds it came for that, and is no visitor of the site.
 */
export function landedOn(path: string, search = '', hash = ''): VisitLanded | null {
  // 2026-12-30 — a legal adviser opening our questions is no visitor, and the code after the # is nobody's to count.
  // Nor is whoever buys with a link from a chat, or looks at what a seller has under their page (/@name/CODE).
  if (/^\/(legal-advice|order)(\/|$)/.test(path) || /^\/@[^/]+\/[^/]/.test(path)) return null;
  const q = new URLSearchParams(search);
  if (/^#(doc|report|link|handover|carry)=/.test(hash) || q.has('note') || q.has('store')) return null;
  if (path === '/' || path === '') return q.has('join') ? 'join' : q.has('go') ? 'other' : 'front';
  const at = ([['help', /^\/help(\/|$)/], ['town', /^\/towns(\/|$)/], ['directory', /^\/directory(\/|$)/], ['about', /^\/(about|for|store|terms|privacy|cookies|conduct)(\/|$)/], ['profile', /^\/@/]] as const).find(([, is]) => is.test(path));
  return at?.[0] ?? 'other';
}

/** What the page before gave along in the address, taken out of it at once: so that nobody passes it on with a link. */
function takeVia(): string | null {
  const at = globalThis.location;
  const said = at && new URLSearchParams(at.search).get(VIA);
  if (!said) return null;
  try {
    const url = new URL(at.href);
    url.searchParams.delete(VIA);
    globalThis.history.replaceState(globalThis.history.state, '', url.pathname + url.search + url.hash);
  } catch {
    /* a browser that refuses the rewrite counts all the same */
  }
  return said;
}

const fromUs = (): boolean => {
  const before = globalThis.document?.referrer ?? '';
  return Boolean(before) && before.startsWith(`${globalThis.location?.origin}/`);
};

/** The visit an address of ours carries, only where a page of ours sent them: out of our own lists, or none. */
function carried(via: string | null): Visit | null {
  const [from, landed, first, done, more] = (via ?? '').split('.');
  if (!fromUs() || more !== undefined || !one(VISIT_FROM, from) || !one(VISIT_LANDED, landed) || !one(VISIT_TAPS, first) || !/^[1-4]$/.test(done ?? '')) return null;
  return { from, landed, first, done: Number(done) };
}

/** The page was opened afresh and not come to: loaded again, or gone back to. */
const openedAfresh = (): boolean => {
  const nav = globalThis.performance?.getEntriesByType?.('navigation')?.[0] as { type?: string } | undefined;
  return nav?.type === 'reload' || nav?.type === 'back_forward';
};

/** It came this far: counted once, with every step before it that was not counted yet. */
function came(stage: number, as?: VisitAs): void {
  if (!visit) return;
  for (let i = visit.done + 1; i <= stage; i += 1) {
    visitCame({ at: VISIT_STAGES[i], from: visit.from, landed: visit.landed, ...(i >= TAP ? { first: visit.first ?? 'other' } : {}), ...(i >= BEGIN && as ? { as } : {}) });
    visit.done = i;
  }
}

/** The site is open (home main.tsx). `path`: its address without the language. `known`: one of our apps was signed in to on this browser. */
export function startVisit(at: { path: string; known: boolean; installed: boolean }): void {
  const { search = '', hash = '' } = globalThis.location ?? {};
  const landed = landedOn(at.path, search, hash);
  // 2026-12-28 — a link that asks for a contract is an invitation, whichever chat it was opened from (its code goes nowhere from here).
  const from = /^\/invitation(\/|$)/.test(at.path) ? 'invite' : cameFrom({ search, referrer: globalThis.document?.referrer ?? '', installed: at.installed });
  const before = carried(takeVia());
  visit = null;
  if (!landed || !listening()) return;
  if (at.known) {
    if (!cameBack()) visitCame({ at: 'known' });
    return;
  }
  begin(before, from, landed);
}

/** What an address can say of where somebody came from. Anything else in it asks for something: a parcel, a load, a screen, two towns. */
const SAYS_ONLY_WHERE_FROM = /^(via|invite|utm_\w+|gclid|gbraid|wbraid|fbclid|msclkid|ttclid)$/;

/**
 * The Send app or the Shop app is open in a browser (their main.tsx): a visit the site sent goes on in it; and one starts here for a `newcomer`,
 * where the address asks for nothing. Nobody else is counted, not even as known: they are at work, and that is no visit to a site.
 */
export function startVisitIn(app: 'send' | 'shop', newcomer: () => boolean): void {
  const { search = '', hash = '' } = globalThis.location ?? {};
  const from = cameFrom({ search, referrer: globalThis.document?.referrer ?? '', installed: false });
  const before = carried(takeVia());
  visit = null;
  if (!listening()) return;
  const asks = hash.length > 1 || [...new URLSearchParams(search).keys()].some((name) => !SAYS_ONLY_WHERE_FROM.test(name));
  if (before || (!asks && newcomer())) begin(before, from, app);
}

/** From another page of ours, or opened afresh: no new visit. */
const cameBack = (): boolean => fromUs() || openedAfresh();
function begin(before: Visit | null, from: VisitFrom, landed: VisitLanded): void {
  visit = before ?? (cameBack() ? { from: 'again', landed: 'again', first: 'again', done: TAP } : { from, landed, done: -1 });
  came(0);
  watchTaps();
}

/** The Business app is open: a visit goes on in it only where the site sent somebody. */
export function carryOnVisit(): void {
  const before = carried(takeVia());
  visit = listening() ? before : null;
}

/** Something that can be tapped: what is no button, link or field is a finger resting on the page. */
const TAPPABLE = 'a,button,summary,input,select,textarea,label,[role="button"]';
/** The apps a visit does not go on in, and files. */
const NOT_ON = /^\/(driver|mdp|vendor|fleet|partner|img|assets)(\/|$)|\.\w{2,5}$/;

function watchTaps(): void {
  const doc = globalThis.document;
  stop?.();
  if (!doc?.addEventListener) return;
  // Before the screen's own answer to it: a tap may leave the page.
  const tapped = (e: Event) => {
    const on = e.target as Element | null;
    if (!visit || visit.done >= TAP || !on?.closest?.(TAPPABLE)) return;
    const what = on.closest<HTMLElement>('[data-tap]')?.dataset.tap;
    visit.first = one(VISIT_TAPS, what) ? what : visit.landed === 'front' ? 'other' : 'page';
    came(TAP);
  };
  // After it: a link the screen did not answer itself loads another page. It takes the visit along, and is as it was a moment later.
  const leaves = (e: MouseEvent) => {
    const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]');
    if (!visit || !a || !listening() || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || (a.target && a.target !== '_self')) return;
    const here = globalThis.location;
    const to = new URL(a.href, here.href);
    if (to.origin !== here.origin || NOT_ON.test(to.pathname) || (to.pathname === here.pathname && to.search === here.search)) return;
    const was = a.getAttribute('href')!;
    to.searchParams.set(VIA, [visit.from, visit.landed, visit.first ?? 'other', Math.max(TAP, visit.done)].join('.'));
    a.setAttribute('href', to.pathname + to.search + to.hash);
    setTimeout(() => a.setAttribute('href', was));
  };
  doc.addEventListener('click', tapped, true);
  doc.addEventListener('click', leaves);
  stop = () => {
    doc.removeEventListener('click', tapped, true);
    doc.removeEventListener('click', leaves);
  };
}

/** They gave a number or an email address to sign up with. */
export const visitBegan = (as: VisitAs): void => came(BEGIN, as);
/** The sign-up is made. */
export const visitFinished = (as: VisitAs): void => came(3, as);
/** A sender booked a first parcel or load in the same visit. */
export const visitBooked = (): void => came(4, 'sender');
/** A sign-up kept on this phone goes on (joinMemory.ts): it was counted as begun when it was. */
export function visitWentOn(): void {
  if (!visit || visit.done >= BEGIN) return;
  came(TAP);
  visit.done = BEGIN;
}

/** For a test: as when no page was open yet. */
export function forgetVisit(): void {
  stop?.();
  stop = null;
  visit = null;
}
