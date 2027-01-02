import type { LaunchKinds } from './launch';

/**
 * 2026-12-17 (round 6, Z3) — THE QUERY NAMES A LAUNCH LINK RESERVES, in one list beside launch.ts. Each kind of launch (a screen, a share,
 * what a notice points at) is read from these names (`intentOf`), and the address is put back without them (`withoutIntent`), so a
 * reload does not repeat it. A name here is therefore never free for an app's own use: an app reading `?box=` or `?record=` for
 * something else would find it gone the moment launch.ts reads the address. launchNames.test.ts holds every app to it — a name read
 * anywhere outside launch.ts that is listed here must be the same thing, and say so there. Typed by the launch kinds: a new kind does
 * not build until its names are listed.
 */
export const LAUNCH_QUERY: Readonly<Record<keyof LaunchKinds, readonly string[]>> = {
  go: ['go'],
  // The share target's own fields, and the same names on a hand-made `?share=1&…` link.
  share: ['share', 'title', 'text', 'url', 'share_title', 'share_text', 'share_url'],
  files: ['share_files'],
  chat: ['chat'],
  parcel: ['parcel'],
  offer: ['offer'],
  // 2026-12-30 — one order on a seller's link, in the Store app.
  order: ['order'],
  load: ['load'],
  run: ['run'],
  export: ['export'],
  import: ['import'],
  clear: ['clear'],
  // 2026-12-28 — clearing work put out, told to a clearing agent: its Clearing desk in the Business app, at that work.
  clearjob: ['clearjob'],
  // 2026-12-29 — a clearing agent's link to its client: the authorisation for that agent, in the Business app.
  authorise: ['authorise'],
  guide: ['guide'],
  trip: ['trip'],
  settings: ['settings'],
  hub: ['hub'],
  checklist: ['checklist'],
  vehicle: ['vehicle'],
  lesson: ['lesson'],
  box: ['box'],
  record: ['record'],
  // 2026-12-17 (y6) — a company's take-outs on the console's Money screen.
  takeouts: ['takeouts'],
  // 2026-12-29 — one company's own pages, in the console.
  company: ['company'],
  // 2026-12-29 — one message on the console's Messages screen.
  message: ['message'],
  // 2026-12-31 — the steps for one company's zones and prices, in the console.
  steps: ['steps'],
  // 2026-12-31 — the steps for one partner's bank account and payment key, in the console.
  partnermoney: ['partnermoney'],
  // 2026-12-23 — the invoices we make for whoever we pay: in its own app, what on them; in the console, the company that makes them.
  invoices: ['invoices'],
  // 2026-12-24 — one currency's exchange rate, in the console.
  rate: ['rate'],
  // 2027-01-01 — one text under Terms and notices, in the console.
  doc: ['doc'],
  // 2027-01-01 — the steps for one new colleague of ours, in the console.
  newcomer: ['newcomer'],
  // 2027-01-01 — one shop, hub, driver or fleet we stopped, in the console.
  stop: ['stop'],
  // 2027-01-01 — one shop, hub or driver that asks to join, in the console.
  joining: ['joining'],
  // 2027-01-01 — one payment without a name, or one that waits for a second person of ours, in the console.
  naming: ['naming'],
  // 2027-01-02 — what became of one payment we made, in the console.
  payout: ['payout'],
  // 2027-01-02 — one account somebody wants moved to another number, in the console.
  moving: ['moving'],
  // 2026-12-24 — the code a television shows, opened on a phone: connected in the Hub or the Business app.
  screen: ['screen'],
  // 2026-12-26 — the code a computer shows beside a sign-in, opened on a phone: connected under Settings.
  computer: ['computer'],
};

/**
 * Names read only beside another (a load's part, a run's booking, a lesson just practised), and taken away only when that one is in
 * the address: anywhere else they stay free — the front page's contact form reads an `about` of its own.
 */
export const LAUNCH_BESIDE: Readonly<Record<string, string>> = { about: 'load', booking: 'run', practised: 'lesson' };

/** Every name taken out of the address whenever it is there. */
export const LAUNCH_NAMES: readonly string[] = Object.values(LAUNCH_QUERY).flat();
