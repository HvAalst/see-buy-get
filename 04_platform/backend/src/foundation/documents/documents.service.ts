import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { GlosError } from '../http/glos-error';
import { PersistentMap } from '../store/persistent-map';
import { staffIdOf } from '../entity/operator-account.service';
import { sameSigner, type Signer } from '../entity/same-person';
import { refused } from '../../modules/pudo/notice-words/refuse';
import { said } from '../../modules/pudo/notice-words/say';
import { daySaid } from '../../modules/pudo/shop-closure';
import { catalogueEntry } from '../countries/catalogue';
import { DOCUMENT_SEEDS } from './documents.seed';
import {
  DOCUMENT_KINDS,
  SIGN_UP_KINDS,
  documentKey,
  documentPath,
  type AgreementDocument,
  type DocumentKind,
  type DocumentState,
  type DocumentVersion,
  type PublishedDocument,
  type PublishedVersionLine,
  type SystemText,
} from './documents.types';

/** Who wrote a version that was inserted with the system rather than by a person. */
export const SEED_WRITER = 'SeeBuyGet (inserted with the system)';

/**
 * WHY A VERSION WAS PUBLISHED, when it was more than a change of wording — said to whoever tells people about it. Today
 * one occasion: a company of ours was switched on in the country, and these are its terms (the user, 2026-10-25).
 */
export interface PublishOccasion {
  established?: { company: string };
}

const DAY_MS = 86_400_000;
/** How often an announced version is looked at for its day. */
const LOOK_EVERY_MS = 10 * 60_000;
/** How long whoever wrote a version can still be told what became of it. */
const TOLD_FOR_MS = 14 * DAY_MS;

/** What is written of a version by whoever puts it forward. */
export interface DocumentInput {
  title: string;
  body: string;
  changeNote: string;
  askAgain: boolean;
  country?: string;
  from?: string;
  link?: string;
  noticeDays?: number;
}

/** The first day a version can start that everybody is told of now: so many whole days later, and never part of one. */
export function startsOnAfter(noticeDays: number, now: number): string {
  return new Date(Math.ceil((now + noticeDays * DAY_MS) / DAY_MS) * DAY_MS).toISOString().slice(0, 10);
}

/**
 * THE DOCUMENTS A SIGN-UP AGREES TO, AS VERSIONS STAFF WRITE (the user, 2026-10-25: "need cms from the staff console
 * and it's usual track of changes timestamped etc."). See documents.types.ts for what a version and a line are.
 *
 * Nothing here is ever edited in place. A change is a new version: proposed by one member of staff with a note saying
 * what changed, published when a DIFFERENT one approves it, or declined with a reason. The published versions of a line
 * are numbered in order and all of them are kept — the record of exactly what anybody agreed to. The general line of
 * each document is inserted with the system; a country's own line starts the day staff write its first version.
 */
@Injectable()
export class DocumentsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(DocumentsService.name);
  private readonly versions = new PersistentMap<string, DocumentVersion>('documents');
  /** Which ACCOUNT wrote each version — beside it, not on it: a version is read whole by everybody on staff. */
  private readonly writerKeys = new PersistentMap<string, string>('document-writer-keys');
  /**
   * The system's own text of each document as this server last started with it, and since when (2026-12-08, W2): what
   * tells a release that changed it apart from a difference staff kept on purpose long before.
   */
  private readonly systemSeen = new PersistentMap<string, { fingerprint: string; since: string }>('document-system-seen');
  /** Told of each version as it is published — the bell of everybody it concerns (pudo's DocumentNoticeService). */
  private readonly onPublished: Array<(version: DocumentVersion, occasion?: PublishOccasion) => void> = [];
  /** 2027-01-01 — told of each version as it is announced, and of each announced one that was taken back before its day. */
  private readonly onAnnounced: Array<(version: DocumentVersion) => void> = [];
  private readonly onTakenBack: Array<(version: DocumentVersion) => void> = [];
  private timer?: ReturnType<typeof setInterval>;

  onApplicationBootstrap(): void {
    this.seed();
    this.timer = setInterval(() => {
      try {
        this.startDue();
      } catch (err) {
        this.logger.warn(`the announced versions were not looked at: ${(err as Error).message}`);
      }
    }, LOOK_EVERY_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /**
   * The first version of a general document a server has none of, inserted with the system (documents.seed.ts).
   * Idempotent and never overwriting: a document anybody has published keeps what they published. Each start also notes
   * the system's text as it reads in this release, and from when, where it reads otherwise than when last noted.
   */
  seed(now = Date.now()): void {
    for (const kind of DOCUMENT_KINDS) {
      const at = new Date(now).toISOString();
      const fingerprint = systemFingerprint(kind);
      if (this.systemSeen.get(kind)?.fingerprint !== fingerprint) this.systemSeen.set(kind, { fingerprint, since: at });
      if (this.publishedOf(kind).length) continue;
      const seed = DOCUMENT_SEEDS[kind];
      const system = systemText(kind);
      const version: DocumentVersion = {
        versionId: `dv_${randomBytes(6).toString('hex')}`,
        kind,
        number: 1,
        // Kept as a proposal is (2026-12-08): "Nothing in it differs" then compares like with like.
        title: system.title,
        body: system.body,
        changeNote: seed.changeNote,
        askAgain: true,
        status: 'published',
        writtenBy: SEED_WRITER,
        writtenAt: at,
        publishedAt: at,
        source: 'seed',
      };
      this.versions.set(version.versionId, version);
    }
  }

  /** Something to be told of every version published — and why, when it was published for a reason of its own. */
  whenPublished(listener: (version: DocumentVersion, occasion?: PublishOccasion) => void): void {
    this.onPublished.push(listener);
  }

  /** Something to be told of every version announced: what comes, and from which day. */
  whenAnnounced(listener: (version: DocumentVersion) => void): void {
    this.onAnnounced.push(listener);
  }

  /** Something to be told of every announced version that was taken back before its day: what was in force stays so. */
  whenTakenBack(listener: (version: DocumentVersion) => void): void {
    this.onTakenBack.push(listener);
  }

  /** Telling people is not publishing: a listener that fails never takes the version back. */
  private tell<A extends unknown[]>(listeners: Array<(...args: A) => void>, ...args: A): void {
    for (const listener of listeners) {
      try {
        listener(...args);
      } catch {
        /* the others are told all the same */
      }
    }
  }

  list(): DocumentVersion[] {
    return [...this.versions.values()];
  }

  /** The version anybody reads now on a line: its highest-numbered published one. Refused where the line has none. */
  current(kind: DocumentKind, country?: string): DocumentVersion {
    const latest = this.currentOrNone(kind, country);
    if (!latest) throw new GlosError('NOT_FOUND', country ? `${catalogueEntry(country)?.name ?? country} has no ${kind} document of its own` : `There is no ${kind} document yet`);
    return latest;
  }

  currentOrNone(kind: DocumentKind, country?: string): DocumentVersion | undefined {
    const published = this.publishedOf(kind, country);
    return published[published.length - 1];
  }

  /** One published version of a line, by its number; one that was announced can be read before its day. */
  published(kind: DocumentKind, number: number, country?: string): DocumentVersion {
    const coming = this.announced(kind, country);
    const version = coming?.number === number ? coming : this.publishedOf(kind, country).find((v) => v.number === number);
    if (!version) throw new GlosError('NOT_FOUND', `There is no version ${number} of that document`);
    return version;
  }

  /** What anybody may read of a published version: the text, its number and date, what changed. Never who wrote it. */
  publicView(version: DocumentVersion): PublishedDocument {
    const coming = version.status === 'published' ? this.announced(version.kind, version.country) : undefined;
    return {
      key: documentKey(version.kind, version.country),
      kind: version.kind,
      ...(version.country ? { country: version.country } : {}),
      number: version.number!,
      title: version.title,
      body: version.body,
      // One that has not started yet is dated by its day.
      publishedAt: version.publishedAt ?? `${version.startsOn}T00:00:00.000Z`,
      changeNote: version.changeNote,
      askAgain: version.askAgain,
      path: documentPath(version.kind, version.country),
      ...(version.status === 'announced' ? { startsOn: version.startsOn } : {}),
      ...(coming ? { next: { number: coming.number!, title: coming.title, startsOn: coming.startsOn!, changeNote: coming.changeNote, askAgain: coming.askAgain } } : {}),
    };
  }

  /** Every published version of a line, newest first, as its public history lists them. */
  publicHistory(kind: DocumentKind, country?: string): PublishedVersionLine[] {
    return this.publishedOf(kind, country)
      .reverse()
      .map((v) => ({ number: v.number!, title: v.title, publishedAt: v.publishedAt!, changeNote: v.changeNote, askAgain: v.askAgain }));
  }

  /** Everything written on a line — published, waiting and declined — newest first, as staff read it. */
  history(kind: DocumentKind, country?: string, reader?: Signer): DocumentVersion[] {
    return this.lineOf(kind, country)
      .sort((a, b) => Number(b.status === 'proposed') - Number(a.status === 'proposed') || b.writtenAt.localeCompare(a.writtenAt))
      .map((v) => ({ ...v, ...(this.outdated(v) ? { outdated: true } : {}), ...(reader ? { mine: sameSigner(reader, this.writerOf(v)) } : {}) }));
  }

  /**
   * 2026-12-09 — EVERY VERSION WAITING FOR A SECOND PERSON, with who wrote it (C2): what staff notices tell the staff who may
   * publish it of — never the one who wrote it. Published or declined (withdrawn by its writer among them), it waits no more.
   */
  waitingForSecond(): Array<{ version: DocumentVersion; writer: Signer }> {
    return [...this.versions.values()].filter((v) => v.status === 'proposed').map((v) => ({ version: v, writer: this.writerOf(v) }));
  }

  /** 2027-01-01 — one put forward as the system's own text, while a release changed that text since: approved, it would be out of date the same day. */
  private outdated(v: DocumentVersion): boolean {
    return Boolean(v.status === 'proposed' && v.system && v.system !== systemFingerprint(v.kind));
  }

  /**
   * 2027-01-01 — WHAT BECAME OF A VERSION, for whoever wrote it: published, announced for its day, or not published. Nobody told them before:
   * a text given back with a reason lay there until its writer happened to look. Never of what they did themselves.
   */
  answers(now = Date.now()): Array<{ versionId: string; key: string; country?: string; became: 'published' | 'announced' | 'declined'; at: string; staffId: string }> {
    return [...this.versions.values()].flatMap((v) => {
      const staffId = staffIdOf(this.writerKeys.get(v.versionId));
      if (!staffId || !v.decidedAt || now - Date.parse(v.decidedAt) >= TOLD_FOR_MS || v.decidedBy === v.writtenBy) return [];
      // One announced starts by itself on its day: that is not told to its writer a second time.
      const became = v.status === 'declined' ? 'declined' : v.noticeDays && v.startsOn ? 'announced' : 'published';
      return [{ versionId: v.versionId, key: documentKey(v.kind, v.country), ...(v.country ? { country: v.country } : {}), became, at: v.decidedAt, staffId }];
    });
  }

  /** The version of a line that was announced and has not started yet, if one is. */
  announced(kind: DocumentKind, country?: string): DocumentVersion | undefined {
    return this.lineOf(kind, country).find((v) => v.status === 'announced');
  }

  /** The version waiting for a second person on a line, if one is. One at a time: two would each undo the other. */
  pending(kind: DocumentKind, country?: string): DocumentVersion | undefined {
    return this.lineOf(kind, country).find((v) => v.status === 'proposed');
  }

  /** 2026-12-31 — did this reader write it? Whoever did never publishes it, by an approval that would do so either. */
  writtenByReader(versionId: string, reader: Signer): boolean {
    const version = this.versions.get(versionId);
    return Boolean(version) && sameSigner(reader, this.writerOf(version!));
  }

  /**
   * THE SYSTEM'S OWN TEXT OF A GENERAL DOCUMENT, where the version in force no longer reads as it (2026-12-08, W2: a
   * release that changes documents.seed.ts changed nothing a running server showed, and nothing told staff). Compared as
   * a proposal is — titles trimmed, both bodies normalised — so line ends and trailing spaces are no difference. Nothing
   * where the line has no version in force, or it reads as the system's. A country's own line has none: no seed is
   * written for it. A version started from it is written and published like any other, by two different people.
   */
  systemTextIfDifferent(kind: DocumentKind): SystemText | undefined {
    const current = this.currentOrNone(kind);
    if (!current) return undefined;
    const { title, body } = systemText(kind);
    const reads = systemFingerprint(kind);
    if (title === current.title.trim() && body === normaliseBody(current.body)) return undefined;
    // Since when, only if noted for the text as it reads in this release (seed() notes it at every start).
    const seen = this.systemSeen.get(kind);
    const since = seen?.fingerprint === reads ? seen.since : undefined;
    const news = DOCUMENT_SEEDS[kind].news;
    return { title, body, ...(since ? { since } : {}), reads, ...(news ? { news: { changeNote: news.changeNote, askAgain: news.askAgain } } : {}) };
  }

  /**
   * THE SYSTEM'S TEXT PUT FORWARD AS IT IS (2026-12-28, the owner: "I actually just want to publish the system version, but don't see that
   * option"): no writing, no note to think of — the text and its note are the server's own, never what the page sent. The page says which text
   * it showed (`reads`): a page left open over a release showed an older one, and is told so instead of putting forward what nobody read. From
   * here it is a version like any other: it changes nothing until a different member of staff publishes it.
   */
  proposeSystem(kind: DocumentKind, reads: string, writer: Signer, now = Date.now(), noticeDays?: number): DocumentVersion {
    this.requireKind(kind);
    if (reads !== systemFingerprint(kind)) {
      throw new GlosError('CONFLICT', 'A release changed the system’s text since this page was opened. Look at it once more, and then send it', { reason: 'system_text_changed' });
    }
    const { title, body } = systemText(kind);
    const news = DOCUMENT_SEEDS[kind].news;
    if (!news) throw new GlosError('INVALID_STATE', 'The system’s text has no note of its own that says what is new: start a new version from it, and write one', { reason: 'system_text_without_note' });
    return this.propose(kind, { title, body, changeNote: news.changeNote, askAgain: news.askAgain, noticeDays }, writer, now, reads);
  }

  /** The countries with a line of their own for any document — anything written, published or not. */
  countries(): string[] {
    return [...new Set(this.list().map((v) => v.country).filter((c): c is string => Boolean(c)))].sort();
  }

  /**
   * WRITE A NEW VERSION of a line — a country's first included. It changes nothing until a different member of staff
   * publishes it. Refused when nothing in it differs from what is published, when another proposal for the same line is
   * already waiting, and without a note saying what changed: the note is what the history is read by.
   */
  propose(kind: DocumentKind, input: DocumentInput, writer: Signer, now = Date.now(), system?: string): DocumentVersion {
    this.requireKind(kind);
    const country = this.requireCountry(input.country);
    const title = input.title.trim();
    const body = normaliseBody(input.body);
    const changeNote = input.changeNote.trim();
    if (!title) throw new GlosError('FIELD_REQUIRED', 'Give the document its title', { field: 'title' });
    if (!body) throw new GlosError('FIELD_REQUIRED', 'Write the text', { field: 'body' });
    if (!changeNote) throw new GlosError('FIELD_REQUIRED', 'Say what changed, and why: the history is read by it', { field: 'changeNote' });
    if (!writer.name?.trim()) throw new GlosError('FIELD_REQUIRED', 'Say who you are — every version names the person who wrote it');
    const current = this.currentOrNone(kind, country);
    // Both sides as a proposal is kept: a first version inserted before 2026-12-08 was kept exactly as written.
    if (current && title === current.title.trim() && body === normaliseBody(current.body)) throw new GlosError('INVALID_INPUT', 'Nothing in it differs from the published version', { field: 'body' });
    const waiting = this.pending(kind, country);
    if (waiting) throw new GlosError('CONFLICT', `A new version written by ${waiting.writtenBy} is already waiting for a second person — publish or decline it first`);
    const coming = this.announced(kind, country);
    // Everybody was told what comes and when: a text written from the one in force would undo it without a word.
    if (coming) throw refused('CONFLICT', said('refuse.documents.announced', { number: coming.number!, day: daySaid(coming.startsOn!) }), { reason: 'version_announced', startsOn: coming.startsOn });
    const version: DocumentVersion = {
      versionId: `dv_${randomBytes(6).toString('hex')}`,
      kind,
      ...(country ? { country } : {}),
      title,
      body,
      changeNote,
      // A country's first version is agreed to by everybody there whatever it says: there was nothing to agree to before.
      askAgain: current ? input.askAgain : true,
      ...(input.from?.trim() ? { from: input.from.trim() } : {}),
      ...(input.link?.trim() ? { link: input.link.trim() } : {}),
      ...(input.noticeDays ? { noticeDays: input.noticeDays } : {}),
      ...(system ? { system } : {}),
      status: 'proposed',
      ...(current ? { basedOn: current.versionId } : {}),
      writtenBy: writer.name.trim(),
      writtenAt: new Date(now).toISOString(),
    };
    this.versions.set(version.versionId, version);
    if (writer.key) this.writerKeys.set(version.versionId, writer.key);
    return { ...version, mine: true };
  }

  /**
   * THE SECOND PERSON PUBLISHES IT. Never the one who wrote it. Refused when the line moved on since it was written:
   * publishing it would quietly undo whatever was published in between.
   *
   * 2027-01-01 — one that is told ahead is ANNOUNCED instead: the days are counted from now, not from when it was written, so that a text
   * which waited a week for its second person is still told the whole time ahead. It has its number from now on, and starts by itself on its
   * day. What is published as part of something bigger (a company switched on) starts with it.
   */
  publish(versionId: string, publisher: Signer, now = Date.now(), occasion?: PublishOccasion): DocumentVersion {
    const version = this.assertPublishable(versionId, publisher);
    const current = this.currentOrNone(version.kind, version.country);
    const at = new Date(now).toISOString();
    const decided = { number: (current?.number ?? 0) + 1, decidedBy: publisher.name.trim(), decidedAt: at };
    if (version.noticeDays && !occasion) {
      Object.assign(version, { ...decided, status: 'announced', startsOn: startsOnAfter(version.noticeDays, now) });
      this.versions.set(version.versionId, version);
      this.tell(this.onAnnounced, version);
      return version;
    }
    Object.assign(version, { ...decided, status: 'published', publishedAt: at });
    this.versions.set(version.versionId, version);
    this.tell(this.onPublished, version, occasion);
    return version;
  }

  /** 2027-01-01 — every announced version whose day has come starts: it is what everybody reads and agrees to from now on, and they are told. */
  startDue(now = Date.now()): DocumentVersion[] {
    const today = new Date(now).toISOString().slice(0, 10);
    const due = [...this.versions.values()].filter((v) => v.status === 'announced' && v.startsOn! <= today);
    for (const version of due) {
      Object.assign(version, { status: 'published', publishedAt: new Date(now).toISOString() });
      this.versions.set(version.versionId, version);
      this.tell(this.onPublished, version);
    }
    return due;
  }

  /**
   * MAY THIS PERSON PUBLISH IT NOW? Throws the reason they may not, changing nothing — asked on its own by an act that
   * publishes a version as part of something bigger (a company switched on), before any of that is done.
   */
  assertPublishable(versionId: string, publisher: Signer): DocumentVersion {
    const version = this.requireWaiting(versionId);
    if (!publisher.name?.trim()) throw new GlosError('FIELD_REQUIRED', 'Say who you are — the second person is named just like the first');
    if (sameSigner(publisher, this.writerOf(version))) throw new GlosError('FORBIDDEN', `You wrote this version of ${version.title} — a different person must publish it`);
    const current = this.currentOrNone(version.kind, version.country);
    if ((current?.versionId ?? undefined) !== version.basedOn) {
      throw new GlosError('CONFLICT', `Version ${current?.number ?? 1} was published after this was written — write it again from that text, so nothing in it is undone`);
    }
    return version;
  }

  /**
   * Say no — anybody, the writer withdrawing it included — and always with a reason that is kept. 2027-01-01 — one that was announced can be
   * taken back until its day: everybody who was told that it comes is told that it does not.
   */
  decline(versionId: string, decider: Signer, reason?: string, now = Date.now()): DocumentVersion {
    const version = this.requireWaiting(versionId, ['proposed', 'announced']);
    const told = version.status === 'announced';
    if (!decider.name?.trim()) throw new GlosError('FIELD_REQUIRED', 'Say who you are');
    const why = reason?.trim();
    if (!why) throw new GlosError('REASON_REQUIRED', 'Say why — a version declined is kept with its reason', { field: 'reason' });
    Object.assign(version, { status: 'declined', decidedBy: decider.name.trim(), decidedAt: new Date(now).toISOString(), reason: why });
    // The number goes to whichever version starts next; the day stays on it, to say which one did not come.
    delete version.number;
    this.versions.set(version.versionId, version);
    if (told) this.tell(this.onTakenBack, version);
    return version;
  }

  /**
   * WHAT A SIGN-UP AGREES TO NOW: the current version of each general document — and, for somebody in a country with
   * documents of its own, those too. Per line, the oldest version that still counts: the latest one published asking
   * everybody to agree again. Somebody who agreed to that or later is not asked again; a change that asked nothing new
   * of people leaves them where they were.
   */
  agreementSet(country?: string, kinds: readonly DocumentKind[] = SIGN_UP_KINDS): AgreementDocument[] {
    const code = catalogueEntry(country)?.code;
    // 2026-12-11 — a sign-up's three by default; the code of conduct (part 6) is asked of a clearing agent alone, by `kinds`.
    const lines: Array<{ kind: DocumentKind; country?: string }> = [...kinds.map((kind) => ({ kind })), ...(code ? kinds.map((kind) => ({ kind, country: code })) : [])];
    const set: AgreementDocument[] = [];
    for (const line of lines) {
      const published = this.publishedOf(line.kind, line.country);
      const current = published[published.length - 1];
      if (!current) {
        if (!line.country) throw new GlosError('NOT_FOUND', `There is no ${line.kind} document yet`);
        continue;
      }
      const since = [...published].reverse().find((v) => v.askAgain)?.number ?? 1;
      set.push({
        key: documentKey(line.kind, line.country),
        kind: line.kind,
        ...(line.country ? { country: line.country } : {}),
        title: current.title,
        number: current.number!,
        publishedAt: current.publishedAt!,
        since,
        path: documentPath(line.kind, line.country),
      });
    }
    return set;
  }

  requireKind(kind: string): DocumentKind {
    if (!(DOCUMENT_KINDS as readonly string[]).includes(kind)) throw new GlosError('NOT_FOUND', `No such document: ${kind}`);
    return kind as DocumentKind;
  }

  /** A country named for a line must exist; none is the general line. */
  requireCountry(country?: string): string | undefined {
    if (!country?.trim()) return undefined;
    const entry = catalogueEntry(country);
    if (!entry) throw new GlosError('INVALID_INPUT', `${country} is not a country in the catalogue`, { field: 'country' });
    return entry.code;
  }

  private lineOf(kind: DocumentKind, country?: string): DocumentVersion[] {
    const code = country ? catalogueEntry(country)?.code ?? country.toUpperCase() : undefined;
    return this.list().filter((v) => v.kind === kind && (v.country ?? undefined) === code);
  }

  private publishedOf(kind: DocumentKind, country?: string): DocumentVersion[] {
    return this.lineOf(kind, country)
      .filter((v) => v.status === 'published')
      .sort((a, b) => a.number! - b.number!);
  }

  private requireWaiting(versionId: string, states: readonly DocumentState[] = ['proposed']): DocumentVersion {
    const version = this.versions.get(versionId);
    if (!version) throw new GlosError('NOT_FOUND', 'No such version');
    if (!states.includes(version.status)) throw new GlosError('INVALID_STATE', `That version was already ${version.status}`);
    return version;
  }

  private writerOf(version: DocumentVersion): Signer {
    return { name: version.writtenBy, key: this.writerKeys.get(version.versionId) };
  }
}

/** The system's own text of a document, as a proposal of it would be kept: the title trimmed, the body normalised. */
function systemText(kind: DocumentKind): { title: string; body: string } {
  const seed = DOCUMENT_SEEDS[kind];
  return { title: seed.title.trim(), body: normaliseBody(seed.body) };
}

/** What a server notes of the system's text at a start, to tell when a release changed it: a hash of its title and body. */
export function systemFingerprint(kind: DocumentKind): string {
  const { title, body } = systemText(kind);
  return createHash('sha256').update(`${title}\n${body}`).digest('hex');
}

/** Line ends made one kind, and no trailing space or blank lines: two texts that read the same compare the same. */
export function normaliseBody(body: string): string {
  return body
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
