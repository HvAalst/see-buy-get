/**
 * CONVERSATIONS — two people, about one load (design: 05_engineering/conversations.md).
 *
 * The network matches shipments, but a shipment is two people agreeing: when, how it is loaded, and — where
 * we hold no money — how one pays the other. So a conversation belongs to a JOB, never to a friendship: it is
 * opened about a posted load, between the load's poster and one person asking about it. No load, no thread.
 *
 * Append-only, on purpose. Nothing here is ever edited or deleted: a correction is a new message. A chat that
 * can be rewritten is useless as a record, and the record is the reason to keep it — we move value through
 * people we have no recourse against, and what they agreed is the one thing we can later show.
 */

import type { FiledPhotoRef } from './filed-photo.types';

/**
 * 2026-12-23 — WHILE A LOAD IS CARRIED, EITHER SIDE MAY START THE CHAT (the owner: "the sender can't send a message to the driver, is that
 * correct? How does this work common practice?"). A driver could ask about a load before taking it; whoever sent it could answer, and
 * could never begin. As couriers and freight boards have it, the two reach each other in the app from when the load is taken until some
 * days after it is delivered, no number shown to either. After that a chat already begun stays open, and the driver may still begin one: a
 * driver not yet paid by a sender who pays them directly has to reach them.
 */
export const CHAT_AFTER_DELIVERY_DAYS = 7;
export function chatWithCarrierOpen(f: { status: string; claimedBy?: string; deliveredAt?: string }, now: number = Date.now()): boolean {
  if (!f.claimedBy) return false;
  if (f.status === 'claimed' || f.status === 'in_transit') return true;
  return f.status === 'delivered' && Boolean(f.deliveredAt) && now - Date.parse(f.deliveredAt!) <= CHAT_AFTER_DELIVERY_DAYS * 86_400_000;
}

/**
 * Quick replies — the words a driver needs with one thumb, in their own language. Stored as a KEY, rendered by
 * the reader's app in the reader's language, so "Loaded" sent in Swahili arrives in Amharic. Mirrored in
 * frontend/src/shared/conversation/logic.ts; keep the two lists identical.
 */
export const QUICK_REPLIES = ['on_my_way', 'loaded', 'arrived', 'delivered', 'paid', 'running_late', 'coming_today', 'coming_tomorrow', 'cannot_make_it', 'still_here', 'closing_soon', 'where_now', 'when_arrive', 'thank_you'] as const;
export type QuickReply = (typeof QUICK_REPLIES)[number];

export const REPORT_REASONS = ['spam', 'abuse', 'scam'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** CV2 — how two people settle a load the network does not pay. Mirrored in the frontend logic. */
export const SETTLE_METHODS = ['cash', 'mobile_money', 'bank', 'other'] as const;
export type SettleMethod = (typeof SETTLE_METHODS)[number];
export const SETTLE_WHEN = ['on_pickup', 'on_delivery', 'after_delivery'] as const;
export type SettleWhen = (typeof SETTLE_WHEN)[number];

/**
 * What a message IS.
 *
 *   text / quick        talking
 *   proposal            CV2 — a driver's price, made through the load's own negotiation
 *   decision            CV2 — the poster accepting (which claims the load) or declining that price
 *   settlement          CV2 — a written-down arrangement for paying off-platform: a RECORD, never a posting
 *   settlement_agreed   CV2 — the other party agreeing to it
 *   photo               2026-11-02 — a photo FILED to the thread's load or parcel (filed-photo.types.ts): the card that
 *                       points at it. The message carries the reference and the labels — never the picture.
 */
export type MessageKind = 'text' | 'quick' | 'proposal' | 'decision' | 'settlement' | 'settlement_agreed' | 'report_shared' | 'voice' | 'photo';

/**
 * Every kind of message, as a runtime list — so a guard can walk them all (conversation.photo.spec.ts: no kind carries a
 * picture's bytes). Keep in step with MessageKind; the type below fails to compile when the two part.
 */
export const MESSAGE_KINDS = ['text', 'quick', 'proposal', 'decision', 'settlement', 'settlement_agreed', 'report_shared', 'voice', 'photo'] as const satisfies readonly MessageKind[];
type _EveryKindListed = Exclude<MessageKind, (typeof MESSAGE_KINDS)[number]> extends never ? true : never;
export const EVERY_KIND_LISTED: _EveryKindListed = true;

/**
 * CV4 — A VOICE MESSAGE'S RECORDING, kept apart from the thread's messages so a thread's list stays small.
 * Read only by those who may read the thread (and an operator, when a party put it in a shared report).
 */
export interface VoiceNote {
  voiceId: string;
  conversationId: string;
  fromDid: string;
  contentType: string;
  /** The recording, base64. */
  data: string;
  size: number;
  durationSec: number;
  createdAt: string;
}

/**
 * CV3 — A REPORT OF CHOSEN MESSAGES, shared by a party with the network.
 *
 * The thread stays private; what the operator reads is exactly the messages one party chose, as a FIXED copy
 * with a fingerprint over it, so nobody can later claim the report said something else. Identities are replaced
 * by the role each message came from. The operator-only record keeps the parties' DIDs, because acting on a
 * dispute means knowing who is in it.
 */
export interface DisputeReport {
  reportId: string;
  conversationId: string;
  /** CV5 — what the thread is about: a posted load, or a parcel waiting at a shop. */
  subject: ConversationSubject;
  freightId?: string;
  parcelId?: string;
  /** The subject's code — a load's code, or the parcel id. */
  freightCode: string;
  posterDid: string;
  askerDid: string;
  byDid: string;
  sharedBy: 'poster' | 'asker';
  note?: string;
  messages: Array<{
    seq: number;
    from: 'poster' | 'asker';
    kind: MessageKind;
    body?: string;
    quick?: QuickReply;
    price?: number;
    decision?: 'accepted' | 'declined';
    settlement?: { amount: number; method: SettleMethod; when: SettleWhen };
    refSeq?: number;
    /** A voice message the party chose to include — the operator may play exactly this one. */
    voiceId?: string;
    durationSec?: number;
    /** 2026-11-02 — a filed photo the party chose to include: its reference and labels; the operator may open exactly this one. */
    photo?: FiledPhotoRef;
    /** 2026-11-02 — it was spoken in the car: the operator reads it as the parties did. */
    via?: 'car';
    at: string;
  }>;
  /**
   * sha256 over the messages exactly as shared.
   *
   * NOT called `hash`: the global ResponseMaskInterceptor strips any key named `hash` from every response, at
   * every depth (it is a credential name). Found in the browser pass — the report reached the console without
   * its fingerprint, and the screen crashed for every operator the moment one report existed.
   */
  fingerprint: string;
  createdAt: string;
}

/**
 * CV5 — WHAT A THREAD IS ABOUT. A posted load (CV1–CV4: a driver asking the poster), or a PARCEL waiting at a shop:
 * the person collecting it and the shop holding it, saying "I come tomorrow" and "we close at six". The parcel
 * thread carries no deal and no settlement — there is nothing to agree but a time.
 */
export type ConversationSubject = 'freight' | 'parcel';

export interface Conversation {
  conversationId: string;
  /** Exactly one of the two: the load, or the parcel. */
  freightId?: string;
  parcelId?: string;
  /** Who answers: the load's poster, or the parcel's collection shop. */
  posterDid: string;
  /** The one who asked — an active driver, or the parcel's receiver (a person). One thread per (subject, asker): begun by the load's
   *  sender (2026-12-23), it is the same thread, with the driver who has the load. */
  askerDid: string;
  createdAt: string;
  /** The last sequence number handed out. Catch-up asks for everything after a seq, never after a clock. */
  lastSeq: number;
  lastAt?: string;
  /** Each party's read marker, by seq. */
  readSeq: Record<string, number>;
  /** Set when a party blocks: nobody writes until THAT party unblocks. The messages stay. */
  blockedBy?: string;
  blockedAt?: string;
  /** CV3 — the driver's own fleet manager, when the driver chose to share. Read-only, and only while that
   *  manager is still the driver's manager. */
  sharedWithManagerDid?: string;
  sharedAt?: string;
}

export interface ConversationMessage {
  seq: number;
  fromDid: string;
  kind: MessageKind;
  /** Text, or the note that travels with a proposal or a settlement. */
  body?: string;
  quick?: QuickReply;
  /** proposal / decision: the negotiation's own proposal, so the thread and the price screen are one fact. */
  proposalId?: string;
  price?: number;
  decision?: 'accepted' | 'declined';
  settlement?: { amount: number; method: SettleMethod; when: SettleWhen };
  /** settlement_agreed: the settlement message being agreed to. */
  refSeq?: number;
  /** report_shared: the dispute report, and how many messages it holds — so the OTHER side is told. */
  reportRef?: string;
  seqCount?: number;
  /** voice: the recording, and how long it runs. */
  voiceId?: string;
  durationSec?: number;
  /** photo: the filed photo's reference — the record, what it is, the media id, the fingerprints and the labels. */
  photo?: FiledPhotoRef;
  at: string;
  /** Written on the phone before it had a signal, and sent when it did (2026-11-01): when it was written, by the phone. */
  writtenAt?: string;
  /**
   * 2026-11-02 — SPOKEN IN THE CAR and sent as text by the phone's native part (car-messages.service.ts; the owner: "we
   * start with 2"). Both sides see "Sent from the car", so a short or misheard reply is read kindly.
   */
  via?: 'car';
}

/** A message reported by the party who received it — kept with a copy of what was reported. */
export interface MessageReport {
  reportId: string;
  conversationId: string;
  seq: number;
  byDid: string;
  reportedDid: string;
  reason: ReportReason;
  /** The message as it was. Append-only threads make this redundant today; it stays true if that ever changes. */
  snapshot: ConversationMessage;
  at: string;
}

/** A message as a PARTY reads it: whether it is theirs, and no identities at all. */
export interface MessageView {
  seq: number;
  mine: boolean;
  /** The role the message came from — never who. A shared reader is neither party, so "mine" says nothing to
   *  them: found in the browser pass, a manager saw their own driver's offer signed "the poster". */
  from: 'poster' | 'asker';
  kind: MessageKind;
  body?: string;
  quick?: QuickReply;
  /** A proposal and where it stands NOW — read from the negotiation, because a message cannot change. */
  proposal?: { proposalId: string; price: number; status?: string };
  decision?: { proposalId: string; decision: 'accepted' | 'declined'; price: number };
  settlement?: { amount: number; method: SettleMethod; when: SettleWhen; agreed: boolean };
  refSeq?: number;
  seqCount?: number;
  /** CV4 — a voice message: fetched separately, by those who may read the thread. */
  voice?: { voiceId: string; durationSec: number };
  /** 2026-11-02 — a filed photo's card: fetched separately, through the thread, by those who may read it. */
  photo?: FiledPhotoRef;
  at: string;
  /** Written with no signal and sent later: when it was written. Absent when it went as it was written. */
  writtenAt?: string;
  /** 2026-11-02 — spoken in the car and sent from there: "Sent from the car", to both sides. Absent otherwise. */
  via?: 'car';
}

/** A thread as one party sees it. Carries no DID and no contact detail of the other party. */
export interface ConversationView {
  conversationId: string;
  subject: ConversationSubject;
  freightId?: string;
  parcelId?: string;
  /** The subject's code: a load's code, or the parcel id. (Named for the load it was first built for.) */
  freightCode: string;
  /** "Maize · Nakuru → Nairobi" for a load; "Collect at Mama Sarah Shop" for a parcel. Reads without opening the row. */
  freightLabel: string;
  /** `manager` — CV3: the driver's fleet manager reading a thread the driver shared. Never a writer. */
  role: 'poster' | 'asker' | 'manager';
  /**
   * The other side's name, when there is one to show. A load: the asking driver's name, to the poster (and the
   * manager) — the poster is "the poster" to the driver. A parcel: the shop's name to the person collecting; the
   * person's own display name, if they set one, to the shop.
   */
  counterpartName?: string;
  /** CV3 — the asker drives for a fleet, so there is a manager to share with. */
  shareable: boolean;
  /** CV3 — the asker has shared this thread with that manager. */
  sharedWithManager: boolean;
  /** CV2 — whether a price can be named in this thread: the load was posted to be negotiated. */
  negotiable: boolean;
  /** CV2 — whether the two may record a settlement here: the network does not pay for this load. */
  settlesOffPlatform: boolean;
  /** The money every price in the thread is named in: the load's poster's. Absent for a parcel's thread. */
  currency?: string;
  /**
   * 2026-11-02 — whether this reader may file a photo to the thread's load or parcel now: a party to the record (the poster,
   * or the driver carrying it; the shop or the person collecting), the record open, the thread open. The camera is offered
   * only then.
   */
  canFilePhotos: boolean;
  lastSeq: number;
  unread: number;
  lastMessage?: MessageView;
  lastAt?: string;
  createdAt: string;
  blocked: boolean;
  blockedByMe: boolean;
}
