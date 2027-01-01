import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { RestingAccounts } from '../../foundation/auth/resting-accounts';
import { createECDH, createHash, randomBytes } from 'crypto';
import { BUILT_IN_PUBLIC, vapidIdentity } from './vapid';
import { PushGone, isDeviceKeys, pushServiceOf } from './web-push';
import { isSandbox } from '../../foundation/runtime/sandbox';
import { afterKept, inBlock, PersistentMap } from '../../foundation/store/persistent-map';
import { PushConnection, PushKeys, PushLast } from './connections.types';
import { OutboxPushSender } from './push-sender';
import { LiveService } from './live.service';
import {
  NotificationPayload,
  NotificationRecord,
  PushSender,
  PushSubscriptionRecord,
  PUSH_SENDER,
  WebPushSubscription,
} from './notification.types';
import { GUIDE_LINK, welcomeNotice, type WelcomeApp } from './welcome';
import { noticeIn, said, type NoticeLang } from './notice-words/say';
import { WordReviewService } from './word-review.service';
import { refused } from './notice-words/refuse';
import { pageBounds, textMatch } from './query';

// The key this server is known to a push service by — where it comes from, and why it is one value: vapid.ts.

/**
 * WHOSE KEYS A PAIR IS, worked out from the pair itself rather than from which variables are set.
 *
 * `mismatched` — the public key is not the one the private key makes. That is one of the two set and the other left
 * at the built-in, or a pair pasted from two places: a browser enrols against the public key, the server signs with
 * a private key that is not its partner, and every push service refuses it. `built_in` — the pair written in this
 * file, which anybody who can read the source can sign with. `own` — a matching pair that is nobody else's.
 */
export function vapidKeysOf(publicKey: string, privateKey: string): PushKeys {
  let made: string | undefined;
  try {
    const ecdh = createECDH('prime256v1');
    ecdh.setPrivateKey(Buffer.from(privateKey, 'base64url'));
    made = ecdh.getPublicKey().toString('base64url');
  } catch {
    made = undefined; // not a private key at all
  }
  if (!made || made !== publicKey.trim().replace(/=+$/, '')) return 'mismatched';
  return made === BUILT_IN_PUBLIC ? 'built_in' : 'own';
}

/**
 * NotificationService — the push spine (N1). It owns the VAPID identity, the per-device subscription
 * registry, and the one primitive the dispatcher (N2/N3) builds on: fan a payload out to every device
 * an owner has enrolled. Delivery itself goes through the injected `PushSender` seam, so the sandbox
 * records to an outbox while production encrypts and POSTs — the service does not know which.
 */
/** 2026-11-29 — when a notice is done, for the archive: once it was read. One nobody has read stays in the bell. */
export function noticeDoneAt(n: Pick<NotificationRecord, 'readAt'>): number | undefined {
  const at = n.readAt ? Date.parse(n.readAt) : NaN;
  return Number.isFinite(at) ? at : undefined;
}

/** How many inboxes are written in one write where a whole country, or everybody, is told. */
const TOLD_TOGETHER = 50;

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  // Durable: a subscription is a device saying "reach me here" and must survive a restart — losing it
  // silently drops every future notification to that device with no signal to re-subscribe. Keyed by
  // `${ownerDid}:${endpointHash}` so one owner can enrol many devices and a re-subscribe overwrites,
  // never duplicates. The endpoint (a long push-service URL) is hashed only to keep the key compact.
  private readonly subs = new PersistentMap<string, PushSubscriptionRecord>('sbg-push-subscriptions');

  // Durable inbox (N2): every notification is recorded here as well as pushed, so the in-app
  // notification centre shows history + an unread count even for a device that never enabled push or
  // was offline when the live message fired. Keyed by record id.
  private readonly inbox = new PersistentMap<string, NotificationRecord>('sbg-notifications');
  // 2026-11-29 — a bell is read by its owner, by index; and a notice read 60 days ago is archived: in the database, out of
  // memory, and still there for whoever pages back to it. One not read is never archived, so the badge counts as before.
  private readonly inboxOfOwner = this.inbox.indexBy('owner', (n) => n.ownerDid);
  private readonly archiving = this.inbox.archiveWhen(noticeDoneAt);

  // 2026-11-02 — which inboxes were welcomed, by app and owner, and when: the mark that it is said once (welcome.ts).
  private readonly welcomed = new PersistentMap<string, string>('sbg-welcomed');

  /** Since this server started: kept in memory, and a restart forgets it. */
  private handed = 0;
  private failed = 0;
  private last?: PushLast;

  /** Read as this service is made, like every secret: outside a sandbox a server that cannot sign a push does not start. */
  private readonly identity = vapidIdentity();

  constructor(
    @Inject(PUSH_SENDER) private readonly sender: PushSender,
    // Optional so a hand-built service keeps compiling: without it nobody is ever at rest.
    @Optional() private readonly rest?: RestingAccounts,
    // Optional for the same reason: without it no screen is told its bell changed, and every bell still reads on opening.
    @Optional() private readonly live?: LiveService,
    // 2026-11-27 — a country's own words for the notice phrases (version 2); without it, version 1 as written.
    @Optional() private readonly reviews?: WordReviewService,
  ) {}

  /**
   * 2026-12-18 — WHO IS NOT RUNG NOW: a driver on a break (shift-breaks.ts; the owner: "nothing rings while it lasts"). What reaches them
   * is kept in their bell and rung by nothing — never a notice about the account's own safety. Registered by the dispatcher, which knows
   * the shifts; without it everybody is rung as before.
   */
  private quietNow?: (ownerDid: string) => boolean;
  quietWhile(isQuiet: (ownerDid: string) => boolean): void {
    this.quietNow = isQuiet;
  }

  /** The `applicationServerKey` a browser needs to subscribe. Public by design — not a secret. */
  vapidPublicKey(): string {
    return this.identity.publicKey;
  }

  /** The signing identity, as text. Server-side only — never routed. */
  vapidCredentials(): { publicKey: string; privateKey: string; subject: string } {
    return { publicKey: this.identity.publicKey, privateKey: this.identity.privateKey.toString('base64url'), subject: this.identity.subject };
  }

  /** Enrol (or refresh) a device for an owner. Idempotent per endpoint — a re-subscribe updates in place. */
  subscribe(ownerDid: string, role: string, sub: WebPushSubscription, lang?: NoticeLang, wordsCountry?: string, personDid?: string): PushSubscriptionRecord {
    if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
      throw refused('INVALID_INPUT', said('refuse.notification.aPushSubscriptionNeedsAn'));
    }
    // WHERE THIS SERVER WILL POST is decided here, when the address is given, and the person is told. A sandbox
    // keeps every push in its outbox and posts to nobody, so there it takes whatever a test or a tool hands it.
    if (!isSandbox()) {
      if (!pushServiceOf(sub.endpoint)) throw refused('INVALID_INPUT', said('refuse.notification.thatAddressIsNotA'));
      if (!isDeviceKeys(sub.keys)) throw refused('INVALID_INPUT', said('refuse.notification.thoseAreNotAPush'));
    }
    const existing = this.subs.get(this.key(ownerDid, sub.endpoint));
    const record: PushSubscriptionRecord = {
      ownerDid,
      role,
      endpoint: sub.endpoint,
      keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      // 2026-11-26 — what this device is pushed in: its app's language, given again whenever the app's language changes.
      ...(lang ? { lang } : {}),
      // 2026-11-27 — and whose review of it: that country's own words for a notice's phrases.
      ...(lang && wordsCountry ? { wordsCountry } : {}),
      // 2026-12-02 — a business's sign-in: the device is the person's. The same phone signed in by the next person is theirs.
      ...(personDid ? { personDid } : {}),
    };
    this.subs.set(this.key(ownerDid, sub.endpoint), record);
    return record;
  }

  /** Drop one device for an owner (the browser unsubscribed, or the user turned notifications off). */
  unsubscribe(ownerDid: string, endpoint: string): void {
    this.subs.delete(this.key(ownerDid, endpoint));
  }

  /**
   * 2026-12-02 — A PERSON'S DEVICES UNDER AN OWNER THEY SHARE GO WITH THEIR PLACE IN IT: taken out of the business, or
   * gone from it, nothing more is posted to their phone. How many went.
   */
  dropDevicesOf(ownerDid: string, personDid: string): number {
    const theirs = this.subscriptionsFor(ownerDid).filter((s) => s.personDid === personDid);
    for (const s of theirs) this.subs.delete(this.key(ownerDid, s.endpoint));
    return theirs.length;
  }

  /**
   * 2026-12-28 — AN ACCOUNT CLOSED: its notices go, those archived too, and every phone that asked for them ("Your data": the notices are
   * kept as long as the account). How many notices went.
   */
  forgetOwner(ownerDid: string): number {
    const notices = this.inboxOfOwner.all(ownerDid);
    for (const n of notices) this.inbox.delete(n.id);
    for (const s of this.subscriptionsFor(ownerDid)) this.subs.delete(this.key(ownerDid, s.endpoint));
    return notices.length;
  }

  /**
   * WHO SAYS WHETHER A PERSON'S DEVICE IS STILL THE OWNER'S TO REACH. Registered, not injected: the one who knows
   * (the business's own service) depends on this one. Asked as each push leaves — nothing else asks the member guard
   * then — so a place that ended by a road nobody told us of (a closed account) still ends the pushes.
   */
  onDeviceAsked(holds: (sub: PushSubscriptionRecord) => boolean): void {
    this.deviceHolds.push(holds);
  }
  private readonly deviceHolds: Array<(sub: PushSubscriptionRecord) => boolean> = [];

  /** Every device an owner has enrolled. */
  subscriptionsFor(ownerDid: string): PushSubscriptionRecord[] {
    return [...this.subs.values()].filter((s) => s.ownerDid === ownerDid);
  }

  /**
   * Fan a payload out to every device an owner has enrolled. Best-effort PER DEVICE — one device's
   * failure never blocks the others (they are sent concurrently, each catching its own error), so a
   * single stale endpoint cannot swallow a notification the owner's other devices would have received.
   * Returns the number of devices targeted (0 if the owner has none — a silent no-op by design).
   */
  async pushToOwner(ownerDid: string, payload: NotificationPayload, only?: { personDid: string }): Promise<number> {
    const targets: PushSubscriptionRecord[] = [];
    for (const sub of this.subscriptionsFor(ownerDid)) {
      // A person's device under a shared owner: reached only while every keeper says they are still in it. One that
      // is not is forgotten here, before anything is posted to it.
      if (sub.personDid && !this.deviceHolds.every((holds) => holds(sub))) {
        this.subs.delete(this.key(ownerDid, sub.endpoint));
        continue;
      }
      // `only` — a person trying their own phone: not everybody else's in the business.
      if (only && sub.personDid !== only.personDid) continue;
      targets.push(sub);
    }
    await Promise.all(
      targets.map((sub) =>
        // 2026-11-26 — each device in its own language, where the notice is written in it; never the phrases themselves.
        this.sender.send(sub, noticeIn(sub.lang, payload, this.reviews?.noticeWordsOf(sub.lang, sub.wordsCountry))).then(
          () => this.pushed(true),
          (err) => {
            this.pushed(false);
            // GONE IS AN ANSWER, not a fault: the browser unsubscribed, or the phone was wiped. The address is
            // forgotten, so this person's next notification is not posted to nowhere again — and counted, so a
            // screen that says how many devices can be reached does not go on counting one that cannot.
            if (err instanceof PushGone) this.subs.delete(this.key(ownerDid, sub.endpoint));
            this.logger.warn(`push to ${ownerDid} (${sub.endpoint.slice(0, 40)}…) failed: ${(err as Error).message}`);
          },
        ),
      ),
    );
    return targets.length;
  }

  private pushed(ok: boolean): void {
    this.handed += 1;
    if (!ok) this.failed += 1;
    this.last = { at: new Date().toISOString(), ok };
  }

  /**
   * Where a push goes, for staff. `sends` is READ OFF THE SENDER, as the mail's is: the outbox keeps, and anything
   * put in its place sends. The keys are judged from the pair this server signs with. Counted per device, since a
   * push is to a device: a person with a phone and a laptop enrolled is two.
   */
  connection(): PushConnection {
    const devices = [...this.subs.values()];
    return {
      sends: !(this.sender instanceof OutboxPushSender),
      keys: vapidKeysOf(this.identity.publicKey, this.identity.privateKey.toString('base64url')),
      devices: devices.length,
      people: new Set(devices.map((s) => s.ownerDid)).size,
      handed: this.handed,
      failed: this.failed,
      ...(this.last ? { last: { ...this.last } } : {}),
    };
  }

  private key(ownerDid: string, endpoint: string): string {
    return `${ownerDid}:${createHash('sha256').update(endpoint).digest('hex').slice(0, 16)}`;
  }

  // --- inbox (N2) ---------------------------------------------------------------------------------

  /**
   * Deliver a notification to an owner: RECORD it to the durable inbox first (the source of truth the
   * in-app centre reads), THEN fan it out to their devices. Recording first means a push-delivery
   * hiccup never loses the notification — the user still sees it in-app. Returns the stored record.
   */
  async notify(ownerDid: string, payload: NotificationPayload, opts?: { push?: boolean; replaces?: boolean; countUnread?: boolean }): Promise<NotificationRecord> {
    // 2026-12-05 — `replaces`: one notice of a tag stands in the bell while it is unread, as a phone shows one; a newer one
    // takes its place (a member of staff's "3 wait" becomes "4 wait"). What was read stays, as what happened.
    const tag = opts?.replaces && payload.tag ? payload.tag : undefined;
    if (tag) for (const old of this.inboxOfOwner.of(ownerDid)) if (old.ownerDid === ownerDid && old.tag === tag && !old.readAt) this.inbox.delete(old.id);
    const record: NotificationRecord = { ...this.recordOf(ownerDid, payload), ...(tag ? { tag } : {}) };
    this.inbox.set(record.id, record);
    // 2026-12-09 — written inside an act's one write (together): in the inbox with the act's other records, and rung once that
    // write is kept — never for an act that was put back.
    if (inBlock()) {
      afterKept(() => void this.ring(ownerDid, payload, opts).catch((err: Error) => this.logger.warn(`notice ${record.id} not rung: ${err.message}`)));
      return record;
    }
    await this.ring(ownerDid, payload, opts);
    return record;
  }

  /** A notice as the inbox keeps it. */
  private recordOf(ownerDid: string, payload: NotificationPayload): NotificationRecord {
    return {
      id: `ntf_${randomBytes(8).toString('hex')}`,
      ownerDid,
      kind: payload.kind,
      title: payload.title,
      body: payload.body,
      link: payload.link,
      data: payload.data,
      createdAt: new Date().toISOString(),
      ...(payload.say ? { say: payload.say } : {}),
    };
  }

  /**
   * 2027-01-01 — MANY PEOPLE TOLD OF ONE THING: new terms, a country that opens. Each inbox was a write of its own with nobody let in between,
   * and telling 731 people of a new text kept every other request waiting for 39 seconds where records are kept in files (a round trip to the
   * database for each of them where they are not). Now fifty inboxes are one write, and whoever asks something is answered before the next fifty.
   * Returns how many have it in their inbox; a phone that cannot be rung stops nobody else.
   */
  async notifyMany(notices: ReadonlyArray<{ ownerDid: string; payload: NotificationPayload }>): Promise<number> {
    let told = 0;
    for (let from = 0; from < notices.length; from += TOLD_TOGETHER) {
      const some = notices.slice(from, from + TOLD_TOGETHER);
      try {
        this.inbox.setMany(some.map((n) => this.recordOf(n.ownerDid, { ...n.payload, ...(n.payload.data ? { data: { ...n.payload.data } } : {}) })).map((r) => [r.id, r] as const));
        told += some.length;
        await Promise.all(some.map((n) => this.ring(n.ownerDid, n.payload).catch((err: Error) => this.logger.warn(`${n.payload.kind} not rung for ${n.ownerDid}: ${err.message}`))));
      } catch (err) {
        this.logger.warn(`${some[0].payload.kind} not told to ${some.length} people: ${(err as Error).message}`);
      }
      await new Promise((next) => setImmediate(next));
    }
    return told;
  }

  /** A notice in the inbox, rung: the live screens told, and the owner's devices pushed where they are to be. */
  private async ring(ownerDid: string, payload: NotificationPayload, opts?: { push?: boolean; countUnread?: boolean }): Promise<void> {
    // A fleet office with its screens open sees the bell's count move now, not when it is next opened.
    this.live?.toOwner(ownerDid);
    // AN ACCOUNT AT REST is not rung — it is in the inbox, where its owner can read it — unless it is about the
    // account's own safety, which reaches it wherever it is.
    if (payload.kind !== 'security' && this.rest?.isResting(ownerDid)) return;
    // 2026-12-18 — nor a driver on a break: in the bell, read when the break is over (its end rings, at its end).
    if (payload.kind !== 'security' && this.quietNow?.(ownerDid)) return;
    // 2026-11-02 — NOT RUNG TWICE (the integrator, for "Messages in the car"): a caller that reaches this owner another
    // way — a driver's chat message, which the Play app shows itself and the car reads aloud — keeps it in the bell's
    // inbox and pushes nothing. Never a notice about the account's own safety.
    if (opts?.push === false && payload.kind !== 'security') return;
    // 2026-12-05 — `countUnread`: the icon's number pushed is the bell's, this notice in it (a member of staff's console).
    await this.pushToOwner(ownerDid, opts?.countUnread ? { ...payload, unread: this.unreadCount(ownerDid) } : payload);
  }

  /**
   * 2026-11-02 — THE BELL'S FIRST NOTICE, ONCE (the owner: "a welcome notification with a short text describing what
   * the bell will be used for and a tooltip on how to get more out of the app"): what arrives in this app's bell, and
   * the way to the app's guide. Marked as it is sent, so however often it is asked for, an inbox is welcomed once; kept
   * in the inbox and never pushed — a lock screen has no use for it. True when it was sent now.
   */
  welcomeOnce(ownerDid: string, app: WelcomeApp, now = Date.now()): boolean {
    const key = `${app}:${ownerDid}`;
    if (!ownerDid || this.welcomed.has(key)) return false;
    this.welcomed.set(key, new Date(now).toISOString());
    // Recorded before the first await inside notify: an inbox read right after this already holds it.
    void this.notify(ownerDid, { kind: 'welcome', ...welcomeNotice(app), link: GUIDE_LINK, tag: `welcome:${app}`, data: { app } }, { push: false }).catch((err: Error) =>
      this.logger.warn(`welcome not recorded for ${ownerDid}: ${err.message}`),
    );
    return true;
  }

  /**
   * An owner's notifications, newest first, capped (the centre paginates later if it ever needs to) — each in the reader's
   * language where all of it is written in it, else in the English it was sent in (2026-11-26). Its phrases stay here.
   */
  inboxFor(ownerDid: string, limit = 50, lang?: NoticeLang, wordsCountry?: string): NotificationRecord[] {
    // 2026-11-27 — with the reader's country's own words for the phrases, where it has reviewed them.
    const words = this.reviews?.noticeWordsOf(lang, wordsCountry);
    return this.inboxOfOwner
      .of(ownerDid)
      .filter((n) => n.ownerDid === ownerDid)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .slice(0, limit)
      .map((n) => noticeIn(lang, n, words));
  }

  /**
   * 2026-11-29 — A BELL BY PAGE, AND SEARCHED: the newest first, `total` how many there are in all (with those searched
   * for, how many match). The words searched are the ones the reader sees — the notice in their language. The archive is
   * read only when the page asked for reaches past what is in memory, or when something is searched for.
   */
  inboxPage(ownerDid: string, q: { limit?: number | string; offset?: number | string; q?: string }, lang?: NoticeLang, wordsCountry?: string): { items: NotificationRecord[]; total: number } {
    const words = this.reviews?.noticeWordsOf(lang, wordsCountry);
    const { limit, offset } = pageBounds(q.limit, q.offset);
    const newestFirst = (a: NotificationRecord, b: NotificationRecord) => (a.createdAt < b.createdAt ? 1 : -1);
    const recent = this.inboxOfOwner.of(ownerDid).filter((n) => n.ownerDid === ownerDid);
    const needle = (q.q ?? '').trim();
    if (!needle) {
      const older = this.inboxOfOwner.archivedFold('count', ownerDid, (old) => old.length);
      const rows = offset + limit <= recent.length || !older ? recent : this.inboxOfOwner.all(ownerDid);
      return { items: [...rows].sort(newestFirst).slice(offset, offset + limit).map((n) => noticeIn(lang, n, words) as NotificationRecord), total: recent.length + older };
    }
    const said = this.inboxOfOwner.all(ownerDid).sort(newestFirst).map((n) => noticeIn(lang, n, words) as NotificationRecord).filter((n) => textMatch([n.title, n.body], needle));
    return { items: said.slice(offset, offset + limit), total: said.length };
  }

  /** Archive now the notices read for the age — the timer does this by itself; a test calls it with a clock. */
  archiveNow(now?: number, ageMs?: number): number {
    return this.inbox.archiveNow(now, ageMs);
  }

  /**
   * 2026-12-25 — WHAT A SCREEN ON THE OWNER'S WALL MAY SAY (screen-notices.ts): the notices it got since a moment that nobody has
   * read yet, newest first. Read is done: somebody saw it in the app, and the wall lets it go.
   */
  unreadSince(ownerDid: string, since: number): NotificationRecord[] {
    return this.inboxOfOwner
      .of(ownerDid)
      .filter((n) => n.ownerDid === ownerDid && !n.readAt && Date.parse(n.createdAt) >= since)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  /** One of an owner's notices, said as their bell says it to this reader — nothing where it is not theirs. */
  oneFor(ownerDid: string, id: string, lang?: NoticeLang, wordsCountry?: string): NotificationRecord | undefined {
    const n = this.inbox.get(id);
    if (!n || n.ownerDid !== ownerDid) return undefined;
    return noticeIn(lang, n, this.reviews?.noticeWordsOf(lang, wordsCountry)) as NotificationRecord;
  }

  /** How many of an owner's notifications are unread — the bell badge count. */
  unreadCount(ownerDid: string): number {
    let count = 0;
    for (const n of this.inboxOfOwner.of(ownerDid)) if (n.ownerDid === ownerDid && !n.readAt) count += 1;
    return count;
  }

  /** Mark one notification read. Ownership-guarded — a caller can only ever touch its OWN notifications. */
  markRead(ownerDid: string, id: string, by?: string): void {
    const n = this.inbox.get(id);
    if (n && n.ownerDid === ownerDid && !n.readAt) {
      n.readAt = new Date().toISOString();
      if (by) n.readBy = by;
      this.inbox.set(id, n);
      // Read by one manager is read for them all: the others' bells say so at once.
      this.live?.toOwner(ownerDid);
    }
  }

  /** Mark every one of an owner's unread notifications read (the "mark all read" affordance). */
  markAllRead(ownerDid: string, by?: string): void {
    const now = new Date().toISOString();
    let read = 0;
    for (const n of this.inboxOfOwner.of(ownerDid)) {
      if (n.ownerDid === ownerDid && !n.readAt) {
        n.readAt = now;
        if (by) n.readBy = by;
        this.inbox.set(n.id, n);
        read += 1;
      }
    }
    if (read) this.live?.toOwner(ownerDid);
  }

  /**
   * 2026-12-05 — WHAT A NOTICE SAID IS NO LONGER SO: the unread notice of a tag is marked read, since nothing of it waits any
   * more (a member of staff's "a critical case nobody has taken", taken by a colleague since). How many.
   */
  settleTag(ownerDid: string, tag: string): number {
    const now = new Date().toISOString();
    let settled = 0;
    for (const n of this.inboxOfOwner.of(ownerDid)) {
      if (n.ownerDid !== ownerDid || n.tag !== tag || n.readAt) continue;
      n.readAt = now;
      this.inbox.set(n.id, n);
      settled += 1;
    }
    if (settled) this.live?.toOwner(ownerDid);
    return settled;
  }

  /**
   * 2026-12-10 (w4-console round 7) — WHETHER A NOTICE OF A TAG STILL WAITS UNREAD in an owner's bell: a word that only takes the place
   * of one (the office's own act, said back only where its notice still waits) asks this first.
   */
  hasUnread(ownerDid: string, tag: string): boolean {
    for (const n of this.inboxOfOwner.of(ownerDid)) if (n.ownerDid === ownerDid && n.tag === tag && !n.readAt) return true;
    return false;
  }
}
