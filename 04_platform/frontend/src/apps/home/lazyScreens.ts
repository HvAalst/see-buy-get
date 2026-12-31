import type { ComponentType } from 'preact';
import { lazy } from 'preact/compat';
import { loadHelpWords, loadRestOfEnglish, wordsReady } from '../../shared/i18n';
import type { HelpScreen as HelpScreenComponent } from './screens/HelpScreen';

/*
 * WHAT THE HOMEPAGE DOES NOT DRAW IS NOT IN ITS FIRST DOWNLOAD (the user, 2026-10-23: "the loading time of the homepage
 * should be short for a low quality phone with poor connection"). The front page, the pages written to be quoted and the
 * town pages arrive as finished HTML and are taken over by the code in the first download. Every other screen — joining,
 * the market, signing in, a store's or a person's page, checking a note — is fetched the moment it is opened.
 */
function screen<P>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  return lazy(() => Promise.all([load(), englishFirst()]).then(([component]) => ({ default: component })));
}

/** 2026-12-21 — the rest of the English before a screen fetched later is drawn (english.ts); with no signal it is drawn anyway. */
function englishFirst(): Promise<void> {
  return loadRestOfEnglish().catch(() => undefined);
}

export const JoinScreen = screen(() => import('./screens/JoinScreen').then((m) => m.JoinScreen));
export const MarketScreen = screen(() => import('./screens/MarketScreen').then((m) => m.MarketScreen));
// 2026-11-08 — which price zone a place is in (zone pricing).
export const ZonesScreen = screen(() => import('./screens/ZonesScreen').then((m) => m.ZonesScreen));
export const RolesScreen = screen(() => import('./screens/RolesScreen').then((m) => m.RolesScreen));
export const StoreScreen = screen(() => import('./screens/StoreScreen').then((m) => m.StoreScreen));
export const ProfileScreen = screen(() => import('./screens/ProfileScreen').then((m) => m.ProfileScreen));
// 2026-12-30 — the page of somebody who sells in a chat (/@name), with the words of an order link's page.
export const SellerPage = screen(() => import('./screens/SellerPage').then(async (m) => (await wordsReady().catch(() => undefined), m.SellerPage)));
export const AgentsScreen = screen(() => import('./screens/AgentsScreen').then((m) => m.AgentsScreen));
export const SignInScreen = screen(() => import('./screens/SignInScreen').then((m) => m.SignInScreen));
export const YesItIsMeScreen = screen(() => import('./screens/YesItIsMeScreen').then((m) => m.YesItIsMeScreen));
export const NoteCheck = screen(() => import('../../shared/archive/NoteCheck').then((m) => m.NoteCheck));
export const DocumentLinkPage = screen(() => import('../../shared/archive/DocumentLinkPage').then((m) => m.DocumentLinkPage));
export const DamageReportLinkPage = screen(() => import('../../shared/damage/DamageReportLinkPage').then((m) => m.DamageReportLinkPage));
// 2026-12-10 — "Add to home screen": the call at the top of the front page and its way back in the foot, fetched once the page is up.
export const HomeInstall = screen(() => import('./HomeInstall').then((m) => m.HomeInstall));
export const InstallAgain = screen(() => import('./HomeInstall').then((m) => m.InstallAgain));
// 2026-12-25 — a sign-up kept with "Finish later": said on the front page, fetched only where one is kept.
export const LaterBox = screen(() => import('./screens/LaterBox').then((m) => m.LaterBox));

/*
 * 2026-12-17 — SHOPS NEAR YOU AND WHERE WE ARE (FrontNear.tsx): never in the first download. In the browser it is fetched as
 * the front page is taken over, and the finished HTML stays on screen meanwhile (a component that suspends while its markup
 * is taken over keeps that markup). The BUILD brings it in before it draws the front page (prerender.tsx), so the towns are
 * in the HTML a search engine reads; nothing else calls loadFrontNear.
 */
export const FrontNearLazy = screen(() => import('./screens/FrontNear').then((m) => m.FrontNear));
let frontNear: typeof import('./screens/FrontNear').FrontNear | null = null;

/** The block, where the build has brought it in; none in a browser, which takes it lazily (FrontNearLazy). */
export function frontNearBuilt(): typeof frontNear {
  return frontNear;
}

/** For the build: bring the block in before the front page is drawn. */
export async function loadFrontNear(): Promise<void> {
  await englishFirst();
  frontNear ??= (await import('./screens/FrontNear')).FrontNear;
}

/*
 * 2026-12-17 — A TOWN'S PAGE (TownScreen.tsx: its shops, each shop's whole week, its prices): never in the first download, which the
 * town pages share with the front page (the coordinator: the front page's first download no higher than 163.1 KiB). The BUILD brings
 * it in before it draws (prerender.tsx), so the shops and their weeks are in the HTML a search engine reads; a browser fetches it as
 * the page is taken over, and the built markup stays on screen meanwhile (a component that suspends while its markup is taken over
 * keeps that markup).
 */
export const TownLazy = screen(() => import('./screens/TownScreen').then((m) => m.TownScreen));
let town: typeof import('./screens/TownScreen').TownScreen | null = null;

/** The town page, where the build has brought it in; none in a browser, which takes it lazily (TownLazy). */
export function townBuilt(): typeof town {
  return town;
}

/** For the build: bring the town page in before it is drawn. */
export async function loadTown(): Promise<void> {
  await englishFirst();
  town ??= (await import('./screens/TownScreen')).TownScreen;
}

/*
 * THE LOGISTICS DIRECTORY: pages of their own, finished HTML at build time — its code, its map and its words are brought
 * in BEFORE it is drawn (main.tsx, prerender.tsx), like the help's.
 */
let directory: typeof import('./screens/DirectoryScreen').DirectoryScreen | null = null;

/** The directory screen, once it is here. */
export function directoryScreen(): typeof directory {
  return directory;
}

/** Bring the directory screen and its words in, once. */
export async function loadDirectoryPage(): Promise<void> {
  if (directory) return;
  const [m] = await Promise.all([import('./screens/DirectoryScreen'), englishFirst()]);
  directory = m.DirectoryScreen;
}

/*
 * 2026-12-28 — AN INVITATION TO A CONTRACT (InvitationScreen.tsx): a page of its own, brought in before it is drawn, like the directory.
 */
let invitation: typeof import('./screens/InvitationScreen').InvitationScreen | null = null;

/** The invitation's page, once it is here. */
export function invitationScreen(): typeof invitation {
  return invitation;
}

/** Bring the invitation's page and its words in, once. */
export async function loadInvitationPage(): Promise<void> {
  if (invitation) return;
  const [m] = await Promise.all([import('./screens/InvitationScreen'), englishFirst()]);
  invitation = m.InvitationScreen;
}

/*
 * 2026-12-30 — A LEGAL ADVISER'S PAGE (AdviceScreen.tsx): the same way. Hardly anybody opens it, so nobody else ever downloads it.
 */
let advice: typeof import('./screens/AdviceScreen').AdviceScreen | null = null;

/** The adviser's page, once it is here. */
export function adviceScreen(): typeof advice {
  return advice;
}

/** Bring the adviser's page and its words in, once. */
export async function loadAdvicePage(): Promise<void> {
  if (advice) return;
  const [m] = await Promise.all([import('./screens/AdviceScreen'), englishFirst()]);
  advice = m.AdviceScreen;
}

/*
 * 2026-12-30 — THE PAGE OF AN ORDER LINK (OrderScreen.tsx): the same way. It is opened from a chat by whoever buys there, and by nobody else.
 */
let order: typeof import('./screens/OrderScreen').OrderScreen | null = null;

/** The buyer's page, once it is here. */
export function orderScreen(): typeof order {
  return order;
}

/** Bring the buyer's page and its words in, once. */
export async function loadOrderPage(): Promise<void> {
  if (order) return;
  const [m] = await Promise.all([import('./screens/OrderScreen'), englishFirst()]);
  order = m.OrderScreen;
}

/*
 * 2026-12-31 — OUR PAGE ABOUT SELLING (SellingScreen.tsx, at /store/): the same way.
 */
let selling: typeof import('./screens/SellingScreen').SellingScreen | null = null;

/** The page about selling, once it is here. */
export function sellingScreen(): typeof selling {
  return selling;
}

/** Bring the page about selling and its words in, once. */
export async function loadSellingPage(): Promise<void> {
  if (selling) return;
  const [m] = await Promise.all([import('./screens/SellingScreen'), englishFirst()]);
  selling = m.SellingScreen;
}

/*
 * THE HELP: a page of its own, finished HTML at build time — so its code and its words (the biggest catalog there is)
 * are brought in BEFORE it is drawn (main.tsx, prerender.tsx), never in the middle of taking over its markup.
 */
let help: typeof HelpScreenComponent | null = null;

/** The help screen, once it is here. */
export function helpScreen(): typeof HelpScreenComponent | null {
  return help;
}

/** Bring the help screen and the help's words in, once. */
export async function loadHelpPage(): Promise<void> {
  if (help) return;
  const [m] = await Promise.all([import('./screens/HelpScreen'), loadHelpWords()]);
  help = m.HelpScreen;
}
