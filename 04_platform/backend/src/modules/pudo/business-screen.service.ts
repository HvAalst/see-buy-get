import { Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { EntityService } from '../../foundation/entity/entity.service';
import type { Entity } from '../../foundation/entity/entity.types';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { boardSideOf, inRowOf, leavesFrom, outRowOf, type BoardClock } from './business-board';
import type { BusinessBoardRow, BusinessBoardView, BusinessScreensView, BusinessScreenView, ScreenShows } from './business-screen.types';
import { ConsignmentNoteService } from './consignment-note.service';
import { DispatchService } from './dispatch.service';
import { hubClockOf } from './hub-clock';
import { InboundService } from './inbound.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { ScreenNoticeService } from './screen-notice.service';
import { topicsGiven, topicsOffered, topicsOn, type ScreenTopicId } from './screen-notices';
import { Site, SiteService } from './site.service';
import { keyFingerprint, screenNameOf, TvService } from './tv.service';

/** One screen of a business: what it is called, what it shows, its key's fingerprint (never the key), who connected it and who took it off. */
interface BusinessScreen {
  screenId: string;
  entityId: string;
  name: string;
  shows: ScreenShows;
  siteId?: string;
  keyHash: string;
  connectedAt: string;
  connectedBy: string;
  lastSeenAt?: string;
  removedAt?: string;
  removedBy?: string;
  /** 2026-12-25 — the topics ticked for it (absent: nobody chose yet, the everyday ones), and its sound (absent: on). */
  topics?: ScreenTopicId[];
  sound?: boolean;
}

/** The most screens a business may have connected at once. */
export const BUSINESS_MOST_SCREENS = 10;
/** A screen reads its board every half minute: silent this long, it is off. */
export const SCREEN_ON_MS = 3 * 60_000;
/** When it was last seen is written down this often, not at every reading. */
const SEEN_KEPT_MS = 10 * 60_000;

/**
 * 2026-12-24 — A BUSINESS'S SCREENS (business-screen.types.ts): a television that shows what is coming in and going out, connected
 * from the Business app by scanning the code on it. Its key opens its board and nothing else — there is no sign-in on it to end or
 * to misuse. What it shows is changed, and it is taken off, from the phone; every screen there was stays in the list, with who
 * connected it and who took it off.
 */
@Injectable()
export class BusinessScreenService {
  private readonly screens = new PersistentMap<string, BusinessScreen>('business-screens');
  private readonly screensOf = this.screens.indexBy('entity', (s) => s.entityId);
  private readonly byKey = this.screens.indexBy('key', (s) => s.keyHash);
  /** When each screen last read its board, to the reading: the record keeps it every ten minutes. */
  private readonly seen = new Map<string, number>();

  constructor(
    private readonly entities: EntityService,
    private readonly inbound: InboundService,
    private readonly dispatch: DispatchService,
    private readonly notes: ConsignmentNoteService,
    private readonly sites: SiteService,
    private readonly tv: TvService,
    @Optional() private readonly through?: ScreenNoticeService,
  ) {}

  /** The business's screens: those connected now, newest first, then those taken off, newest first. */
  list(entityId: string, now: number = Date.now()): BusinessScreensView {
    const all = this.screensOf.of(entityId);
    const here = all.filter((s) => !s.removedAt).sort((a, b) => b.connectedAt.localeCompare(a.connectedAt));
    const off = all.filter((s) => s.removedAt).sort((a, b) => (b.removedAt ?? '').localeCompare(a.removedAt ?? ''));
    return {
      items: [...here, ...off].map((s) => this.viewOf(s, now)),
      connected: here.length,
      most: BUSINESS_MOST_SCREENS,
      places: this.sites.list(entityId, 'delivery').map((s) => ({ siteId: s.siteId, name: s.name })),
      offered: topicsOffered('business'),
    };
  }

  /** How many screens the business of this DID has connected now: none where it is no business. */
  connectedOfDid(did: string): number {
    const entity = this.entities.byDid(did);
    return entity ? this.screensOf.of(entity.entityId).filter((s) => !s.removedAt).length : 0;
  }

  /** THE CODE ON A SCREEN, SCANNED ON THE PHONE: everything that can refuse first, then the code is spent and the screen is this business's. */
  connect(entityId: string, input: { code: string; name: string; shows?: ScreenShows; siteId?: string }, by: string, now: number = Date.now()): BusinessScreenView {
    const name = this.named(input.name);
    const siteId = this.placeOf(entityId, input.siteId);
    if (this.screensOf.of(entityId).filter((s) => !s.removedAt).length >= BUSINESS_MOST_SCREENS) throw refused('INVALID_STATE', said('refuse.businessScreen.full', { most: BUSINESS_MOST_SCREENS }));
    const ask = this.tv.showing(input.code, now);
    const screen: BusinessScreen = {
      screenId: `bsc_${randomBytes(8).toString('hex')}`,
      entityId,
      name,
      shows: input.shows ?? 'both',
      ...(siteId ? { siteId } : {}),
      keyHash: ask.keyHash,
      connectedAt: new Date(now).toISOString(),
      connectedBy: by,
    };
    this.screens.set(screen.screenId, screen);
    this.tv.taken(ask);
    return this.viewOf(screen, now);
  }

  /** Another name, something else to show, or another place: the screen itself takes it over at its next reading. */
  change(entityId: string, screenId: string, input: { name?: string; shows?: ScreenShows; siteId?: string; topics?: readonly string[]; sound?: boolean }, now: number = Date.now()): BusinessScreenView {
    const screen = this.require(entityId, screenId);
    if (screen.removedAt) throw refused('INVALID_STATE', said('refuse.businessScreen.takenOff'));
    // 2026-12-25 — what comes through on it (screen-notices.ts): a topic that is not a business's is refused before anything is kept.
    const topics = input.topics === undefined ? undefined : topicsGiven('business', input.topics);
    const next: BusinessScreen = { ...screen, ...(topics ? { topics } : {}), ...(input.sound === undefined ? {} : { sound: input.sound }) };
    if (input.name !== undefined) next.name = this.named(input.name);
    if (input.shows) next.shows = input.shows;
    if (input.siteId !== undefined) {
      const siteId = this.placeOf(entityId, input.siteId);
      if (siteId) next.siteId = siteId;
      else delete next.siteId;
    }
    this.screens.set(screenId, next);
    return this.viewOf(next, now);
  }

  /** Taken off: its key opens nothing from now. Kept in the list, with who did it; twice is once. */
  remove(entityId: string, screenId: string, by: string, now: number = Date.now()): BusinessScreenView {
    const screen = this.require(entityId, screenId);
    if (screen.removedAt) return this.viewOf(screen, now);
    const next: BusinessScreen = { ...screen, removedAt: new Date(now).toISOString(), removedBy: by };
    this.screens.set(screenId, next);
    return this.viewOf(next, now);
  }

  /** The screen a waiting television has become, by its secret's fingerprint: its id, and whose it is. */
  connectedAs(keyHash: string): { screenId: string; place: string; screenName: string } | undefined {
    const screen = this.byKey.of(keyHash).find((s) => !s.removedAt);
    const entity = screen ? this.entities.find(screen.entityId) : undefined;
    return screen && entity ? { screenId: screen.screenId, place: entity.name, screenName: screen.name } : undefined;
  }

  /** WHAT THE SCREEN SHOWS, for its key alone — refused once it is taken off, and it goes back to showing a code. */
  board(key: string, now: number = Date.now()): BusinessBoardView {
    const [screenId, secret] = String(key ?? '').trim().split('.');
    const screen = screenId ? this.screens.get(screenId) : undefined;
    const entity = screen ? this.entities.find(screen.entityId) : undefined;
    if (!screen || !entity || !secret || screen.removedAt || screen.keyHash !== keyFingerprint(secret)) throw refused('UNAUTHORIZED', said('refuse.tv.keyGone'));
    this.saw(screen, now);
    const place = screen.siteId ? this.sites.list(entity.entityId).find((s) => s.siteId === screen.siteId) : undefined;
    const zone = this.clockOf(entity, place, now);
    const c: BoardClock = { now, ...(zone ? { zone } : {}) };
    return {
      businessName: entity.name,
      screenName: screen.name,
      ...(place ? { placeName: place.name } : {}),
      now: new Date(now).toISOString(),
      ...(zone ? { clock: zone } : {}),
      ...(screen.shows !== 'out' ? { in: boardSideOf(this.comingIn(entity, place, c)) } : {}),
      ...(screen.shows !== 'in' ? { out: boardSideOf(this.goingOut(entity, place, c)) } : {}),
      notices: this.through?.noticesFor('business', entity.did, screen.topics, now) ?? [],
      sound: screen.sound !== false,
    };
  }

  /** What is addressed to its places — the rows of its own "Coming in", so the wall and the app never say different things. */
  private comingIn(entity: Entity, place: Site | undefined, c: BoardClock): BusinessBoardRow[] {
    return this.inbound
      .comingTo(entity.entityId, c.now)
      .items.filter((r) => !place || r.site.siteId === place.siteId)
      .flatMap((r) => {
        const f = this.dispatch.findFreight(r.freightId);
        return inRowOf(r, f ? this.dispatch.expectedAtOf(f, c.now) : undefined, c) ?? [];
      });
  }

  /** What it sends: every load it posted or is the sender of that is not withdrawn, still open or delivered in the last two days. */
  private goingOut(entity: Entity, place: Site | undefined, c: BoardClock): BusinessBoardRow[] {
    return this.dispatch
      .listFreight()
      .filter((f) => (f.postedByDid === entity.did || f.shipperDid === entity.did) && !f.rejoinedInto)
      .filter((f) => f.status !== 'cancelled' && f.status !== 'refused' && (f.status !== 'delivered' || c.now - Date.parse(f.deliveredAt ?? '') < 2 * 86_400_000))
      .filter((f) => !place || leavesFrom(f, place.location))
      .flatMap((f) => outRowOf(f, this.notes.trackView(f, c.now), this.dispatch.expectedAtOf(f, c.now), entity.entityId, c) ?? []);
  }

  /** The board's clock: its place's, else its country's one — else, in a country of several, that of the first of its places that says. */
  private clockOf(entity: Entity, place: Site | undefined, now: number): string | undefined {
    if (place) return hubClockOf(entity.jurisdiction, place.location, now);
    const one = hubClockOf(entity.jurisdiction, undefined, now);
    if (one) return one;
    for (const s of this.sites.list(entity.entityId, 'delivery')) {
      const zone = hubClockOf(entity.jurisdiction, s.location, now);
      if (zone) return zone;
    }
    return undefined;
  }

  private saw(screen: BusinessScreen, now: number): void {
    this.seen.set(screen.screenId, now);
    if (screen.lastSeenAt && now - Date.parse(screen.lastSeenAt) < SEEN_KEPT_MS) return;
    this.screens.set(screen.screenId, { ...screen, lastSeenAt: new Date(now).toISOString() });
  }

  private named(typed: string): string {
    const name = screenNameOf(typed);
    if (name.length < 2) throw refused('FIELD_REQUIRED', said('refuse.businessScreen.sayItsName'), { field: 'name' });
    return name;
  }

  /** One of its own delivery places — or, left empty, all of them. */
  private placeOf(entityId: string, siteId: string | undefined): string | undefined {
    const wanted = (siteId ?? '').trim();
    return wanted ? this.sites.require(entityId, wanted).siteId : undefined;
  }

  private require(entityId: string, screenId: string): BusinessScreen {
    const screen = this.screens.get(screenId);
    if (!screen || screen.entityId !== entityId) throw refused('NOT_FOUND', said('refuse.businessScreen.notFound'));
    return screen;
  }

  private viewOf(s: BusinessScreen, now: number): BusinessScreenView {
    const at = this.seen.get(s.screenId) ?? (s.lastSeenAt ? Date.parse(s.lastSeenAt) : undefined);
    const siteName = s.siteId ? this.sites.list(s.entityId).find((x) => x.siteId === s.siteId)?.name : undefined;
    return {
      screenId: s.screenId,
      name: s.name,
      shows: s.shows,
      ...(s.siteId && siteName ? { siteId: s.siteId, siteName } : {}),
      connectedAt: s.connectedAt,
      connectedBy: s.connectedBy,
      ...(at !== undefined ? { lastSeenAt: new Date(at).toISOString() } : {}),
      on: !s.removedAt && at !== undefined && now - at < SCREEN_ON_MS,
      ...(s.removedAt ? { removedAt: s.removedAt } : {}),
      ...(s.removedBy ? { removedBy: s.removedBy } : {}),
      topics: topicsOn('business', s.topics),
      sound: s.sound !== false,
    };
  }
}
