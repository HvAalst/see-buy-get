/**
 * EVERY APP'S OWN ENGLISH, TOGETHER — for the console, which shows a little of every app, for the tests, and the type.
 *
 * The catalog every app carries (en.ts) is the shared core: common words and accounts. Each app adds its own words
 * before it draws anything, through its english.ts, and only its own (the user, 2026-10-23: "the loading time of the
 * homepage should be short for a low quality phone with poor connection"). A few words two apps show alike are in a
 * catalog of their own, which each of those apps adds (en.goods.ts, en.counter.ts, en.vehicles.ts, en.site-hours.ts,
 * en.specialisms.ts; the console's in en.tower-business.ts). The help's words come when a help page or sheet opens.
 * After a build, scripts/check-words.mjs refuses an app that names a word it does not carry.
 */
import { enAgent } from './en.agent';
import { enDriver } from './en.driver';
import { enFleet } from './en.fleet';
import { enUpkeep } from './en.upkeep';
import { enMdp } from './en.mdp';
import { enVendor } from './en.vendor';
import { enHome } from './en.home';
import { enProfile } from './en.profile';
import { enBusiness } from './en.business';
import { enPartner } from './en.partner';
import { enSend } from './en.send';
import { enHelp } from './en.help';
import { enHelpApp } from './en.help-app';
import { enPages } from './en.pages';
import { enFront } from './en.front';
import { enQuote } from './en.quote';
import { enNear } from './en.near';
import { enPrivacy } from './en.privacy';
import { enAbbr } from './en.abbr';
import { enRefusal } from './en.refusal';
import { enAnotherWay } from './en.another-way';
import { enAdvice } from './en.advice';
import { enOrder } from './en.order';
import { enSelling } from './en.selling';
import { enDirectory } from './en.directory';
import { enSiteTools } from './en.site-tools';
import { enNowWith } from './en.now-with';
import { enLearn } from './en.learn';
import { enReturns } from './en.returns';
import { enShopWeek } from './en.shop-week';
import { enScreens } from './en.screens';
import { enComputer } from './en.computer';
import { enNumbers } from './en.numbers';
import { enReceipt } from './en.receipt';
import { enTv } from './en.tv';
import { enForPartners } from './en.for-partners';
import { enSeller } from './en.seller';

export const enApps = {
  ...enAgent,
  // 2026-11-13 — a shop's or hub's tools, said by the Shop and Hub apps alike.
  ...enSiteTools,
  ...enDriver,
  ...enFleet,
  ...enUpkeep,
  ...enMdp,
  ...enVendor,
  // 2026-12-30 — the Store app for somebody who sells in a chat.
  ...enSeller,
  ...enHome,
  ...enProfile,
  ...enBusiness,
  ...enPartner,
  ...enSend,
  ...enHelp,
  ...enHelpApp,
  ...enPages,
  ...enFront,
  // 2026-12-17 — the front page's "What does it cost?", carried by its own lazily loaded block (PriceQuote.tsx).
  ...enQuote,
  // 2026-12-17 — the front page's shops near you, where we are and each town's week, carried by its own lazily loaded block (FrontNear.tsx).
  ...enNear,
  ...enPrivacy,
  ...enAbbr,
  ...enRefusal,
  ...enAnotherWay,
  ...enDirectory,
  // 2026-12-30 — a legal adviser's page on the public site; the console reads the subjects of a question from it.
  ...enAdvice,
  // 2026-12-30 — the page of an order link, on the public site.
  ...enOrder,
  // 2026-12-31 — our page about selling (/store/).
  ...enSelling,
  // 2026-11-15 — who has it now (plan R1), said by the Send, Business and Shop apps alike.
  ...enNowWith,
  // 2026-12-14 — the words around a lesson (shared/learn), said by every app that has lessons.
  ...enLearn,
  // 2026-12-15 — a return a buyer asks for, said by the Send, Store and Shop apps alike.
  ...enReturns,
  // 2026-12-17 — a shop's whole week of opening hours, said by the Send app and the public site alike (shared/ui/ShopWeek.tsx).
  ...enShopWeek,
  // 2026-12-24 — a screen connected from the phone, said by the Hub and Business apps and the page a television opens (apps/tv).
  ...enScreens,
  ...enTv,
  // 2026-12-26 — a computer connected from the phone, said by every app that has it (shared/account/computers.ts).
  ...enComputer,
  // 2026-12-27 — a driver's and a shop's own numbers (shared/numbers/).
  ...enNumbers,
  // 2027-01-02 — the number on a receipt, said by the Shop and Store apps alike (shared/ReceiptSheet.tsx).
  ...enReceipt,
  // 2026-12-26 — becoming a partner: the Partner app's landing page and the public site's page for partners say the same.
  ...enForPartners,
};
