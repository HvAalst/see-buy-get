import { Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { DropOffHoldService } from './drop-off-hold.service';
import { hubClockOf } from './hub-clock';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { dueOf, ParcelService } from './parcel.service';
import { isCollectable, type Parcel } from './pudo.types';
import { ShelfService } from './shelf.service';
import { shopComingIn, shopDoingNow, shopGoingOut, TAKE_SHOWN_MS, type TakeNote } from './shop-board';
import type { ShopBoardView, ShopScreensView, ShopScreenView } from './shop-screen.types';
import { ScreenNoticeService } from './screen-notice.service';
import { topicsGiven, topicsOffered, topicsOn, type ScreenTopicId } from './screen-notices';
import { keyFingerprint, screenNameOf, TvService } from './tv.service';

/** One screen of a shop: what it is called, its key's fingerprint (never the key), when it was connected and when taken off. */
interface ShopScreen {
  screenId: string;
  agentDid: string;
  name: string;
  keyHash: string;
  connectedAt: string;
  lastSeenAt?: string;
  removedAt?: string;
  /** 2026-12-25 — the topics ticked for it (absent: nobody chose yet, the everyday ones), and its sound (absent: on). */
  topics?: ScreenTopicId[];
  sound?: boolean;
}

/** The most screens a shop may have connected at once: one at the counter, one by the shelves, one to spare. */
export const SHOP_MOST_SCREENS = 3;
/** A screen reads its board every few seconds: silent this long, it is off. */
export const SHOP_SCREEN_ON_MS = 3 * 60_000;
/** When it was last seen is written down this often, not at every reading. */
const SEEN_KEPT_MS = 10 * 60_000;

/**
 * 2026-12-24 — A SHOP'S SCREENS (shop-screen.types.ts): a television at the counter, connected from the Shop app by scanning the code
 * on it. Its key opens its board and nothing else. The shop's owner connects it and takes it off, as the owner sets up the shelves;
 * every screen there was stays in the list.
 *
 * What it shows is read from the parcels as they stand. The one thing kept here, and only in memory, is which parcel the counter
 * looked up for its receiver a moment ago: that is no step in the parcel's journey, so no record says it. One writer (store-postgres);
 * a server started again forgets a few minutes of them and nothing else.
 */
@Injectable()
export class ShopScreenService {
  private readonly screens = new PersistentMap<string, ShopScreen>('shop-screens');
  private readonly screensOf = this.screens.indexBy('shop', (s) => s.agentDid);
  private readonly byKey = this.screens.indexBy('key', (s) => s.keyHash);
  /** When each screen last read its board, to the reading: the record keeps it every ten minutes. */
  private readonly seen = new Map<string, number>();
  /** The parcels each shop looked up to hand out, in the last minutes. */
  private readonly taking = new Map<string, TakeNote[]>();

  constructor(
    private readonly agents: AgentService,
    private readonly parcels: ParcelService,
    private readonly shelf: ShelfService,
    private readonly tv: TvService,
    @Optional() private readonly holds?: DropOffHoldService,
    @Optional() private readonly through?: ScreenNoticeService,
  ) {}

  /** The shop's screens: those connected now, newest first, then those taken off, newest first. */
  list(agentDid: string, now: number = Date.now()): ShopScreensView {
    const all = this.screensOf.of(agentDid);
    const here = all.filter((s) => !s.removedAt).sort((a, b) => b.connectedAt.localeCompare(a.connectedAt));
    const off = all.filter((s) => s.removedAt).sort((a, b) => (b.removedAt ?? '').localeCompare(a.removedAt ?? ''));
    return { items: [...here, ...off].map((s) => this.viewOf(s, now)), connected: here.length, most: SHOP_MOST_SCREENS, offered: topicsOffered('shop') };
  }

  /** How many screens the shop has connected now. */
  connectedOf(agentDid: string): number {
    return this.screensOf.of(agentDid).filter((s) => !s.removedAt).length;
  }

  /**
   * 2026-12-25 — WHAT COMES THROUGH ON ONE OF THE SHOP'S SCREENS (screen-notices.ts): its ticks and its sound, each left as it is
   * where not given. A topic that is not a shop's is refused before anything is kept; a screen taken off is not changed.
   */
  setThrough(agentDid: string, screenId: string, input: { topics?: readonly string[]; sound?: boolean }, now: number = Date.now()): ShopScreenView {
    const screen = this.screens.get(screenId);
    if (!screen || screen.agentDid !== agentDid) throw refused('NOT_FOUND', said('refuse.shopScreen.notFound'));
    if (screen.removedAt) throw refused('INVALID_STATE', said('refuse.businessScreen.takenOff'));
    const topics = input.topics === undefined ? undefined : topicsGiven('shop', input.topics);
    const next: ShopScreen = { ...screen, ...(topics ? { topics } : {}), ...(input.sound === undefined ? {} : { sound: input.sound }) };
    this.screens.set(screenId, next);
    return this.viewOf(next, now);
  }

  /** THE CODE ON A SCREEN, SCANNED ON THE PHONE: everything that can refuse first, then the code is spent and the screen is this shop's. */
  connect(agentDid: string, input: { code: string; name: string }, now: number = Date.now()): ShopScreenView {
    const name = screenNameOf(input.name);
    if (name.length < 2) throw refused('FIELD_REQUIRED', said('refuse.shopScreen.sayItsName'), { field: 'name' });
    if (this.screensOf.of(agentDid).filter((s) => !s.removedAt).length >= SHOP_MOST_SCREENS) throw refused('INVALID_STATE', said('refuse.shopScreen.full', { most: SHOP_MOST_SCREENS }));
    const ask = this.tv.showing(input.code, now);
    const screen: ShopScreen = { screenId: `ssc_${randomBytes(8).toString('hex')}`, agentDid, name, keyHash: ask.keyHash, connectedAt: new Date(now).toISOString() };
    this.screens.set(screen.screenId, screen);
    this.tv.taken(ask);
    return this.viewOf(screen, now);
  }

  /** Taken off: its key opens nothing from now. Kept in the list; twice is once. */
  remove(agentDid: string, screenId: string, now: number = Date.now()): ShopScreenView {
    const screen = this.screens.get(screenId);
    if (!screen || screen.agentDid !== agentDid) throw refused('NOT_FOUND', said('refuse.shopScreen.notFound'));
    if (screen.removedAt) return this.viewOf(screen, now);
    const next: ShopScreen = { ...screen, removedAt: new Date(now).toISOString() };
    this.screens.set(screenId, next);
    return this.viewOf(next, now);
  }

  /** The screen a waiting television has become, by its secret's fingerprint: its id, and whose it is. */
  connectedAs(keyHash: string): { screenId: string; place: string; screenName: string } | undefined {
    const screen = this.byKey.of(keyHash).find((s) => !s.removedAt);
    const agent = screen ? this.agents.find(screen.agentDid) : undefined;
    return screen && agent ? { screenId: screen.screenId, place: agent.shopName, screenName: screen.name } : undefined;
  }

  /**
   * THE COUNTER LOOKED A PARCEL UP FOR ITS RECEIVER: its shelf place goes large on the shop's screens until it is handed out. Kept
   * only for a shop that has a screen connected, only for minutes, and only of a parcel that waits there to be collected: one read
   * as it comes off a bus is about to be put on the shelf, not taken from it.
   */
  lookedUp(agentDid: string, parcelId: string, now: number = Date.now()): void {
    if (!this.screensOf.of(agentDid).some((s) => !s.removedAt)) return;
    if (!this.waitsHere(agentDid, parcelId)) return;
    const fresh = (this.taking.get(agentDid) ?? []).filter((n) => n.parcelId !== parcelId && now - n.at < TAKE_SHOWN_MS);
    this.taking.set(agentDid, [...fresh, { parcelId, at: now }]);
  }

  private waitsHere(agentDid: string, parcelId: string): boolean {
    try {
      const parcel = this.parcels.get(parcelId);
      return parcel.destAgentDid === agentDid && isCollectable(parcel.status);
    } catch {
      return false;
    }
  }

  /** Handed out, or not after all: its place is no longer shown. */
  handedOut(agentDid: string, parcelId: string): void {
    const notes = this.taking.get(agentDid);
    if (!notes) return;
    const left = notes.filter((n) => n.parcelId !== parcelId);
    if (left.length) this.taking.set(agentDid, left);
    else this.taking.delete(agentDid);
  }

  /** WHAT THE SCREEN SHOWS, for its key alone — refused once it is taken off, and it goes back to showing a code. */
  board(key: string, now: number = Date.now()): ShopBoardView {
    const [screenId, secret] = String(key ?? '').trim().split('.');
    const screen = screenId ? this.screens.get(screenId) : undefined;
    const agent = screen ? this.agents.find(screen.agentDid) : undefined;
    if (!screen || !agent || !secret || screen.removedAt || screen.keyHash !== keyFingerprint(secret)) throw refused('UNAUTHORIZED', said('refuse.shopScreen.keyGone'));
    this.saw(screen, now);
    const shop = agent.did;
    const parcels = this.parcels.list({ agentDid: shop });
    const zone = hubClockOf(agent.country, agent.location, now);
    const takes = (this.taking.get(shop) ?? []).filter((n) => now - n.at < TAKE_SHOWN_MS);
    const { doing, more } = shopDoingNow(shop, parcels, takes, now);
    return {
      shopName: agent.shopName,
      screenName: screen.name,
      now: new Date(now).toISOString(),
      ...(zone ? { clock: zone } : {}),
      shelf: { rows: agent.shelf.rows, cols: agent.shelf.cols, places: this.shelf.capacity(shop), free: this.shelf.available(shop, now) },
      doing,
      doingMore: more,
      in: shopComingIn(shop, parcels, this.bookedAt(shop), (p) => Boolean(p.plan && dueOf(p.plan, now) === 'late')),
      out: shopGoingOut(shop, parcels),
      notices: this.through?.noticesFor('shop', shop, screen.topics, now) ?? [],
      sound: screen.sound !== false,
    };
  }

  /** What is booked to be handed in at this counter and not brought yet: the parcels of the places held on its shelf. */
  private bookedAt(shop: string): Parcel[] {
    const out: Parcel[] = [];
    for (const hold of this.holds?.forShop(shop) ?? []) {
      try {
        const parcel = this.parcels.get(hold.parcelId);
        if (parcel.status === 'Created') out.push(parcel);
      } catch {
        /* a booking whose parcel is gone: nothing to expect */
      }
    }
    return out;
  }

  private saw(screen: ShopScreen, now: number): void {
    this.seen.set(screen.screenId, now);
    if (screen.lastSeenAt && now - Date.parse(screen.lastSeenAt) < SEEN_KEPT_MS) return;
    this.screens.set(screen.screenId, { ...screen, lastSeenAt: new Date(now).toISOString() });
  }

  private viewOf(s: ShopScreen, now: number): ShopScreenView {
    const at = this.seen.get(s.screenId) ?? (s.lastSeenAt ? Date.parse(s.lastSeenAt) : undefined);
    return {
      screenId: s.screenId,
      name: s.name,
      connectedAt: s.connectedAt,
      ...(at !== undefined ? { lastSeenAt: new Date(at).toISOString() } : {}),
      on: !s.removedAt && at !== undefined && now - at < SHOP_SCREEN_ON_MS,
      ...(s.removedAt ? { removedAt: s.removedAt } : {}),
      topics: topicsOn('shop', s.topics),
      sound: s.sound !== false,
    };
  }
}
