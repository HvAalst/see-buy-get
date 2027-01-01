import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy, Optional } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { EntityService } from '../../foundation/entity/entity.service';
import type { Entity } from '../../foundation/entity/entity.types';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { UPLOAD_LIMITS } from '../../foundation/media/upload-limits';
import { PaymentHubService } from '../../foundation/payment-hub/payment-hub.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { MAX_BANK_LINES, readBankFile, sameAccount, type BankColumns, type BankFileKind, type BankFileLine, type BankFileReading } from './bank-file';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { MdpService } from './mdp.service';
import { refused } from './notice-words/refuse';
import { day as daySaid, number as numberSaid, said, sumOfMoney } from './notice-words/say';
import { PartnerAccountService } from './partner-account.service';
import { type AccountState, type BankFileRead, type BankFileView, type BankGap, type BankLineMatch, type BankLineView, type BankNotSeen, type LineMeaning, MEANING_NEEDS_NOTE, type PartnerAccountRow, type PartnerBankView } from './partner-bank.types';
import { PartnerContactService } from './partner-contact.service';
import { PartnerMemberService } from './partner-member.service';
import { PartnerPayoutService, bankRefOf } from './partner-payout.service';
import { PartnerStatementService } from './partner-statement.service';
import { payeeNameOf } from './payee-name';

interface KeptFile extends BankFileView {
  entityId: string;
  accountId: string;
  /** What the file was, to the letter: the same one is not read twice. The file itself is not kept. */
  fingerprint: string;
}
interface KeptLine {
  lineId: string;
  entityId: string;
  accountId: string;
  fileId: string;
  kind: BankFileKind;
  day: string;
  amount: number;
  text: string;
  who?: string;
  /** When we first read it. */
  at: string;
  match?: BankLineMatch & { key: string };
  as?: LineMeaning;
  note?: string;
  saidBy?: string;
  saidAt?: string;
  asked?: { question: string; at: string; by: string };
}
/** A payment our books know, to be found on the account. */
interface Booked {
  key: string;
  match: BankLineMatch;
  /** With its sign, in the account's money; none where our company paid in its own money. */
  amount?: number;
  day: string;
  /** What the bank's line may carry of it. */
  refs: string[];
  /** It is a line of its own on this account: sent from it, or by our company to it. Not so what a payment provider gathers. */
  direct: boolean;
}

const DAY_MS = 86_400_000;
/** A line is taken off two years after its day: long enough for a year's accounts and a dispute about them, and no longer. */
export const LINES_KEPT_MONTHS = 24;
/** A file is wanted once a week: a day after the week is over. */
export const FILE_EVERY_DAYS = 8;
/** Its contact is told of a line nobody explained after a week, and of a partner that sent no file for two. */
export const OPEN_TOLD_AFTER_DAYS = 7;
export const FILE_TOLD_AFTER_DAYS = 15;
/** A payment and its line on the account lie at most this many days apart: a weekend, or a bank's holiday. */
const DAYS_APART = 3;
const LINES_SHOWN = 200;
const LOOK_EVERY_MS = 60 * 60_000;

/**
 * 2026-12-29 — WHAT A PARTNER'S ACCOUNT SHOWS (partner-bank.types.ts; the owner: "so we can track on the payments", read only).
 *
 * The partner downloads a file from its bank once a week and puts it in under Money. Each line is laid beside our books: a payout to a
 * hand, a payment given back, a week our company paid it. What our books do not know, the partner says in one tap — the payment
 * provider's transfer, cash from the shops, the bank's costs, its own money — and what nobody explained stands open, for the partner and
 * for its contact with us. The other way round too: what our books say went over this account, on a day a file covers, and is not there.
 *
 * Nothing here moves money, stops a payout or judges anybody. The file is read and not kept; its lines are, for two years.
 */
@Injectable()
export class PartnerBankService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('PartnerBank');
  private readonly files = new PersistentMap<string, KeptFile>('partner-bank-files');
  private readonly lines = new PersistentMap<string, KeptLine>('partner-bank-lines', { sealed: true });
  /** Which column is which in a bank's table, once somebody said it: by the partner and the headings. */
  private readonly columns = new PersistentMap<string, BankColumns>('partner-bank-columns');
  /** When a partner was last asked for its file. */
  private readonly told = new PersistentMap<string, string>('partner-bank-told');
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly accounts: PartnerAccountService,
    private readonly entities: EntityService,
    @Optional() private readonly hub?: PaymentHubService,
    @Optional() private readonly payouts?: PartnerPayoutService,
    @Optional() private readonly statements?: PartnerStatementService,
    @Optional() private readonly members?: PartnerMemberService,
    @Optional() private readonly contacts?: PartnerContactService,
    @Optional() private readonly events?: EventBus,
    @Optional() private readonly agents?: AgentService,
    @Optional() private readonly mdps?: MdpService,
    @Optional() private readonly drivers?: DriverService,
    @Optional() private readonly fleets?: FleetManagerService,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      try {
        this.look();
      } catch (err) {
        this.logger.warn(`partner accounts: ${(err as Error).message}`);
      }
    }, LOOK_EVERY_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /* ------------------------------------------------------------------------------------- a file -- */

  /** The file read, and what in it is new; kept only when asked to. A table whose columns are not known comes back as a question. */
  read(entityId: string, input: { name: string; file: string; columns?: BankColumns; keep?: boolean }, by: string, now: number = Date.now()): BankFileRead {
    const account = this.accounts.currentOf(entityId);
    if (!account) throw refused('INVALID_STATE', said('refuse.partnerBank.noAccountYet'));
    const bytes = bytesOf(input.file);
    const fingerprint = createHash('sha256').update(bytes).digest('hex');
    const before = this.filesOf(entityId, account.accountId).find((f) => f.fingerprint === fingerprint);
    if (before) throw refused('CONFLICT', said('refuse.partnerBank.file.sentAlready', { on: daySaid(before.at.slice(0, 10), before.at.slice(0, 10)) }));
    let columns = input.columns;
    let result = readBankFile(bytes, columns);
    if ('asked' in result && !columns) {
      // Somebody said it once for this bank: not asked again.
      columns = this.columns.get(headingsKey(entityId, result.asked.headings));
      if (columns) result = readBankFile(bytes, { ...columns, heading: result.asked.heading });
    }
    if ('asked' in result) return { kept: false, question: result.asked };
    if ('refusal' in result) throw refused('INVALID_INPUT', said(`refuse.partnerBank.file.${result.refusal}`, result.refusal === 'too_many' ? { most: numberSaid(String(MAX_BANK_LINES), MAX_BANK_LINES) } : undefined), { field: 'file', reason: result.refusal });
    const reading = result.reading;
    if (reading.account && !sameAccount(reading.account, account.number)) throw refused('INVALID_INPUT', said('refuse.partnerBank.file.otherAccount', { ends: account.ends }), { field: 'file', reason: 'other_account' });
    const money = [reading.currency, ...reading.lines.map((l) => l.currency)].find((c) => c && account.currency && c !== account.currency);
    if (money) throw refused('INVALID_INPUT', said('refuse.partnerBank.file.otherMoney', { currency: money, own: account.currency }), { field: 'file', reason: 'other_money' });

    const at = new Date(now).toISOString();
    const fileId = `pbf_${randomBytes(8).toString('hex')}`;
    const fresh = this.newOf(entityId, account.accountId, reading).map((l): KeptLine => ({ lineId: `pbl_${randomBytes(9).toString('hex')}`, entityId, accountId: account.accountId, fileId, kind: reading.kind, day: l.day, amount: l.amount, text: l.text, ...(l.who ? { who: l.who } : {}), at }));
    this.find(entityId, fresh);
    const answer: BankFileRead = {
      kept: Boolean(input.keep),
      kind: reading.kind,
      ...(reading.from ? { from: reading.from, to: reading.to } : {}),
      lines: reading.lines.length,
      fresh: fresh.length,
      known: fresh.filter((l) => l.match).length,
      unread: reading.unread,
      in: total(reading.lines.filter((l) => l.amount > 0)),
      out: total(reading.lines.filter((l) => l.amount < 0)),
      ...(reading.closing !== undefined ? { closing: reading.closing } : {}),
      first: fresh.slice(0, 5).map((l) => this.viewOf(l, this.habits(entityId), false)),
    };
    if (!input.keep) return answer;
    if (columns) this.rememberColumns(entityId, bytes, columns);
    const { from, to, opening, closing, kind } = reading;
    this.files.set(fileId, { fileId, entityId, accountId: account.accountId, fingerprint, name: input.name.trim().slice(0, 160), kind, at, by, ...(from ? { from, to } : {}), lines: fresh.length, ...(opening !== undefined ? { opening } : {}), ...(closing !== undefined ? { closing } : {}) });
    for (const l of fresh) this.lines.set(l.lineId, l);
    this.told.delete(entityId);
    this.changed(entityId);
    return answer;
  }

  private rememberColumns(entityId: string, bytes: Buffer, columns: BankColumns): void {
    const asked = readBankFile(bytes);
    if ('asked' in asked) this.columns.set(headingsKey(entityId, asked.asked.headings), columns);
  }

  /**
   * The lines not read before. Files overlap — a week, then a month — and one day may hold two lines that are the same to the letter:
   * so a line is new only when the file holds more of it than we have. A file of another kind words its lines another way: there the day
   * and the amount decide.
   */
  private newOf(entityId: string, accountId: string, reading: BankFileReading): BankFileLine[] {
    const same = new Map<string, number>();
    const others = new Map<string, number>();
    const add = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
    for (const l of this.linesOf(entityId, accountId)) {
      if (l.kind === reading.kind) add(same, wholeKey(l));
      else add(others, shortKey(l));
    }
    const seen = new Map<string, number>();
    const seenShort = new Map<string, number>();
    return reading.lines.filter((l) => {
      add(seen, wholeKey(l));
      add(seenShort, shortKey(l));
      return (seen.get(wholeKey(l)) as number) > (same.get(wholeKey(l)) ?? 0) && (seenShort.get(shortKey(l)) as number) > (others.get(shortKey(l)) ?? 0);
    });
  }

  /* ----------------------------------------------------------------------------------- our books -- */

  /** What our books say went over this account, or through its payment provider, in these days. */
  private booked(entityId: string, from: string, to: string): Booked[] {
    const out: Booked[] = [];
    const within = (d: string) => d >= from && d <= to;
    const paidOut = new Map((this.payouts?.payoutsOf(entityId) ?? []).map((p) => [p.payoutId, p]));
    for (const p of this.hub?.kept(entityId) ?? []) {
      if (p.state !== 'paid') continue;
      const day = (p.settledAt ?? p.askedAt).slice(0, 10);
      if (!within(day)) continue;
      const payout = p.kind === 'out' ? paidOut.get(p.reference) : undefined;
      const name = payout ? payeeNameOf({ agents: this.agents, mdps: this.mdps, drivers: this.drivers, fleets: this.fleets }, payout.payeeKind, payout.payeeId) : undefined;
      out.push({
        key: p.paymentId,
        match: { to: p.kind === 'in' ? 'payment' : p.kind === 'out' ? 'payout' : 'given_back', reference: p.kind === 'out' ? bankRefOf(p.reference) : (p.usedFor ?? p.reference), ...(name ? { name } : {}), ...(p.test ? { test: true } : {}) },
        amount: p.kind === 'in' ? p.amount : -p.amount,
        day,
        refs: [p.reference, ...(p.kind === 'out' ? [bankRefOf(p.reference)] : []), p.providerRef ?? '', p.usedFor ?? ''],
        direct: p.kind === 'out' && Boolean(p.toBank) && !p.test,
      });
    }
    const currency = this.accounts.currentOf(entityId)?.currency;
    for (const s of this.statements?.statementsOf(entityId).statements ?? []) {
      if (!s.paidAt || !s.paidReference || !within(s.paidAt.slice(0, 10))) continue;
      const ours = s.currency === currency && (!s.booksCurrency || s.booksCurrency === currency);
      out.push({ key: s.statementId, match: { to: 'week', reference: s.paidReference, name: s.sellerName }, ...(ours ? { amount: s.amount } : {}), day: s.paidAt.slice(0, 10), refs: [s.paidReference], direct: true });
    }
    return out;
  }

  /**
   * LINES LAID BESIDE OUR BOOKS. First by the reference the bank's line carries, with the amount; then, for what is a line of its own on
   * this account, by the amount and the day — only where one line and one payment are alone in it. Two that could be each other stay
   * open: a person says which, never a guess.
   */
  private find(entityId: string, lines: KeptLine[]): number {
    const open = lines.filter((l) => !l.match);
    if (!open.length) return 0;
    const days = open.map((l) => l.day).sort();
    const used = new Set(this.linesOf(entityId).flatMap((l) => (l.match ? [l.match.key] : [])));
    const books = this.booked(entityId, dayPlus(days[0], -40), dayPlus(days[days.length - 1], 10)).filter((b) => !used.has(b.key));
    const refs = new Map(books.map((b) => [b.key, b.refs.map(bareRef).filter((r) => r.length >= 6)]));
    let found = 0;
    const take = (l: KeptLine, b: Booked) => {
      l.match = { ...b.match, key: b.key };
      used.add(b.key);
      found += 1;
    };
    const near = (l: KeptLine, b: Booked) => Math.abs(Date.parse(l.day) - Date.parse(b.day));
    for (const l of open) {
      const words = bareRef(`${l.text} ${l.who ?? ''}`);
      const named = books.filter((b) => !used.has(b.key) && (b.amount === undefined ? l.amount > 0 : cents(b.amount) === cents(l.amount)) && (refs.get(b.key) ?? []).some((r) => words.includes(r)));
      named.sort((a, b) => near(l, a) - near(l, b));
      if (named[0]) take(l, named[0]);
    }
    const alone = books.filter((b) => b.direct && b.amount !== undefined);
    const fits = (l: KeptLine, b: Booked) => cents(b.amount as number) === cents(l.amount) && near(l, b) <= DAYS_APART * DAY_MS;
    for (const l of open) {
      if (l.match) continue;
      const could = alone.filter((b) => !used.has(b.key) && fits(l, b));
      if (could.length !== 1) continue;
      if (open.filter((x) => !x.match && fits(x, could[0])).length === 1) take(l, could[0]);
    }
    return found;
  }

  /* ------------------------------------------------------------------------------ what a line is -- */

  /** The partner says what one line is, or many at once. A line our books know is not explained: it says what it is. */
  explain(entityId: string, input: { lineIds: string[]; as: LineMeaning; note?: string }, by: string, now: number = Date.now()): void {
    const note = input.note?.trim() || undefined;
    if (MEANING_NEEDS_NOTE.has(input.as) && !note) throw refused('FIELD_REQUIRED', said('refuse.partnerBank.saySomething'), { field: 'note' });
    const lines = [...new Set(input.lineIds)].map((id) => this.requireLine(entityId, id));
    if (lines.some((l) => l.match)) throw refused('INVALID_STATE', said('refuse.partnerBank.lineKnown'));
    for (const l of lines) {
      const { note: _before, ...rest } = l;
      this.lines.set(l.lineId, { ...rest, as: input.as, ...(note ? { note } : {}), saidBy: by, saidAt: new Date(now).toISOString() });
    }
    this.changed(entityId);
  }

  /** One of our staff asks about a line: it stands open again, with the question, and the partner is told. */
  ask(entityId: string, lineId: string, question: string, by: string, now: number = Date.now()): void {
    const l = this.requireLine(entityId, lineId);
    if (l.match) throw refused('INVALID_STATE', said('refuse.partnerBank.lineKnown'));
    const asked = { question: question.trim(), at: new Date(now).toISOString(), by };
    this.lines.set(lineId, { ...l, asked });
    const currency = this.accounts.currentOf(entityId)?.currency ?? '';
    this.members?.tellOf(entityId, 'bank', said('partner.bankAsked.title'), said('partner.bankAsked.body', { on: daySaid(l.day, l.day), amount: sumOfMoney(Math.abs(l.amount), currency), question: asked.question }), `bank-asked:${lineId}:${asked.at}`);
    this.changed(entityId);
  }

  /* ---------------------------------------------------------------------------------------- read -- */

  /** What the account shows. `staff`: with who of ours asked. Nothing before the account is confirmed. */
  viewFor(entityId: string, staff: boolean, now: number = Date.now()): PartnerBankView | undefined {
    const account = this.accounts.currentOf(entityId);
    if (!account) return undefined;
    const lines = this.linesOf(entityId, account.accountId);
    if (this.find(entityId, lines)) for (const l of lines) if (l.match && !this.lines.get(l.lineId)?.match) this.lines.set(l.lineId, l);
    const files = this.filesOf(entityId, account.accountId);
    const habits = this.habits(entityId);
    const views = lines.sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at)).map((l) => this.viewOf(l, habits, staff));
    const rest = views.filter((v) => v.state !== 'open');
    const span = spanOf(files);
    const through = span ? this.booked(entityId, span.from, span.to).filter((b) => !b.direct && !b.match.test && b.amount !== undefined && b.match.to !== 'payout') : [];
    const due = this.dueSince(entityId, now);
    return {
      currency: account.currency,
      files: files.slice(0, 60).map(({ entityId: _e, accountId: _a, fingerprint: _f, ...f }) => f),
      ...(span ?? {}),
      totals: {
        in: total(lines.filter((l) => l.amount > 0)),
        out: total(lines.filter((l) => l.amount < 0)),
        lines: lines.length,
        known: views.filter((v) => v.state === 'known').length,
        said: views.filter((v) => v.state === 'said').length,
        open: views.filter((v) => v.state === 'open').length,
        throughProvider: cents(through.reduce((s, b) => s + (b.amount as number), 0)) / 100,
        fromProvider: total(lines.filter((l) => l.as === 'provider' && !l.match)),
      },
      open: views.filter((v) => v.state === 'open').sort((a, b) => a.day.localeCompare(b.day)),
      lines: rest.slice(0, LINES_SHOWN),
      linesAll: rest.length,
      notSeen: this.notSeen(entityId, lines, span),
      gaps: gapsOf(files),
      ...(due ? { fileDueSince: due } : {}),
      keptMonths: LINES_KEPT_MONTHS,
    };
  }

  /** The console's list: every partner that has to have an account, and those that gave one anyway; what needs somebody first. */
  rows(now: number = Date.now()): PartnerAccountRow[] {
    const rank: Record<AccountState, number> = { second: 0, first: 0, turned_down: 1, none: 1, confirmed: 2 };
    // 2026-12-31 — a payment key that waits is on the list too, whether or not its country asks an account.
    const keys = new Set((this.hub?.staffWaiting?.() ?? []).map((w) => w.entityId));
    const asked = this.accounts.partners();
    const more = [...keys].filter((id) => !asked.some((e) => e.entityId === id)).flatMap((id) => this.entities.find(id) ?? []);
    const rows = [...asked, ...more].map((e): PartnerAccountRow => {
      const state = this.accounts.stateOf(e.entityId);
      const current = this.accounts.currentOf(e.entityId);
      const files = this.filesOf(e.entityId, current?.accountId);
      const lines = current ? this.linesOf(e.entityId, current.accountId) : [];
      const span = spanOf(files);
      const due = this.dueSince(e.entityId, now);
      return { entityId: e.entityId, name: e.name, country: e.jurisdiction ?? '', wanted: this.accounts.wantedOf(e), state, ...(current ? { bankName: current.bankName, ends: current.ends } : {}), ...(span ? { to: span.to } : {}), ...(files[0] ? { lastFileAt: files[0].at } : {}), ...(due ? { fileDueSince: due } : {}), open: lines.filter(isOpen).length, notSeen: current ? this.notSeen(e.entityId, lines, span).length : 0, ...(keys.has(e.entityId) ? { keyWaits: true } : {}) };
    });
    const needs = (r: PartnerAccountRow) => (r.keyWaits ? 0 : rank[r.state]) * 2 - (r.open || r.notSeen || r.fileDueSince ? 1 : 0);
    return rows.sort((a, b) => needs(a) - needs(b) || a.name.localeCompare(b.name));
  }

  /**
   * What its contact with us is told: a line nobody explained for a week, a payment that is not on the account, or no file for two weeks.
   * Again each week it lasts.
   */
  contactWaiting(now: number = Date.now()): Array<{ entityId: string; country: string; weeks: number; contacts: string[] }> {
    return this.accounts.partners().flatMap((e) => {
      const current = this.accounts.currentOf(e.entityId);
      if (!current) return [];
      const files = this.filesOf(e.entityId, current.accountId);
      const lines = this.linesOf(e.entityId, current.accountId);
      const due = this.dueSince(e.entityId, now);
      const since = [
        ...lines.filter(isOpen).map((l) => Date.parse(l.asked?.at ?? l.at) + OPEN_TOLD_AFTER_DAYS * DAY_MS),
        ...this.notSeen(e.entityId, lines, spanOf(files)).map((n) => Date.parse(n.day) + (OPEN_TOLD_AFTER_DAYS + DAYS_APART) * DAY_MS),
        ...(due ? [Date.parse(due) + (FILE_TOLD_AFTER_DAYS - FILE_EVERY_DAYS) * DAY_MS] : []),
      ].filter((t) => t <= now);
      if (!since.length) return [];
      return [{ entityId: e.entityId, country: e.jurisdiction ?? '', weeks: Math.floor((now - Math.min(...since)) / (7 * DAY_MS)), contacts: this.contacts?.idsOf(e.entityId) ?? [] }];
    });
  }

  /* --------------------------------------------------------------------------------- every hour -- */

  /** Lines our books learned of since; the week's file asked for; what is two years old taken off. */
  look(now: number = Date.now()): void {
    const oldest = monthsBefore(now, LINES_KEPT_MONTHS);
    for (const l of [...this.lines.values()]) if (l.day < oldest) this.lines.delete(l.lineId);
    for (const f of [...this.files.values()]) if ((f.to ?? f.at.slice(0, 10)) < oldest) this.files.delete(f.fileId);
    for (const e of this.accounts.partners()) {
      const lines = this.linesOf(e.entityId).filter((l) => !l.match);
      if (lines.length && this.find(e.entityId, lines)) {
        for (const l of lines) if (l.match) this.lines.set(l.lineId, l);
        this.changed(e.entityId);
      }
      this.askForFile(e, now);
    }
  }

  private askForFile(e: Entity, now: number): void {
    if (!this.dueSince(e.entityId, now)) return;
    const before = this.told.get(e.entityId);
    if (before && now - Date.parse(before) < 7 * DAY_MS) return;
    this.told.set(e.entityId, new Date(now).toISOString());
    const to = spanOf(this.filesOf(e.entityId, this.accounts.currentOf(e.entityId)?.accountId))?.to;
    this.members?.tellOf(e.entityId, 'bank', said('partner.bankFile.title'), to ? said('partner.bankFile.body', { to: daySaid(to, to) }) : said('partner.bankFile.first'), `bank-file:${e.entityId}:${new Date(now).toISOString().slice(0, 10)}`);
  }

  /** Since when a file is wanted: eight days after the last one ends, or after the account was confirmed. Only from a partner that works. */
  private dueSince(entityId: string, now: number): string | undefined {
    const e = this.entities.find(entityId);
    const { confirmedAt } = this.accounts.timesOf(entityId);
    if (!e || e.status === 'draft' || !confirmedAt || this.accounts.wantedOf(e) !== 'needed') return undefined;
    const to = spanOf(this.filesOf(entityId, this.accounts.currentOf(entityId)?.accountId))?.to;
    const from = Math.max(Date.parse(confirmedAt), to ? Date.parse(to) : 0) + FILE_EVERY_DAYS * DAY_MS;
    return from <= now ? new Date(from).toISOString().slice(0, 10) : undefined;
  }

  /* -------------------------------------------------------------------------------------- inside -- */

  /** Payments that are a line of their own, on a day the files cover, and are not there: a bank needs a few days, so the last ones wait. */
  private notSeen(entityId: string, lines: KeptLine[], span: { from: string; to: string } | undefined): BankNotSeen[] {
    if (!span) return [];
    const used = new Set(lines.flatMap((l) => (l.match ? [l.match.key] : [])));
    return this.booked(entityId, span.from, dayPlus(span.to, -DAYS_APART))
      .filter((b) => b.direct && !used.has(b.key))
      .map((b) => ({ day: b.day, amount: b.amount ?? 0, match: b.match }))
      .filter((n) => n.amount !== 0)
      .sort((a, b) => a.day.localeCompare(b.day));
  }

  /** What the partner said before of lines like these: the other side's name, or the words without their figures. */
  private habits(entityId: string): Map<string, LineMeaning> {
    const out = new Map<string, LineMeaning>();
    const mine = this.linesOf(entityId).filter((l) => l.as && l.saidAt && !MEANING_NEEDS_NOTE.has(l.as));
    for (const l of mine.sort((a, b) => (a.saidAt as string).localeCompare(b.saidAt as string))) for (const k of likeKeys(l)) out.set(k, l.as as LineMeaning);
    return out;
  }

  private viewOf(l: KeptLine, habits: Map<string, LineMeaning>, staff: boolean): BankLineView {
    const state = l.match ? 'known' : isOpen(l) ? 'open' : 'said';
    const looksLike = state === 'open' && !l.asked ? (likeKeys(l).map((k) => habits.get(k)).find(Boolean) ?? wordsSay(l)) : undefined;
    const { key: _key, ...match } = l.match ?? { key: '' };
    return {
      lineId: l.lineId,
      day: l.day,
      amount: l.amount,
      text: l.text,
      ...(l.who ? { who: l.who } : {}),
      state,
      ...(l.match ? { match: match as BankLineMatch } : {}),
      ...(l.as && !l.match ? { as: l.as, ...(l.note ? { note: l.note } : {}), saidBy: l.saidBy, saidAt: l.saidAt } : {}),
      ...(looksLike ? { looksLike } : {}),
      ...(l.asked && !l.match ? { asked: { question: l.asked.question, at: l.asked.at, ...(staff ? { by: l.asked.by } : {}) } } : {}),
    };
  }

  private linesOf(entityId: string, accountId?: string): KeptLine[] {
    return [...this.lines.values()].filter((l) => l.entityId === entityId && (!accountId || l.accountId === accountId)).map((l) => ({ ...l }));
  }
  /** Newest first, by the days they cover. */
  private filesOf(entityId: string, accountId: string | undefined): KeptFile[] {
    if (!accountId) return [];
    return [...this.files.values()].filter((f) => f.entityId === entityId && f.accountId === accountId).sort((a, b) => (b.to ?? '').localeCompare(a.to ?? '') || b.at.localeCompare(a.at));
  }
  private requireLine(entityId: string, lineId: string): KeptLine {
    const l = this.lines.get(lineId);
    if (!l || l.entityId !== entityId) throw refused('NOT_FOUND', said('refuse.partnerBank.noSuchLine'));
    return l;
  }
  private changed(entityId: string): void {
    void this.events?.publish(GlosEvent.Pudo.PartnerBank, { partnerEntityId: entityId }, { source: 'pudo' }).catch(() => undefined);
  }
}

/* ------------------------------------------------------------------------------------------ small -- */

const cents = (n: number): number => Math.round(n * 100);
const total = (lines: Array<{ amount: number }>): number => cents(lines.reduce((s, l) => s + l.amount, 0)) / 100;
const dayPlus = (day: string, n: number): string => new Date(Date.parse(day) + n * DAY_MS).toISOString().slice(0, 10);
const bareRef = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
const wholeKey = (l: { day: string; amount: number; text: string; who?: string }): string => `${l.day}|${cents(l.amount)}|${`${l.text}|${l.who ?? ''}`.toLowerCase().replace(/[^\p{L}\p{N}|]/gu, '')}`;
const shortKey = (l: { day: string; amount: number }): string => `${l.day}|${cents(l.amount)}`;
/** Open: nobody said what it is, or our staff asked after it was said. */
const isOpen = (l: KeptLine): boolean => !l.match && (!l.saidAt || Boolean(l.asked && l.asked.at > l.saidAt));
const headingsKey = (entityId: string, headings: string[]): string => `${entityId}|${createHash('sha256').update(headings.join('|').toLowerCase()).digest('hex').slice(0, 24)}`;

function monthsBefore(now: number, months: number): string {
  const d = new Date(now);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - months, d.getUTCDate())).toISOString().slice(0, 10);
}
function spanOf(files: KeptFile[]): { from: string; to: string } | undefined {
  const days = files.flatMap((f) => (f.from && f.to ? [f.from, f.to] : [])).sort();
  return days.length ? { from: days[0], to: days[days.length - 1] } : undefined;
}
/** Where one file ends with another amount than the next begins with: days between them are missing. */
function gapsOf(files: KeptFile[]): BankGap[] {
  const told = files.filter((f) => f.from && f.to && f.opening !== undefined && f.closing !== undefined).sort((a, b) => (a.from as string).localeCompare(b.from as string) || (a.to as string).localeCompare(b.to as string));
  const gaps: BankGap[] = [];
  for (let i = 1; i < told.length; i++) {
    const before = told.slice(0, i).reduce((x, y) => ((y.to as string) >= (x.to as string) ? y : x));
    const next = told[i];
    // Files that overlap cover each other: only where one starts after the last one ended.
    if ((next.from as string) <= (before.to as string)) continue;
    if (cents(before.closing as number) !== cents(next.opening as number)) gaps.push({ after: before.to as string, before: next.from as string, held: before.closing as number, then: next.opening as number });
  }
  return gaps;
}
/** What a line is known again by: the other side's name; else its words without figures. Into the account and out of it apart. */
function likeKeys(l: Pick<KeptLine, 'amount' | 'text' | 'who'>): string[] {
  const way = l.amount > 0 ? '+' : '-';
  const words = l.text.toLowerCase().replace(/[^\p{L}]/gu, '').slice(0, 40);
  return [...(l.who ? [`${way}who:${l.who.toLowerCase()}`] : []), ...(words.length >= 4 ? [`${way}text:${words}`] : [])];
}
const PROVIDERS = /mollie|telebirr|m-?pesa|safaricom|chapa|santimpay|arifpay|stripe|adyen|paystack|flutterwave/i;
const COSTS = /\b(fee|fees|charge|charges|commission|stamp duty|excise|vat|sms|maintenance|kosten|rente|frais|agios|cotisation|ada|tozo|makato)\b|такса|комисион|ክፍያ አገልግሎት|رسوم|عمولة/i;
/** What its own words say it looks like: offered to the partner, never taken as said. */
function wordsSay(l: Pick<KeptLine, 'amount' | 'text' | 'who'>): LineMeaning | undefined {
  const words = `${l.who ?? ''} ${l.text}`;
  if (l.amount > 0 && PROVIDERS.test(words)) return 'provider';
  if (l.amount < 0 && COSTS.test(words)) return 'costs';
  if (/see\s?buy\s?get/i.test(words)) return 'seebuyget';
  return undefined;
}

/** The file as it came: base64, looked at for a sign that does not belong and never matched over (data-url.ts says why). */
function bytesOf(file: string): Buffer {
  const body = file.startsWith('data:') ? file.slice(file.indexOf(',') + 1) : file;
  if (/[^A-Za-z0-9+/=]/.test(body)) throw refused('INVALID_INPUT', said('refuse.partnerBank.file.not_a_statement'), { field: 'file', reason: 'not_a_statement' });
  const bytes = Buffer.from(body, 'base64');
  const most = UPLOAD_LIMITS.bankFile;
  if (bytes.length > most) {
    const mb = (n: number) => numberSaid(String(Math.round(n / 100_000) / 10), Math.round(n / 100_000) / 10);
    throw refused('MEDIA_TOO_LARGE', said('refuse.upload.tooLargeSizeMost', { size: mb(bytes.length), most: mb(most) }), { bytes: bytes.length, maxBytes: most });
  }
  return bytes;
}
