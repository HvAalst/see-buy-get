import { t as translate, type MessageKey, type Translate } from '../i18n';
import type { HelpPictureKind } from './HelpPicture';

/**
 * HELP — the articles every app shows behind its Help link; those about getting in and getting started (`site`) the
 * front door also shows at /help/, one page each.
 *
 * Their WORDS are in the translation catalog (i18n/catalogs/en.help.ts for the site's, en.help-app.ts for the rest:
 * help.<id>.title, .summary, .step1…, .note1…), so
 * help is translated like every other word; what is here is each article's shape — its address, the apps that show it,
 * how many steps and notes it has. NOTHING HERE IS THE STAFF'S: their own articles, and the staff's lines of articles
 * partners read too, are in staff-articles.ts, which only the operator console imports.
 */

export type GuideApp = 'agent' | 'mdp' | 'fleet' | 'driver' | 'vendor' | 'send' | 'home' | 'console' | 'business' | 'partner';
/** The apps a reader outside SeeBuyGet's staff is in. */
export type PublicApp = Exclude<GuideApp, 'console'>;

/** The task heading an article sits under for its reader (the review, 2026-10-22: "split by audience, then by task"). */
import type { HelpGroup } from './helpGroups';
export { HELP_GROUPS, type HelpGroup } from './helpGroups';

/**
 * What a note is, and so how it is drawn: worth reading in full (`note`), a warning (`careful`, a red edge), the reason
 * behind it (`why`, folded away), or for few readers (`rare`, folded away).
 */
export type NoteKind = 'note' | 'careful' | 'why' | 'rare';

export interface GuideArticle {
  /** Stable: it is the address, /help/<id>/. */
  id: string;
  /** The apps that show it. */
  apps: GuideApp[];
  /** Its task heading. Every public article has one; the staff's own (staff-articles.ts) do not need one. */
  group?: HelpGroup;
  title: string;
  summary: string;
  steps?: string[];
  notes?: string[];
  /** What each note is, in order: as many as there are notes. */
  noteKinds?: NoteKind[];
  /** A drawing under the summary, and what it shows, said in the reader's language. */
  picture?: { kind: HelpPictureKind; caption: string };
}

/** An article's shape: its words are help.<id>.* in the catalog; `notes` says what each of its notes is, in order. */
interface ArticleSpec {
  id: string;
  apps: GuideApp[];
  group: HelpGroup;
  /**
   * Also on the public site, /help/<id>/: getting in and getting started — which app, signing in, getting back in, the
   * papers sent for approval, a parcel's whereabouts and its problems. Everything about working in an app is shown in
   * that app's Help only (the user, 2026-10-23: "Just the info to get started should be enough, and the operational
   * issues could live in the apps"). A site article's words are in en.help.ts; the others' in en.help-app.ts.
   */
  site?: true;
  steps?: number;
  notes?: NoteKind[];
  /** A drawing shown under the summary (HelpPicture.tsx): it carries no words, its caption is the article's own word help.<id>.picture. */
  picture?: HelpPictureKind;
}

/**
 * 2026-12-10 — WHAT THE FRONT PAGE CARRIED, ON THE PUBLIC SITE'S PAGE OF AN ARTICLE (the owner: "can't we rather group
 * them in footer icons? it's a bit of much scrolling now"): a block of its own under the summary, built into the page's
 * HTML so a search engine still reads it (apps/home/screens/HelpExtra.tsx). The electronic note's page carries a
 * consignment note nobody retypes — the example, its boxes, and its three ways (the Business app, checking a note,
 * finding a clearing agent); signing up's carries how it works for everyone who helps it grow. Their words are the
 * article's own, help.<id>.<part>, in en.help.ts and every language's help.ts.
 */
export const ARTICLE_EXTRAS: Readonly<Record<string, readonly string[]>> = {
  'electronic-note': [
    'freightTitle', 'freightLede', 'box13', 'box13Body', 'seals', 'sealsBody', 'box24', 'box24Body', 'freightOpen', 'freightCheck', 'freightAgents',
    'cmrAria', 'cmrSender', 'cmrSenderValue', 'cmrConsignee', 'cmrConsigneeValue', 'cmrInstructions', 'cmrInstructionsValue', 'cmrSeals', 'cmrSealsValue', 'cmrReceived', 'cmrReceivedValue',
  ],
  'sign-up': ['growTitle', 'growLede', 'settles', 'settlesBody', 'matches', 'matchesBody'],
};

/** What readers call each app — the help's own names for them. */
export const GUIDE_APPS: Record<PublicApp, MessageKey> = {
  agent: 'help.app.agent',
  mdp: 'help.app.mdp',
  fleet: 'help.app.fleet',
  driver: 'help.app.driver',
  vendor: 'help.app.vendor',
  send: 'help.app.send',
  home: 'help.app.home',
  business: 'help.app.business',
  partner: 'help.app.partner',
};

export const ARTICLE_SPECS: ArticleSpec[] = [
  // 2026-12-10 — note 2: "Apps ›" and the language's code at the top of every public page (the owner's top bar).
  { id: 'which-sign-in', apps: ['home'], group: 'start', site: true, steps: 7, notes: ['note', 'note'] },
  // Signing up as a shop, a sort hub, a driver, a fleet or a store (the integrator, 2026-11-02): signing up IS getting
  // started, which the owner kept for the public site on 2026-10-23 — so it is public, and help.test pins it.
  // 2026-12-10 — note 10: who earns what, moved here from the front page's board (the owner: "'Who earns what' [removed]").
  { id: 'sign-up', apps: ['home', 'agent', 'mdp', 'driver', 'fleet', 'vendor'], group: 'start', site: true, steps: 6, notes: ['note', 'note', 'note', 'note', 'note', 'careful', 'note', 'why', 'rare', 'note', 'note', 'note', 'note', 'note', 'note'] },
  { id: 'shop-sign-in', apps: ['agent', 'mdp'], group: 'start', site: true, steps: 7, notes: ['note'] },
  { id: 'people-at-work', apps: ['agent', 'mdp'], group: 'start', steps: 4, notes: ['careful', 'note', 'note'] },
  { id: 'risk-register', apps: ['agent', 'mdp', 'console'], group: 'daily', steps: 3, notes: ['note'] },
  { id: 'security-declaration', apps: ['agent', 'mdp', 'fleet', 'driver', 'console'], group: 'start', steps: 3, notes: ['note', 'note'] },
  { id: 'new-partner-limit', apps: ['agent', 'driver', 'console'], group: 'daily', steps: 4, notes: ['why'] },
  { id: 'shop-papers', apps: ['agent'], group: 'start', site: true, steps: 6, notes: ['note', 'note', 'note', 'note'] },
  { id: 'hub-papers', apps: ['mdp'], group: 'start', site: true, steps: 5, notes: ['note', 'note', 'note', 'note'] },
  // 2026-12-05 — in the Netherlands an ID number is the card's own, never the BSN, and a photo of an ID covers it (the owner:
  // "In the Netherlands it is recommended not to share bsn as it is used for identity fraud"). Wherever an ID is asked for.
  { id: 'id-number-netherlands', apps: ['home', 'agent', 'mdp', 'driver', 'fleet', 'business'], group: 'start', site: true, steps: 4, notes: ['why'] },
  { id: 'change-password', apps: ['agent', 'mdp'], group: 'account', steps: 2, notes: ['careful', 'careful', 'note'] },
  { id: 'fleet-sign-in', apps: ['fleet'], group: 'start', site: true, steps: 6, notes: ['careful', 'why', 'note', 'note'] },
  // 2026-12-26 — a computer signed in from the phone (the owner: "like WhatsApp connect a device"): on the public site too, since
  // whoever reads it at the computer is not signed in there yet.
  { id: 'connect-computer', apps: ['business', 'fleet', 'agent', 'mdp', 'vendor', 'send', 'partner'], group: 'start', site: true, steps: 4, notes: ['careful', 'note', 'note'] },
  // 2026-12-26 — a long form the phone closed halfway is there again (shared/keptForm.ts; the owner: "Fix the weaknesses, also for the business app").
  { id: 'form-kept', apps: ['send', 'business', 'vendor', 'agent', 'driver', 'fleet'], group: 'daily', site: true, steps: 3, notes: ['note', 'careful', 'note'] },
  // 2026-12-09 — and a code SeeBuyGet staff replaced: told with why, the code the fleet's alone (w2-fleet 2).
  { id: 'fleet-code', apps: ['fleet', 'console'], group: 'start', steps: 3, notes: ['note', 'note', 'note'] },
  // 2026-12-30 — a new driver invited to the Driver app, and one who lost the PIN let in again (the owner: "keep the onboarding friction low").
  { id: 'fleet-invite-driver', apps: ['fleet'], group: 'start', steps: 5, notes: ['note', 'note', 'careful', 'rare'] },
  { id: 'fleet-roster', apps: ['fleet'], group: 'start', steps: 4, notes: ['note', 'note', 'why', 'note', 'note', 'note', 'note', 'note', 'note'] },
  // 2026-12-17 (round 6, Z2) — a driver's record check, the office's to tick (E12): where a country asks it, how, the reminder, and staff.
  { id: 'fleet-record-check', apps: ['fleet'], group: 'daily', steps: 5, notes: ['note', 'why'] },
  // 2026-12-05 — a driver's badge photo any time, shown at counters once staff compared it with the driver's ID.
  { id: 'fleet-badge-photo', apps: ['fleet'], group: 'start', steps: 5, notes: ['note', 'why', 'note'] },
  // 2026-12-07 — a fleet SeeBuyGet staff stopped: what stops, what goes on, and how the way back is heard (W5).
  { id: 'fleet-stopped', apps: ['fleet', 'driver', 'console'], group: 'daily', steps: 3, notes: ['note', 'note'] },
  // 2026-12-09 — one vehicle SeeBuyGet staff took out of service: what stops, what goes on, and the way back (w2-fleet 1).
  { id: 'vehicle-out-of-service', apps: ['fleet', 'driver', 'console'], group: 'daily', steps: 3, notes: ['note'] },
  { id: 'driver-sign-in', apps: ['driver'], group: 'start', site: true, steps: 4, notes: ['careful', 'careful', 'why', 'why', 'rare', 'rare', 'note', 'note'] },
  { id: 'driver-fleet', apps: ['driver'], group: 'start', steps: 3, notes: ['note', 'why', 'note', 'note', 'note', 'note', 'note'] },
  // 2026-12-26 — the office's live map, as the driver reads of it: what is seen, and the trip given from Google Maps.
  { id: 'office-sees-you', apps: ['driver'], group: 'daily', steps: 4, notes: ['note', 'note', 'rare'] },
  { id: 'change-pin', apps: ['fleet', 'driver', 'send'], group: 'account', steps: 3, notes: ['careful', 'note', 'careful', 'note', 'rare', 'careful', 'note', 'note'] },
  { id: 'close-account', apps: ['agent', 'mdp', 'fleet', 'driver', 'vendor', 'send', 'business', 'partner'], group: 'account', steps: 3, notes: ['careful', 'note', 'note', 'why'] },
  { id: 'mute-account', apps: ['agent', 'mdp', 'fleet', 'driver', 'vendor', 'send', 'business'], group: 'account', steps: 3, notes: ['note', 'note', 'why'] },
  // 2026-12-27 — "Help improve the app": the phone's own switch on being counted, in Settings of every app (shared/counting.ts).
  { id: 'whether-you-are-counted', apps: ['agent', 'mdp', 'driver', 'fleet', 'vendor', 'send', 'business', 'partner'], group: 'account', steps: 4, notes: ['note', 'note', 'why'] },
  { id: 'who-you-contract-with', apps: ['agent', 'mdp', 'fleet', 'driver', 'vendor', 'business'], group: 'account', steps: 4, notes: ['note', 'why', 'rare'] },
  { id: 'account-recovery', apps: ['fleet', 'driver', 'send'], group: 'account', site: true, steps: 5, notes: ['note', 'why', 'note', 'note', 'careful', 'rare', 'rare', 'rare', 'careful', 'rare', 'rare', 'rare', 'rare', 'rare', 'note', 'why', 'note', 'rare', 'why', 'note', 'careful', 'rare', 'note'] },
  { id: 'store-sign-in', apps: ['vendor'], group: 'start', site: true, steps: 10, notes: ['note', 'note'] },
  // 2026-12-30 — selling in a chat with an order link (apps/vendor/seller), and the buyer's page of it (/order/, apps/home).
  { id: 'sell-in-a-chat', apps: ['vendor', 'home'], group: 'start', site: true, steps: 6, notes: ['careful', 'note', 'note', 'why', 'note', 'rare', 'note', 'note', 'note', 'why', 'why', 'note'] },
  { id: 'buy-with-an-order-link', apps: ['home', 'send'], group: 'start', site: true, steps: 6, notes: ['careful', 'note', 'why', 'note', 'careful', 'note'] },
  { id: 'store-secret', apps: ['vendor'], group: 'account', steps: 4, notes: ['note', 'note', 'careful'] },
  { id: 'api-keys', apps: ['vendor'], group: 'account', steps: 3, notes: ['note'] },
  { id: 'send-sign-in', apps: ['send', 'home'], group: 'start', site: true, steps: 5, notes: ['note'] },
  { id: 'follow-shop-order', apps: ['send', 'vendor'], group: 'start', site: true, steps: 3, notes: ['note', 'note', 'why'] },
  // What a parcel is priced on: its size or its weight, whichever is more (the user, 2026-10-27: "build the help article").
  { id: 'size-price', apps: ['send', 'vendor', 'agent'], group: 'start', site: true, steps: 4, notes: ['note', 'note', 'note', 'why', 'rare'] },
  { id: 'business-sign-in', apps: ['business', 'home'], group: 'start', site: true, steps: 5, notes: ['note', 'note'] },
  { id: 'business-people', apps: ['business'], group: 'start', steps: 4 },
  { id: 'business-check', apps: ['business', 'console'], group: 'start', site: true, steps: 3, notes: ['note', 'note', 'note'] },
  // The procedures every consignment note refers to (e-CMR Art. 5): public, because the note links here for whoever holds it.
  { id: 'electronic-note', apps: ['business', 'agent', 'driver', 'fleet', 'vendor'], group: 'freight', site: true, steps: 6, notes: ['why', 'note'] },
  { id: 'business-bell', apps: ['business'], group: 'daily', steps: 4, notes: ['note', 'rare', 'note'] },
  // 2026-12-11 — the clearing agent's desk (the clearing-agent plan, part 1): one list, what waits on it first; the bells on every hand-off.
  { id: 'business-clearing-desk', apps: ['business', 'console'], group: 'daily', steps: 10, notes: ['why', 'note'] },
  // 2026-12-28 — clearing work put out for agents to offer on (the owner: "shouldn't we advertise it for registered clearance agents to
  // take the clearance job?"): the trader's page, and the agent's.
  { id: 'business-clearing-offers', apps: ['business', 'console'], group: 'daily', steps: 5, notes: ['why', 'note', 'note'] },
  { id: 'business-clearing-work', apps: ['business', 'console'], group: 'daily', steps: 5, notes: ['why', 'careful'] },
  { id: 'business-clearing-authorisation', apps: ['business', 'console'], group: 'daily', steps: 4, notes: ['why', 'note', 'note'] },
  { id: 'business-clearing-licence', apps: ['business', 'console'], group: 'daily', steps: 4, notes: ['why', 'careful'] },
  // 2026-11-02 — the bell in every phone app: a notice about something opens it in one tap.
  { id: 'notices-bell', apps: ['agent', 'mdp', 'fleet', 'driver', 'vendor', 'send'], group: 'daily', steps: 6, notes: ['careful', 'note', 'note'] },
  // A business's parcels (the user, 2026-10-29: "Billed to the business"; "A prepaid balance").
  { id: 'business-parcels', apps: ['business'], group: 'daily', steps: 5, notes: ['why', 'note', 'note', 'note', 'note', 'note'] },
  { id: 'business-loads', apps: ['business'], group: 'freight', steps: 9, notes: ['why', 'note', 'note', 'note', 'note', 'note', 'note', 'note', 'note', 'note', 'note', 'note', 'note', 'note'] },
  // Coming in (inbound, reading A): what suppliers send to the business's own places, never its price.
  { id: 'business-coming-in', apps: ['business'], group: 'freight', steps: 5, notes: ['note', 'note', 'why', 'note', 'note'] },
  // 2026-12-24 — a television at the dock or in the office that shows the loads by itself, connected from the phone (seebuyget.com/tv).
  { id: 'business-screens', apps: ['business'], group: 'daily', steps: 5, notes: ['note', 'careful', 'note', 'note', 'note'] },
  // Exports to the port (the user, 2026-10-27): the road and the papers, never the sea.
  { id: 'business-exports', apps: ['business'], group: 'freight', steps: 6, notes: ['note', 'why', 'note', 'note'] },
  // Where road meets rail (the user, 2026-10-29: "in help page an explanation as to why and what"): the truck timed to the
  // train, and the road leg that waits for the railway's word. Read by whoever posts it, carries it, or runs the office.
  // A forwarder's FIATA bill (the user, 2026-10-28/29): held, checked and explained, never issued; membership looked up by the user.
  { id: 'business-fbl', apps: ['business', 'console'], group: 'freight', steps: 4, notes: ['why', 'careful', 'note'] },
  { id: 'road-meets-rail', apps: ['business', 'driver', 'fleet', 'console'], group: 'freight', steps: 5, notes: ['why', 'why', 'note', 'note'] },
  // An export by air (the user, 2026-10-29: "we move on to air"): the road to the cargo terminal, timed to the airline's
  // latest acceptance time; read by whoever posts it, carries it, or runs the office.
  { id: 'air-export', apps: ['business', 'driver', 'fleet', 'console'], group: 'freight', steps: 4, notes: ['why', 'why', 'careful', 'note', 'careful', 'note', 'careful', 'note', 'note', 'careful', 'note'] },
  // An import by air: the road leg from the handler's shed waits for every release (2026-10-29).
  { id: 'air-import', apps: ['business', 'driver', 'fleet', 'console'], group: 'freight', steps: 4, notes: ['why', 'why', 'careful', 'note', 'careful', 'why', 'note', 'careful', 'note', 'careful', 'note'] },
  { id: 'business-note', apps: ['business'], group: 'freight', steps: 4, notes: ['note', 'note', 'note', 'note', 'why', 'rare', 'rare'] },
  { id: 'business-runs', apps: ['business'], group: 'freight', steps: 4 },
  { id: 'business-contracts', apps: ['business'], group: 'freight', steps: 3, notes: ['why', 'note', 'rare', 'note', 'note', 'why', 'note', 'note', 'rare'] },
  // 2026-12-28 — a contract by link, from either side (the owner: "build the invitation link both directions").
  { id: 'business-invite-carrier', apps: ['business', 'console'], group: 'freight', steps: 5, notes: ['why', 'note', 'note'] },
  { id: 'business-clients', apps: ['business'], group: 'freight', steps: 4, notes: ['note'] },
  { id: 'quotations', apps: ['business', 'console'], group: 'freight', steps: 4, notes: ['why'] },
  // 2026-12-01 — the first article with a drawing: a shelf with its letters, colours and row numbers (HelpPicture).
  { id: 'shop-shelves', apps: ['agent'], group: 'start', steps: 5, notes: ['note', 'note', 'why', 'note', 'note', 'note', 'note'], picture: 'shelf' },
  // 2026-12-24 — a television in the shop: where the parcel goes on the shelf, where one is taken from, what comes in and goes out.
  { id: 'shop-screens', apps: ['agent'], group: 'start', steps: 4, notes: ['note', 'careful', 'note', 'note'] },
  { id: 'message-shop', apps: ['send', 'agent'], group: 'daily', steps: 3, notes: ['careful', 'note'] },
  { id: 'parcel-problem', apps: ['send', 'agent', 'vendor', 'console'], group: 'wrong', site: true, steps: 5, notes: ['why', 'why', 'why', 'note', 'note', 'note', 'why', 'note', 'note'] },
  { id: 'thermal-labels', apps: ['agent', 'vendor', 'business'], group: 'daily', steps: 4, notes: ['note', 'why'] },
  // 2026-12-22 — our label on each package of a load, switched on by its sender (the owner: "create a label for this load").
  // 2026-12-24 — a load of several packages: its lines, how the packages are told apart, and the packing list.
  { id: 'load-labels', apps: ['send', 'agent', 'business', 'driver'], group: 'freight', steps: 5, notes: ['note', 'why', 'note'] },
  { id: 'bag-seals', apps: ['agent', 'mdp', 'driver', 'vendor', 'console'], group: 'daily', steps: 8, notes: ['note'], picture: 'bag-seal' },
  { id: 'held-on-the-road', apps: ['driver', 'business', 'console'], group: 'wrong', steps: 4, notes: ['note'] },
  { id: 'load-seals', apps: ['business'], group: 'freight', steps: 5, notes: ['why', 'note'], picture: 'load-seal' },
  { id: 'tampering', apps: ['driver', 'agent', 'mdp', 'console'], group: 'wrong', steps: 5, notes: ['note', 'why'] },
  { id: 'scan-a-parcel', apps: ['agent', 'mdp'], group: 'daily', steps: 4, notes: ['why'] },
  // Reading B (2026-10-26): a store's parcels handed in at a hub, in bulk — the hub's side and the store's.
  { id: 'hub-bulk', apps: ['mdp', 'vendor'], group: 'daily', steps: 7, notes: ['note', 'why'] },
  // A hub's own cards on its home screen: when it is open and how to reach it; what it moves bags on, and how they come back.
  { id: 'hub-hours', apps: ['mdp'], group: 'start', steps: 3, notes: ['note', 'note', 'note'] },
  { id: 'hub-carriers', apps: ['mdp'], group: 'daily', steps: 4, notes: ['note'] },
  // 2026-12-09: the bays on a hub's floor, named so the sort answer can say where a bag stands.
  { id: 'hub-bays', apps: ['mdp'], group: 'start', steps: 3, notes: ['note'] },
  // 2026-11-02 — a hub's space (the owner: "shouldn't a hub also declare its space?"): what to say, what happens when full;
  // and, for whoever holds a bag, a bag that waits for room at its hub.
  { id: 'hub-space', apps: ['mdp'], group: 'start', steps: 4, notes: ['note', 'note', 'why', 'note'] },
  { id: 'bag-waits', apps: ['agent', 'mdp', 'vendor'], group: 'daily', steps: 3, notes: ['note', 'why'] },
  // The public logistics directory (2026-10-30): whether a firm is shown, its own line, and how to be reached.
  { id: 'logistics-directory', apps: ['business', 'fleet'], group: 'start', steps: 4, notes: ['why', 'note', 'note', 'note', 'note', 'note'] },
  // A store calls an order off (2026-10-27): its money back, or the goods back at a price.
  { id: 'call-off-order', apps: ['vendor'], group: 'daily', steps: 4, notes: ['note'] },
  // Goods coming back to a person, brought to their door instead of the shop (2026-10-27: "Mobile money first").
  { id: 'goods-coming-back', apps: ['send'], group: 'wrong', steps: 4, notes: ['note'] },
  // 2026-11-15 — connecting a webshop, for its developer: public, so the Store app's "Send to my developer" link opens it (the owner).
  { id: 'connect-your-shop', apps: ['vendor', 'home'], group: 'start', site: true, steps: 6, notes: ['careful', 'note', 'note'] },
  // 2026-11-15 — a load paid first: the driver's pay held 24 hours, a problem decided by the protocol (the owner: "a protocol
  // can be explained to all parties"). Public, so every party reads the same page; every decision notice links to it.
  { id: 'when-something-goes-wrong', apps: ['send', 'driver', 'agent', 'mdp', 'business', 'vendor', 'console'], group: 'wrong', site: true, steps: 5, notes: ['note', 'note', 'why', 'careful'] },
  // 2026-11-19 — a parcel across a border (the plan, step 6): public, as the protocol page is — the sender, the receiver, both
  // shops, the hubs and the clearing agent read the same page, and a receiver abroad may meet SeeBuyGet first through it.
  { id: 'parcel-from-abroad', apps: ['send', 'agent', 'mdp', 'business', 'console'], group: 'daily', site: true, steps: 6, notes: ['why', 'note', 'careful', 'note'] },
  // 2026-11-23 — a parcel to another EU country by a road route (the Netherlands–Bulgaria plan, step 3d): public, as the page from
  // abroad is: the sender, both shops, the route's drivers and the receiver read the same page.
  { id: 'parcel-in-the-eu', apps: ['send', 'agent', 'mdp', 'driver', 'business', 'vendor', 'console'], group: 'daily', site: true, steps: 6, notes: ['why', 'note', 'note'] },
  { id: 'gs1-codes', apps: ['vendor', 'business'], group: 'start', steps: 4, notes: ['why', 'note'] },
  { id: 'no-signal', apps: ['agent', 'mdp', 'fleet', 'driver', 'vendor', 'send'], group: 'daily', steps: 6, notes: ['careful', 'why', 'note'] },
  { id: 'consignment-note', apps: ['agent', 'driver', 'fleet'], group: 'freight', steps: 5, notes: ['why', 'careful', 'note', 'note', 'note', 'note', 'rare', 'note', 'note'] },
  { id: 'freight-delivery', apps: ['agent', 'driver'], group: 'freight', steps: 5, notes: ['note', 'why', 'note', 'note'] },
  { id: 'sender-instructions', apps: ['agent', 'driver', 'fleet', 'business'], group: 'freight', steps: 5, notes: ['note', 'note', 'note'] },
  { id: 'freight-tracking', apps: ['agent', 'send'], group: 'freight', steps: 3, notes: ['why', 'note', 'note'] },
  // 2026-12-23 — the two sides of a load on the road: writing to each other, its photographs, and a load that should have arrived.
  { id: 'load-on-the-road', apps: ['send', 'agent', 'driver', 'vendor', 'business'], group: 'freight', steps: 5, notes: ['note', 'note', 'note', 'note'] },
  // 2026-12-29 — a load no driver takes (the owner: "Build all three"): told in time, and each change in one tap.
  { id: 'load-no-driver', apps: ['send', 'agent', 'vendor', 'business'], group: 'freight', steps: 5, notes: ['note', 'note', 'note', 'note'] },
  { id: 'manager-dispatch', apps: ['fleet', 'driver'], group: 'freight', steps: 3, notes: ['why'] },
  { id: 'fleet-orders', apps: ['fleet'], group: 'freight', steps: 4, notes: ['note', 'note'] },
  { id: 'fleet-contract-link', apps: ['fleet', 'console'], group: 'freight', steps: 4, notes: ['why', 'note', 'note'] },
  { id: 'fleet-order-sheet', apps: ['fleet'], group: 'freight', steps: 5, notes: ['note', 'note', 'note', 'note'] },
  { id: 'fleet-plan', apps: ['fleet'], group: 'freight', steps: 8, notes: ['why', 'note', 'note', 'why', 'note', 'note', 'why', 'why', 'note', 'note'] },
  { id: 'fleet-plan-adviser', apps: ['fleet'], group: 'freight', steps: 6, notes: ['note', 'note', 'note', 'note', 'why'] },
  { id: 'fleet-partners', apps: ['fleet'], group: 'freight', steps: 8, notes: ['note', 'note', 'note', 'rare'] },
  { id: 'papers-that-expire', apps: ['fleet', 'driver', 'console'], group: 'account', steps: 6, notes: ['why', 'why', 'rare', 'note', 'note'] },
  { id: 'hand-back', apps: ['driver', 'agent', 'fleet'], group: 'freight', steps: 4, notes: ['note'] },
  { id: 'hours-of-service', apps: ['driver', 'fleet'], group: 'freight', steps: 7, notes: ['why'] },
  // 2026-12-18 — a break within a shift, its reminder, the fleet office's line, and a shift left running (the owner: "build 1 to 5").
  { id: 'driver-breaks', apps: ['driver', 'fleet'], group: 'daily', steps: 6, notes: ['note', 'why', 'note'] },
  { id: 'when-to-change', apps: ['agent', 'mdp', 'fleet', 'driver', 'vendor', 'send', 'home', 'console'], group: 'account', site: true, steps: 2, notes: ['careful'] },
  // 2026-11-01/02 — the apps feel native (the owner: "If needed, update the help pages too"). All inside the apps: none is
  // about getting in or getting started on the public site, which keeps its own list (help.test).
  // The call to install, pinned until the app is installed, and its guide to notifications; the shortcuts on its icon.
  // 2026-11-30 — THE PARTNER APP'S OWN HELP (the owner asked whether its help was up to date: it had only the five articles every
  // app shares). Joining a company, what is owed to its hands, its money, payments at its counters, and what we owe it by the week.
  // Each says what the screens do today and promises nothing more (the fee and whose money it is are legal.html L62, L75, L76).
  // 2026-12-09 — and where the office of the country is: on the invitation, and in Settings once joined (note4).
  // 2026-12-29 — note5: its contact at SeeBuyGet, by name, who can open the app to see what the partner sees.
  { id: 'partner-join', apps: ['partner'], group: 'start', steps: 4, notes: ['note', 'note', 'careful', 'note', 'note'] },
  // 2026-12-29 — the account it keeps for our money: given once, checked by two of our staff, its lines put in once a week.
  // 2027-01-01 — note2 said that we could never pay from it: the key it gives itself does (partner-payment-key), and note6 where to open it.
  { id: 'partner-bank-account', apps: ['partner'], group: 'start', steps: 5, notes: ['careful', 'note', 'note', 'note', 'note', 'note'] },
  // 2026-12-29 — what people write to the addresses of its country, answered in its app and read along by us (country-mail.service.ts).
  { id: 'partner-messages', apps: ['partner'], group: 'daily', steps: 5, notes: ['careful', 'note', 'note', 'note', 'note'] },
  { id: 'partner-counter-payments', apps: ['partner'], group: 'start', steps: 4, notes: ['note', 'careful', 'note', 'note', 'rare', 'rare'] },
  // 2027-01-01 — the key its shops and drivers are paid with, put in by the company itself.
  { id: 'partner-payment-key', apps: ['partner'], group: 'start', steps: 4, notes: ['careful', 'note', 'note', 'careful', 'rare'] },
  { id: 'partner-what-we-owe', apps: ['partner'], group: 'daily', steps: 3, notes: ['note', 'note', 'note', 'why'] },
  { id: 'partner-money', apps: ['partner'], group: 'daily', steps: 5, notes: ['note', 'note', 'note', 'note', 'rare'] },
  { id: 'partner-weekly-statement', apps: ['partner'], group: 'daily', steps: 3, notes: ['note', 'note', 'note'] },
  // 2026-12-26 — a carrier that sells trips where SeeBuyGet only matches: the permission, its prices, paying everybody each week;
  // the shop's take-in for it, and what the hands see of its payments. The console's side is a staff article.
  { id: 'carrier-permission', apps: ['partner'], group: 'start', steps: 4, notes: ['careful', 'note'] },
  // 2026-12-26 — the landing page of seebuyget.com/partner and its form, read before anybody signs in; and a hold put on by our staff.
  { id: 'become-a-partner', apps: ['partner', 'home'], group: 'start', site: true, steps: 4, notes: ['note', 'note', 'note'] },
  { id: 'partner-on-hold', apps: ['partner'], group: 'wrong', steps: 3, notes: ['careful', 'note'] },
  { id: 'carrier-prices', apps: ['partner'], group: 'start', steps: 4, notes: ['note', 'note', 'careful'] },
  { id: 'carrier-pay', apps: ['partner'], group: 'daily', steps: 4, notes: ['note', 'note', 'careful', 'note'] },
  { id: 'take-in-for-a-carrier', apps: ['agent'], group: 'daily', steps: 5, notes: ['careful', 'note', 'note', 'careful', 'note'] },
  { id: 'carrier-pays-you', apps: ['agent', 'mdp', 'driver', 'fleet'], group: 'daily', steps: 4, notes: ['note', 'note', 'careful'] },
  // 2026-12-06 — note 4: no badge photo under a driver's badge: their ID compared, and the number on it checked.
  { id: 'hub-floor-round', apps: ['mdp'], group: 'daily', steps: 6, notes: ['note', 'note', 'note', 'careful'] },
  { id: 'hub-down', apps: ['mdp'], group: 'wrong', steps: 6, notes: ['note', 'careful'] },
  // 2026-12-08 — the floor with no signal (hub plan part 2; the owner, D2 and D3): sorting from the kept table, bags received,
  // the moves the server asks for, and the sign-in kept on a confirmed phone.
  { id: 'hub-no-signal', apps: ['mdp'], group: 'daily', steps: 5, notes: ['note', 'careful', 'note'] },
  // 2026-12-08 — its level and bag size (hub plan part 3, D1): worked out, never chosen; doors and bag size said by its owner.
  { id: 'hub-level', apps: ['mdp'], group: 'start', steps: 4, notes: ['note', 'note'] },
  // 2026-12-08 — bags checked in and each sort confirmed (hub plan part 4, D4 + D5): required at a sort centre, switched on below.
  { id: 'hub-checks', apps: ['mdp'], group: 'daily', steps: 4, notes: ['note', 'careful', 'note'] },
  // 2026-12-08 — cut-off times per next stop and weekday, and a vehicle loaded by one badge and bag after bag (hub plan part 5, D9).
  { id: 'hub-out-on-time', apps: ['mdp'], group: 'daily', steps: 5, notes: ['note', 'careful', 'note'] },
  // 2026-12-08 — one list of what needs attention at a standard hub or a sort centre, each row with the act that clears it (part 6).
  { id: 'hub-attention', apps: ['mdp'], group: 'daily', steps: 6, notes: ['note', 'careful', 'note'] },
  // 2026-12-08 — a hub's people (hub plan part 7, D6–D8): supervisors and clerks, how many by level, switching person on a shared
  // phone, and the parcels each person received, sorted and loaded — never hours, never pay.
  { id: 'hub-people', apps: ['mdp'], group: 'start', steps: 6, notes: ['note', 'careful', 'note', 'careful'] },
  // 2026-12-09 — a desk beside the scanning, the wall board and printing in a batch (hub plan part 8, D10 "a").
  { id: 'hub-desk-wall', apps: ['mdp'], group: 'daily', steps: 5, notes: ['note', 'careful', 'note', 'note'] },
  // 2026-12-09 — a screen on the wall, nobody signed in on it, taken off at any time (weakness A2); 2026-12-24 — connected from the phone, at seebuyget.com/tv.
  { id: 'hub-wall-screen', apps: ['mdp'], group: 'start', steps: 5, notes: ['note', 'careful', 'note', 'note', 'note'] },
  // 2026-12-09 — a shop or a hub stopped by SeeBuyGet staff (the owner's S3): what stops, what goes on, how it answers.
  { id: 'shop-stopped', apps: ['agent'], group: 'wrong', steps: 3, notes: ['note', 'careful'] },
  { id: 'hub-stopped', apps: ['mdp'], group: 'wrong', steps: 3, notes: ['note', 'careful'] },
  // 2027-01-01 — and a driver: what is aboard, the day we look again, and how to answer.
  { id: 'driver-stopped', apps: ['driver'], group: 'wrong', steps: 3, notes: ['note', 'note'] },
  // 2026-12-08 — the driver's side of a hub's load-out list: opened from the bell, counted, confirmed (a part 5 follow-up).
  { id: 'driver-load-out', apps: ['driver'], group: 'daily', steps: 4, notes: ['careful', 'note', 'note'] },
  { id: 'sort-or-hand-out', apps: ['mdp'], group: 'start', steps: 6, notes: ['note', 'note'] },
  { id: 'zones-you-serve', apps: ['mdp'], group: 'start', steps: 4, notes: ['note'] },
  { id: 'hub-sort-fee', apps: ['mdp'], group: 'daily', steps: 4, notes: ['note', 'note'] },
  // 2026-12-14 — what the hub was paid, this week and last, in Hub settings: read from its company's books (its owner's).
  // 2026-12-15 — steps 5 and 6: what is still owed now and the last payment; receiving in units (step 3).
  // 2026-12-15 — step 7: why a morning's payments passed the hub by, and the one tap to set its payout number.
  { id: 'hub-what-you-were-paid', apps: ['mdp'], group: 'daily', steps: 9, notes: ['note', 'note'] },
  { id: 'bag-from-another-country', apps: ['mdp'], group: 'daily', steps: 7, notes: ['careful', 'note'] },
  { id: 'parcels-abroad-at-the-hub', apps: ['mdp'], group: 'daily', steps: 6, notes: ['note', 'note'] },
  { id: 'new-tote', apps: ['mdp'], group: 'daily', steps: 5, notes: ['note', 'note'] },
  { id: 'weigh-a-parcel', apps: ['mdp'], group: 'daily', steps: 3, notes: ['note'] },
  { id: 'set-aside-at-the-sort', apps: ['mdp'], group: 'daily', steps: 4, notes: ['note', 'careful'] },
  { id: 'hub-arrivals-empties', apps: ['mdp'], group: 'daily', steps: 4, notes: ['note', 'note'] },
  { id: 'shop-closed', apps: ['driver'], group: 'wrong', steps: 5, notes: ['note'] },
  { id: 'road-route-and-badge', apps: ['driver'], group: 'daily', steps: 5, notes: ['note', 'note', 'note'] },
  // 2026-12-05 — the badge photo counters see: a courier sends a new one with their ID, a fleet's driver gets theirs from the office.
  // 2026-12-06 — note 3: with none, a counter asks for the ID card or passport and may check its number.
  { id: 'badge-photo', apps: ['driver'], group: 'account', steps: 6, notes: ['careful', 'why', 'note', 'note'] },
  { id: 'what-is-aboard', apps: ['driver', 'fleet'], group: 'freight', steps: 5, notes: ['note'] },
  { id: 'romania-bulgaria-codes', apps: ['driver', 'fleet'], group: 'freight', steps: 5, notes: ['note', 'why'] },
  { id: 'moyale-border-manifest', apps: ['driver', 'fleet'], group: 'freight', steps: 4, notes: ['note'] },
  { id: 'vehicle-breakdown', apps: ['driver'], group: 'wrong', steps: 5, notes: ['careful', 'note', 'note', 'note'] },
  { id: 'own-vehicle-upkeep', apps: ['driver'], group: 'account', steps: 6, notes: ['note'] },
  { id: 'driver-earnings', apps: ['driver'], group: 'daily', steps: 7, notes: ['note'] },
  // 2026-12-27 — their own numbers: what they did, when they are busiest, how much was on time (shared/numbers/).
  { id: 'your-numbers', apps: ['driver', 'agent', 'fleet', 'mdp', 'vendor'], group: 'daily', steps: 7, notes: ['why', 'note', 'note', 'why'] },
  // 2026-12-27 — a low rating is looked at by a person: say something first, and object to a pause (driver/screens/RatingSheet.tsx).
  { id: 'low-rating', apps: ['driver'], group: 'daily', steps: 4, notes: ['why', 'note', 'note'] },
  { id: 'road-reports', apps: ['driver'], group: 'daily', steps: 5, notes: ['careful', 'note'] },
  { id: 'fleet-vehicles', apps: ['fleet'], group: 'start', steps: 6, notes: ['note', 'note', 'note', 'note', 'note'] },
  { id: 'fleet-upkeep', apps: ['fleet'], group: 'daily', steps: 6, notes: ['note', 'careful', 'note'] },
  { id: 'standing-still', apps: ['fleet'], group: 'daily', steps: 4, notes: ['note', 'why'] },
  { id: 'company-papers', apps: ['fleet'], group: 'account', steps: 4, notes: ['careful', 'note'] },
  { id: 'fleet-live-map', apps: ['fleet'], group: 'daily', steps: 5, notes: ['why', 'note', 'note', 'note'] },
  { id: 'fleet-runs', apps: ['fleet'], group: 'freight', steps: 6, notes: ['note', 'note', 'why'] },
  { id: 'fleet-lines', apps: ['fleet'], group: 'freight', steps: 3, notes: ['note', 'note'] },
  { id: 'fleet-sites', apps: ['fleet'], group: 'start', steps: 5, notes: ['note', 'note'] },
  // Yards that hold empty containers, found from the Fleet app; what a visitor found, said beside the yard's own words (2026-12-02).
  { id: 'fleet-yards', apps: ['fleet'], group: 'start', steps: 3, notes: ['note'] },
  { id: 'who-drives', apps: ['fleet', 'driver'], group: 'freight', steps: 4, notes: ['note'] },
  { id: 'fleet-earnings', apps: ['fleet'], group: 'daily', steps: 8, notes: ['note', 'note'] },
  { id: 'fleet-own-system', apps: ['fleet'], group: 'account', steps: 6, notes: ['careful', 'note', 'note'] },
  { id: 'store-make-a-label', apps: ['vendor'], group: 'daily', steps: 7, notes: ['note', 'note', 'rare'] },
  { id: 'store-papers-abroad', apps: ['vendor'], group: 'daily', steps: 5, notes: ['careful', 'note'] },
  { id: 'store-balance', apps: ['vendor'], group: 'daily', steps: 6, notes: ['note'] },
  { id: 'store-nobody-collected', apps: ['vendor'], group: 'wrong', steps: 4, notes: ['careful'] },
  // 2026-12-30 — what is the seller's alone: goods a buyer did not take, and the lesson with its practice sale.
  { id: 'goods-back-from-a-buyer', apps: ['vendor'], group: 'wrong', steps: 4, notes: ['careful', 'note', 'note'] },
  { id: 'seller-learn', apps: ['vendor'], group: 'start', steps: 4, notes: ['note', 'note'] },
  { id: 'store-shipments-list', apps: ['vendor'], group: 'daily', steps: 4, notes: ['note'] },
  { id: 'hand-in-at-another-shop', apps: ['vendor', 'business'], group: 'daily', steps: 5, notes: ['note'] },
  { id: 'store-sent-as-freight', apps: ['vendor'], group: 'freight', steps: 5, notes: ['note', 'note'] },
  { id: 'store-books', apps: ['vendor'], group: 'daily', steps: 5, notes: ['note'] },
  { id: 'store-dock', apps: ['vendor'], group: 'daily', steps: 6, notes: ['careful', 'note'] },
  { id: 'business-collect-from-your-place', apps: ['business'], group: 'daily', steps: 6, notes: ['note'] },
  { id: 'store-what-buyer-pays', apps: ['vendor'], group: 'start', steps: 5 },
  { id: 'store-how-buyers-see-you', apps: ['vendor'], group: 'start', steps: 4, notes: ['note', 'careful', 'note'] },
  { id: 'store-where-you-are', apps: ['vendor'], group: 'start', steps: 3, notes: ['note', 'note'] },
  { id: 'email-the-collection-code', apps: ['vendor', 'business'], group: 'daily', steps: 4, notes: ['careful', 'note'] },
  { id: 'store-your-developer', apps: ['vendor'], group: 'account', steps: 6, notes: ['careful'] },
  // 2026-12-30 — a parcel sold in a chat: the digits, a look, the payment to the seller, and only then the hand-over (agent/screens/SaleSteps.tsx).
  { id: 'sold-in-a-chat', apps: ['agent'], group: 'daily', steps: 6, notes: ['careful', 'note', 'note', 'note'] },
  { id: 'take-in-a-parcel', apps: ['agent'], group: 'daily', steps: 7, notes: ['note', 'note', 'note', 'careful', 'rare', 'note', 'careful'] },
  { id: 'take-in-a-booked-parcel', apps: ['agent'], group: 'daily', steps: 5, notes: ['note', 'note', 'careful', 'careful', 'note', 'note'] },
  // 2026-12-14 — note 4: a parcel nobody collects, told on the shop's bell at each step, each notice opening the parcel.
  { id: 'hand-out-a-parcel', apps: ['agent'], group: 'daily', steps: 7, notes: ['careful', 'note', 'note', 'note'] },
  // 2026-12-06 — note 4: no badge photo under a driver's badge: their ID compared, and the number on it checked.
  // 2026-12-13 — note 6: a bus driver's printed card, scanned or its badge and code typed; never the badge alone.
  { id: 'bus-and-bags', apps: ['agent'], group: 'daily', steps: 8, notes: ['note', 'careful', 'note', 'careful', 'note', 'note', 'note'] },
  // 2026-12-16 — a box staff closed going to the hub (E8, `to_hub`): the shop scans it out, the driver carries it, the hub keeps it.
  { id: 'closed-box-to-the-hub', apps: ['agent', 'driver', 'mdp'], group: 'daily', steps: 4, notes: ['note'] },
  // 2026-12-17 — a shift ended with bags of parcels still aboard (E13): the driver says why in one tap; the next shop or hub is told.
  // 2026-12-17 (round 6) — and ended with no signal, refused when sent: the line at the top, one tap to say why; the driver's own count.
  { id: 'bags-aboard-at-shift-end', apps: ['driver', 'agent', 'mdp'], group: 'daily', steps: 6, notes: ['note', 'note'] },
  { id: 'undo-a-drop-off', apps: ['agent'], group: 'wrong', steps: 3, notes: ['careful'] },
  { id: 'close-the-shop-for-now', apps: ['agent'], group: 'daily', steps: 3, notes: ['note'] },
  { id: 'wallet-and-earnings', apps: ['agent'], group: 'daily', steps: 11, notes: ['note', 'note', 'note', 'note'] },
  { id: 'your-price', apps: ['agent'], group: 'daily', steps: 3, notes: ['careful', 'note'] },
  { id: 'shop-place-hours-photo', apps: ['agent'], group: 'start', steps: 4, notes: ['note', 'note', 'note', 'note', 'note', 'note', 'note'] },
  // 2026-12-15 (E6) — a holiday planned ahead, never shorter hours: its days, who is told, and that no shop is closed by itself.
  { id: 'shop-closures', apps: ['agent'], group: 'daily', steps: 4, notes: ['note', 'note', 'note', 'careful', 'note'] },
  // 2026-12-24 — a busy day: today's closing time moved later in two taps, in a shop and in a hub; it ends by itself.
  { id: 'open-longer', apps: ['agent', 'mdp'], group: 'daily', steps: 4, notes: ['note', 'note', 'careful', 'note'] },
  { id: 'site-tools', apps: ['agent', 'mdp'], group: 'start', steps: 6, notes: ['note', 'careful'] },
  { id: 'trading-licence-renewal', apps: ['agent'], group: 'account', steps: 4, notes: ['careful', 'note'] },
  { id: 'shop-records', apps: ['agent'], group: 'daily', steps: 5 },
  // 2026-12-13 — posters and guides from SeeBuyGet, in the Shop app (the staff library, step 3).
  { id: 'shop-materials', apps: ['agent'], group: 'daily', steps: 3, notes: ['note', 'note'] },
  // 2026-12-14 — the shop's lessons: a practice round on the real screens, situations, and a test (shared/learn).
  { id: 'shop-learn', apps: ['agent'], group: 'start', steps: 5, notes: ['note', 'note', 'note', 'note'] },
  // 2026-12-14 (training, slice 2, part 3) — Learn in the Hub, Driver and Fleet apps.
  { id: 'app-learn', apps: ['mdp', 'driver', 'fleet'], group: 'start', steps: 4, notes: ['note', 'note', 'note'] },
  // 2026-12-25 — Learn in the Business app: two lessons, the first with a practice round on an example business.
  { id: 'business-learn', apps: ['business'], group: 'start', steps: 4, notes: ['note', 'note', 'note'] },
  { id: 'freight-from-the-counter', apps: ['agent'], group: 'freight', steps: 4, notes: ['careful', 'careful', 'note'] },
  { id: 'space-and-lots', apps: ['agent'], group: 'freight', steps: 6, notes: ['careful', 'note'] },
  // 2026-12-27 — where our own company sells: by phone or QR code first, cash second (apps/agent/screens/CounterPayCard.tsx).
  { id: 'how-a-parcel-is-paid', apps: ['agent'], group: 'daily', steps: 5, notes: ['careful', 'note', 'note', 'note'] },
  { id: 'pay-by-phone-at-the-counter', apps: ['agent'], group: 'daily', steps: 5, notes: ['note', 'careful', 'note'] },
  { id: 'what-the-partner-owes-you', apps: ['agent', 'mdp', 'driver', 'fleet'], group: 'daily', steps: 5, notes: ['note'] },
  { id: 'start-and-end-a-shift', apps: ['driver'], group: 'start', steps: 6, notes: ['note', 'careful', 'note'] },
  { id: 'your-own-vehicles', apps: ['driver'], group: 'account', steps: 5, notes: ['note', 'note', 'rare'] },
  { id: 'saved-trips', apps: ['driver', 'fleet'], group: 'daily', steps: 5, notes: ['note', 'note', 'note'] },
  { id: 'trailers', apps: ['driver', 'fleet'], group: 'daily', steps: 6, notes: ['careful', 'note'] },
  { id: 'what-your-vehicle-takes', apps: ['driver'], group: 'daily', steps: 6, notes: ['note', 'note'] },
  { id: 'find-work', apps: ['driver'], group: 'daily', steps: 6, notes: ['note', 'note', 'why', 'note', 'note'] },
  { id: 'at-pickup', apps: ['driver'], group: 'freight', steps: 7, notes: ['careful', 'note'] },
  { id: 'paid-at-the-door', apps: ['driver'], group: 'freight', steps: 6, notes: ['careful', 'note', 'note'] },
  { id: 'connect-mollie', apps: ['driver', 'fleet'], group: 'account', steps: 4, notes: ['note', 'note', 'careful'] },
  { id: 'payout-number', apps: ['driver', 'agent', 'mdp'], group: 'account', steps: 4, notes: ['careful', 'note'] },
  { id: 'fiscal-codes-ro-bg', apps: ['business', 'agent', 'send'], group: 'freight', steps: 6, notes: ['note', 'note', 'careful'] },
  { id: 'load-delivery-code', apps: ['business', 'agent', 'send'], group: 'freight', steps: 6, notes: ['note', 'careful'] },
  { id: 'unusual-loads', apps: ['business', 'agent', 'send'], group: 'freight', steps: 5, notes: ['note', 'note'] },
  { id: 'withdraw-or-rate-a-load', apps: ['business'], group: 'freight', steps: 4, notes: ['note'] },
  { id: 'load-invoice-and-manifest', apps: ['business'], group: 'freight', steps: 5, notes: ['note', 'careful', 'note'] },
  { id: 'parcel-account-book', apps: ['business'], group: 'daily', steps: 5, notes: ['note'] },
  { id: 'customs-clearing', apps: ['business'], group: 'daily', steps: 5, notes: ['note', 'note'] },
  { id: 'import-by-sea-or-road', apps: ['business'], group: 'freight', steps: 6, notes: ['note', 'why'] },
  { id: 'run-a-yard', apps: ['business'], group: 'start', steps: 4, notes: ['note', 'note', 'note'] },
  { id: 'your-system-and-keys', apps: ['business'], group: 'account', steps: 6, notes: ['note', 'note'] },
  { id: 'gln-and-gsin', apps: ['business'], group: 'start', steps: 4, notes: ['note'] },
  { id: 'eu-goods-tick', apps: ['business', 'vendor', 'agent', 'send'], group: 'daily', steps: 3, notes: ['why'] },
  { id: 'where-your-parcel-is', apps: ['send'], group: 'daily', steps: 5, notes: ['note'] },
  { id: 'rate-a-store', apps: ['send'], group: 'daily', steps: 3, notes: ['note', 'note'] },
  { id: 'tax-invoices-kenya', apps: ['send'], group: 'account', steps: 3, notes: ['note'] },
  { id: 'yes-it-is-me', apps: ['home', 'agent', 'mdp', 'vendor'], group: 'start', site: true, steps: 4, notes: ['careful', 'note', 'note'] },
  { id: 'invited-to-a-contract', apps: ['fleet', 'business', 'console'], group: 'start', site: true, steps: 5, notes: ['why', 'careful', 'note'] },
  { id: 'hub-from-invitation', apps: ['home'], group: 'start', site: true, steps: 4, notes: ['note'] },
  { id: 'your-seebuyget-apps', apps: ['agent', 'mdp', 'vendor'], group: 'account', steps: 4, notes: ['note'] },
  { id: 'send-a-parcel', apps: ['send'], group: 'start', steps: 6, notes: ['note', 'note', 'note', 'note', 'note', 'careful'] },
  { id: 'after-you-booked', apps: ['send'], group: 'daily', steps: 6, notes: ['note', 'note', 'note'] },
  // 2026-12-26 — where we only match: who carries it is chosen in the app, at the carrier's own price, and paid at the shop.
  { id: 'send-with-a-carrier', apps: ['send'], group: 'daily', steps: 5, notes: ['note', 'note', 'careful', 'careful'] },
  // 2026-12-14 — note 4: given up, or no answer for 14 days past the free time: staff decide; still theirs until then.
  { id: 'collect-a-parcel', apps: ['send'], group: 'daily', steps: 5, notes: ['note', 'note', 'rare', 'note', 'rare'] },
  { id: 'post-a-load-as-a-person', apps: ['send'], group: 'freight', steps: 9, notes: ['note', 'note', 'note', 'note', 'note'] },
  { id: 'weight-found-at-a-hub', apps: ['send', 'vendor'], group: 'wrong', steps: 3, notes: ['note', 'note'] },
  { id: 'sign-in-codes', apps: ['send', 'driver', 'fleet', 'business', 'partner', 'agent', 'mdp', 'vendor', 'home'], group: 'start', site: true, steps: 5, notes: ['careful', 'note', 'rare'] },
  { id: 'older-records', apps: ['agent', 'vendor', 'business', 'send'], group: 'daily', steps: 3, notes: ['note', 'note', 'note'] },
  { id: 'country-not-open', apps: ['home', 'send', 'driver', 'business', 'agent', 'mdp', 'fleet', 'vendor'], group: 'start', site: true, steps: 5, notes: ['note'] },
  // 2026-12-24 — a question typed in the help, answered from our own pages; one they do not answer is kept for our staff (AskBox.tsx).
  { id: 'ask-a-question', apps: ['home', 'agent', 'mdp', 'driver', 'fleet', 'vendor', 'send', 'business', 'partner'], group: 'start', site: true, steps: 3, notes: ['note', 'careful', 'why'] },
  { id: 'change-language', apps: ['agent', 'mdp', 'fleet', 'driver', 'vendor', 'send', 'business', 'partner'], group: 'account', steps: 3, notes: ['note', 'note', 'rare'] },
  { id: 'install-app', apps: ['agent', 'mdp', 'driver', 'fleet', 'vendor', 'send', 'business', 'partner'], group: 'start', steps: 6, notes: ['note', 'careful', 'note', 'note', 'why', 'note'] },
  // Back, a sheet swiped down, pulling down to refresh, and a business load's record in sections.
  { id: 'get-around', apps: ['agent', 'mdp', 'driver', 'fleet', 'vendor', 'send', 'business', 'partner'], group: 'start', steps: 5, notes: ['note', 'note', 'rare', 'note', 'note'] },
  // Share SeeBuyGet from every app's menu: one link of the person's own, counted to them.
  { id: 'share-seebuyget', apps: ['agent', 'mdp', 'driver', 'fleet', 'vendor', 'send', 'business', 'partner'], group: 'account', steps: 4, notes: ['note', 'note', 'note', 'note'] },
  // Unlock with fingerprint or face, under Settings: on and off, this phone only, back to the PIN or password.
  { id: 'fingerprint-unlock', apps: ['agent', 'mdp', 'driver', 'fleet', 'vendor', 'send', 'business', 'partner'], group: 'account', steps: 4, notes: ['note', 'note', 'careful', 'careful', 'careful', 'rare'] },
  // Words, a link or a photo shared into the app from another, sent into a chat (the five apps with chats).
  { id: 'share-into-chat', apps: ['agent', 'driver', 'fleet', 'vendor', 'send'], group: 'daily', steps: 5, notes: ['note', 'note', 'note', 'rare', 'rare'] },
  // A photo in a chat about a load or a parcel: filed first, then shown (the owner: "Damage claims should be fingerprinted").
  { id: 'chat-photos', apps: ['agent', 'driver', 'vendor', 'send'], group: 'daily', steps: 5, notes: ['note', 'note', 'note', 'note', 'why', 'rare'] },
  // No upload fails in silence: a photo made smaller, a file's limit said, every refusal with its size and what to do.
  { id: 'upload-refused', apps: ['agent', 'mdp', 'driver', 'fleet', 'vendor', 'send', 'business'], group: 'wrong', steps: 6, notes: ['note', 'note', 'why'] },
  // 2026-11-02 — messages in the car (the owner: "we start with 2"): read aloud by Android Auto and answered by voice, from
  // the Play app's Settings; conversations only.
  { id: 'car-messages', apps: ['driver'], group: 'daily', steps: 5, notes: ['careful', 'note', 'note', 'rare', 'note', 'why', 'note'] },
  // 2026-12-15 — a return a buyer asks for (backend buyer-return.service.ts): the buyer asks, the store answers, the counter takes it in.
  { id: 'send-a-store-parcel-back', apps: ['send'], group: 'daily', steps: 5, notes: ['note', 'note', 'why'] },
  { id: 'returns-buyers-ask', apps: ['vendor'], group: 'daily', steps: 5, notes: ['note', 'note', 'careful'] },
  { id: 'take-in-a-buyer-return', apps: ['agent'], group: 'daily', steps: 4, notes: ['note', 'careful'] },
];

const key = (id: string, part: string) => `help.${id}.${part}` as MessageKey;
const count = (n: number | undefined, id: string, part: 'step' | 'note', t: Translate) => (n ? Array.from({ length: n }, (_, i) => t(key(id, `${part}${i + 1}`))) : undefined);

/** One article, in the reader's language. */
export function articleOf(spec: ArticleSpec, t: Translate = translate): GuideArticle {
  const steps = count(spec.steps, spec.id, 'step', t);
  const notes = count(spec.notes?.length, spec.id, 'note', t);
  return { id: spec.id, apps: spec.apps, group: spec.group, title: t(key(spec.id, 'title')), summary: t(key(spec.id, 'summary')), ...(steps ? { steps } : {}), ...(notes ? { notes, noteKinds: spec.notes } : {}), ...(spec.picture ? { picture: { kind: spec.picture, caption: t(key(spec.id, 'picture')) } } : {}) };
}

/** Every article an app shows, in the reader's language. */
export function articles(t: Translate = translate): GuideArticle[] {
  return ARTICLE_SPECS.map((s) => articleOf(s, t));
}

/** The public site's articles — getting in and getting started — in the reader's language. */
export function siteArticles(t: Translate = translate): GuideArticle[] {
  return ARTICLE_SPECS.filter((s) => s.site).map((s) => articleOf(s, t));
}

/** One of the public site's articles by its address, or nothing — also for an article shown only inside an app. */
export function siteArticleById(id: string, t: Translate = translate): GuideArticle | undefined {
  const spec = ARTICLE_SPECS.find((s) => s.id === id && s.site);
  return spec ? articleOf(spec, t) : undefined;
}

/**
 * The apps an article is shown in, when it is shown only inside them — so a link to its old page on the public site
 * (before 2026-10-23) can say where it went. Nothing for a site article or an address that is no article.
 */
export function inAppOnly(id: string): PublicApp[] | undefined {
  const spec = ARTICLE_SPECS.find((s) => s.id === id && !s.site);
  return spec?.apps.filter((app): app is PublicApp => app !== 'console' && app !== 'home');
}

export function articlesFor(app: GuideApp, t: Translate = translate): GuideArticle[] {
  return articles(t).filter((a) => a.apps.includes(app));
}

/** One article by its address, or nothing. */
export function articleById(id: string, t: Translate = translate): GuideArticle | undefined {
  const spec = ARTICLE_SPECS.find((s) => s.id === id);
  return spec ? articleOf(spec, t) : undefined;
}
