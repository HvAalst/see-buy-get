import { Injectable, Optional } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { decodeDocument } from '../../foundation/media/decode-document';
import { MAX_DOCUMENT_BYTES } from '../../foundation/entity/company-documents.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { EntityService } from '../../foundation/entity/entity.service';
import { ImportService } from './import.service';
import { ExportService } from './export.service';
import { FreightClearingService } from './freight-clearing.service';
import { NotificationService } from './notification.service';
import { refused } from './notice-words/refuse';
import { noticeOf, said } from './notice-words/say';
import {
  REPORT_ABOUT,
  REPORT_FILE_KINDS,
  type PaymentReport,
  type PaymentReportStaffRow,
  type PaymentReportView,
  type ReportAbout,
  type ReportFileKind,
  type ReportSide,
} from './clearing-report.types';

/** The two parties to a file, as a report reads them. */
export interface ReportFile {
  code: string;
  country: string;
  traderEntityId: string;
  agentEntityId?: string;
  link: string;
}

/** Who makes, answers or takes back a report: the company, and which of its people. */
export interface ReportHand {
  entityId: string;
  name: string;
}

/**
 * 2026-12-11 — "I WAS ASKED FOR A PAYMENT WITH NO RECEIPT", REPORTED PRIVATELY (the clearing-agent plan, part 6; D6: "reports are
 * seen by staff only"; lawyer L86).
 *
 * A trader or its clearing agent reports, on the file it happened on, a payment somebody asked for without an official receipt:
 * the day, the amount where there was one, whether it was paid, and what happened in its own words. It asked for it to be
 * kept on the file because a report without its file cannot be checked against anything.
 *
 * WHO READS IT. Staff of the country the goods are cleared in — never the public, never another trader, never the agent's
 * record (we never award or take away a mark). Where it is about the other party to the file, that party is told and answers
 * once, from its own sign-in, with something checkable where it has one — both statements side by side, judged by neither
 * (the rule "both sides heard"). Where it is about an official or somebody else, nobody on the file is told: the other party
 * has nothing to answer, and a report about an official stays with the one who made it and staff.
 *
 * The one who made it may take it back; it stays on record as taken back. Staff keep notes of what they did with it.
 */
@Injectable()
export class ClearingReportService {
  private readonly reports = new PersistentMap<string, PaymentReport>('clearing-payment-reports');
  /** 2026-12-12 (W3) — each report's file, by report id, as base64. */
  private readonly files = new PersistentMap<string, string>('clearing-report-files');

  constructor(
    private readonly entities: EntityService,
    @Optional() private readonly imports?: ImportService,
    @Optional() private readonly exports?: ExportService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly freight?: FreightClearingService,
  ) {}

  /** Make one — refused before anything is kept where the reporter is not a party to the file, or the facts do not hold. */
  make(
    input: { fileKind: ReportFileKind; fileId: string; about: ReportAbout; askedOn: string; amount?: number; currency?: string; paid?: boolean; words: string; dataUrl?: string; fileName?: string },
    by: ReportHand,
    now = Date.now(),
  ): PaymentReport {
    if (!(REPORT_FILE_KINDS as readonly string[]).includes(input.fileKind)) throw refused('NOT_FOUND', said('refuse.report.noSuchFile'));
    if (!(REPORT_ABOUT as readonly string[]).includes(input.about)) throw refused('VALIDATION_FAILED', said('refuse.report.whoAsked'), { field: 'about' });
    const file = this.fileOf(input.fileKind, input.fileId);
    const side = file ? sideOf(file, by.entityId) : undefined;
    if (!file || !side) throw refused('NOT_FOUND', said('refuse.report.noSuchFile'));
    const other = side === 'trader' ? file.agentEntityId : file.traderEntityId;
    if (input.about === 'other_party' && !other) throw refused('INVALID_STATE', said('refuse.report.noOtherParty'), { field: 'about' });
    const askedOn = input.askedOn?.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(askedOn ?? '') || Number.isNaN(Date.parse(`${askedOn}T00:00:00Z`))) throw refused('VALIDATION_FAILED', said('refuse.report.sayTheDay'), { field: 'askedOn' });
    // A day later than tomorrow anywhere on earth has not happened yet.
    if (askedOn > new Date(now + 86_400_000).toISOString().slice(0, 10)) throw refused('VALIDATION_FAILED', said('refuse.report.notInTheFuture'), { field: 'askedOn' });
    if (input.amount != null && !(Number.isFinite(input.amount) && input.amount > 0)) throw refused('VALIDATION_FAILED', said('refuse.report.amountAboveZero'), { field: 'amount' });
    const currency = input.currency?.trim().toUpperCase();
    if (input.amount != null && !/^[A-Z]{3}$/.test(currency ?? '')) throw refused('FIELD_REQUIRED', said('refuse.report.sayTheCurrency'), { field: 'currency' });
    const words = input.words?.trim().slice(0, 1000);
    if (!words) throw refused('FIELD_REQUIRED', said('refuse.report.sayWhatHappened'), { field: 'words' });
    // 2026-12-12 (W3) — its file, read and checked before anything is kept: a file that is not one refuses the whole report.
    const decoded = input.dataUrl ? decodeDocument(input.dataUrl, MAX_DOCUMENT_BYTES) : undefined;
    const report: PaymentReport = {
      reportId: `rep_${randomBytes(8).toString('hex')}`,
      fileKind: input.fileKind,
      fileId: input.fileId,
      fileCode: file.code,
      country: file.country,
      reporterEntityId: by.entityId,
      reporterSide: side,
      about: input.about,
      ...(input.about === 'other_party' ? { aboutEntityId: other } : {}),
      askedOn: askedOn!,
      ...(input.amount != null ? { amount: Math.round(input.amount * 100) / 100, currency } : {}),
      ...(input.paid != null ? { paid: input.paid } : {}),
      ...(decoded
        ? {
            evidence: {
              fileName: (input.fileName?.trim() || `report-${file.code}`).slice(0, 120),
              contentType: decoded.contentType,
              size: decoded.bytes.length,
              fingerprint: createHash('sha256').update(decoded.bytes).digest('hex'),
            },
          }
        : {}),
      words,
      madeAt: new Date(now).toISOString(),
      madeBy: by.name.trim().slice(0, 120),
    };
    if (decoded) this.files.set(report.reportId, decoded.bytes.toString('base64'));
    this.reports.set(report.reportId, report);
    if (report.aboutEntityId) {
      this.ring(report.aboutEntityId, file, noticeOf(said('clearingReport.made.title', { code: file.code }), said('clearingReport.made.body', { name: this.nameOf(by.entityId), code: file.code })), `${report.reportId}:made`);
    }
    return report;
  }

  /** The other party's answer: once, by the company it is about, while it stands. */
  answer(reportId: string, input: { words: string; reference?: string }, by: ReportHand, now = Date.now()): PaymentReport {
    const r = this.reports.get(reportId);
    if (!r || (r.reporterEntityId !== by.entityId && r.aboutEntityId !== by.entityId)) throw refused('NOT_FOUND', said('refuse.report.noSuchReport'));
    if (r.aboutEntityId !== by.entityId) throw refused('FORBIDDEN', said('refuse.report.onlyTheOneItIsAbout'));
    if (r.withdrawnAt) throw refused('INVALID_STATE', said('refuse.report.takenBack'));
    if (r.answer) throw refused('CONFLICT', said('refuse.report.answeredAlready'));
    const words = input.words?.trim().slice(0, 1000);
    if (!words) throw refused('FIELD_REQUIRED', said('refuse.report.sayYourAnswer'), { field: 'words' });
    const reference = input.reference?.trim().slice(0, 80);
    r.answer = { words, ...(reference ? { reference } : {}), at: new Date(now).toISOString(), by: by.name.trim().slice(0, 120) };
    this.reports.set(r.reportId, r);
    const file = this.fileOf(r.fileKind, r.fileId);
    if (file) this.ring(r.reporterEntityId, file, noticeOf(said('clearingReport.answered.title', { code: r.fileCode }), said('clearingReport.answered.body', { name: this.nameOf(by.entityId), code: r.fileCode })), `${r.reportId}:answered`);
    return r;
  }

  /** Taken back by the company that made it. It stays on record as taken back; nothing waits on it any more. */
  withdraw(reportId: string, by: ReportHand, now = Date.now()): PaymentReport {
    const r = this.reports.get(reportId);
    if (!r || (r.reporterEntityId !== by.entityId && r.aboutEntityId !== by.entityId)) throw refused('NOT_FOUND', said('refuse.report.noSuchReport'));
    if (r.reporterEntityId !== by.entityId) throw refused('FORBIDDEN', said('refuse.report.onlyTheOneWhoMadeIt'));
    if (r.withdrawnAt) throw refused('CONFLICT', said('refuse.report.takenBack'));
    Object.assign(r, { withdrawnAt: new Date(now).toISOString(), withdrawnBy: by.name.trim().slice(0, 120) });
    this.reports.set(r.reportId, r);
    return r;
  }

  /** A note staff keep of what they did with it. Staff read these alone. */
  note(reportId: string, words: string, by: { name: string }, now = Date.now()): PaymentReport {
    const r = this.reports.get(reportId);
    if (!r) throw refused('NOT_FOUND', said('refuse.report.noSuchReport'));
    const text = words?.trim().slice(0, 1000);
    if (!text) throw refused('FIELD_REQUIRED', said('refuse.report.sayWhatHappened'), { field: 'words' });
    r.notes = [...(r.notes ?? []), { words: text, at: new Date(now).toISOString(), by: by.name.trim().slice(0, 120) }];
    this.reports.set(r.reportId, r);
    return r;
  }

  /** What a company reads: the reports it made, and those about it — on one file, or all of them. Newest first. */
  viewsFor(entityId: string, file?: { fileKind?: string; fileId?: string }): PaymentReportView[] {
    return [...this.reports.values()]
      .filter((r) => r.reporterEntityId === entityId || r.aboutEntityId === entityId)
      .filter((r) => !file?.fileId || (r.fileId === file.fileId && (!file.fileKind || r.fileKind === file.fileKind)))
      .sort((a, b) => b.madeAt.localeCompare(a.madeAt))
      .map((r) => viewOf(r, entityId));
  }

  /** One, as a company reads it. */
  viewOf(r: PaymentReport, entityId: string): PaymentReportView {
    return viewOf(r, entityId);
  }

  /** Staff's queue: every report with the two companies' names, those waiting on staff first, then the newest. */
  staffList(): PaymentReportStaffRow[] {
    return [...this.reports.values()]
      .map((r) => ({ ...r, reporterName: this.nameOf(r.reporterEntityId), ...(r.aboutEntityId ? { aboutName: this.nameOf(r.aboutEntityId) } : {}), open: isOpen(r) }))
      .sort((a, b) => Number(b.open) - Number(a.open) || b.madeAt.localeCompare(a.madeAt));
  }

  /** What the staff notices sweep reads: a report nobody on staff has noted yet, and not taken back. */
  staffWaiting(): Array<{ reportId: string; country: string }> {
    return [...this.reports.values()].filter((r) => !r.withdrawnAt && !r.notes?.length).map((r) => ({ reportId: r.reportId, country: r.country }));
  }

  /** The country a report's staff work in: the one the goods are cleared in. Null where there is no such report. */
  /** 2026-12-12 (W3) — the report's file: to the company that made it, or to staff (`byStaff`); NOT_FOUND to anybody else. */
  evidenceOf(reportId: string, entityId: string | undefined, byStaff: boolean): { bytes: Buffer; contentType: string; fileName: string; fingerprint: string } {
    const r = this.reports.get(reportId);
    const raw = this.files.get(reportId);
    if (!r || !evidenceReader(r, entityId, byStaff)) throw refused('NOT_FOUND', said('refuse.report.noSuchReport'));
    if (!r.evidence || !raw) throw refused('NOT_FOUND', said('refuse.report.noFile'));
    return { bytes: Buffer.from(raw, 'base64'), contentType: r.evidence.contentType, fileName: r.evidence.fileName, fingerprint: r.evidence.fingerprint };
  }

  countriesOf(reportId: string): string[] | null {
    const r = this.reports.get(reportId);
    return r ? [r.country] : null;
  }

  private fileOf(kind: ReportFileKind, id: string): ReportFile | undefined {
    if (kind === 'freight') return this.freight?.reportFileOf(id);
    return kind === 'import' ? this.imports?.reportFileOf(id) : this.exports?.reportFileOf(id);
  }

  private nameOf(entityId: string): string {
    return this.entities.find(entityId)?.name ?? entityId;
  }

  private ring(toEntityId: string, file: ReportFile, told: ReturnType<typeof noticeOf>, act: string): void {
    const did = this.entities.find(toEntityId)?.did;
    if (!did) return;
    void this.notifications?.notify(did, { kind: 'freight_problem', ...told, link: file.link, tag: `report:${act}` }).catch(() => undefined);
  }
}

function sideOf(file: ReportFile, entityId: string): ReportSide | undefined {
  if (entityId === file.traderEntityId) return 'trader';
  if (file.agentEntityId && entityId === file.agentEntityId) return 'agent';
  return undefined;
}

/** 2026-12-12 (W3) — a report's file, for the company that made it, or (`byStaff`) staff of its country. Never the company it is about. */
export function evidenceReader(r: PaymentReport, entityId: string | undefined, byStaff: boolean): boolean {
  return byStaff || (entityId != null && r.reporterEntityId === entityId);
}

/** Waiting on staff: not taken back, not answered, and no note kept of it yet. */
function isOpen(r: PaymentReport): boolean {
  return !r.withdrawnAt && !r.notes?.length;
}

function viewOf(r: PaymentReport, entityId: string): PaymentReportView {
  const mine = r.reporterEntityId === entityId;
  return {
    reportId: r.reportId,
    fileKind: r.fileKind,
    fileId: r.fileId,
    fileCode: r.fileCode,
    about: r.about,
    reporterSide: r.reporterSide,
    askedOn: r.askedOn,
    ...(r.amount != null ? { amount: r.amount, currency: r.currency } : {}),
    ...(r.paid != null ? { paid: r.paid } : {}),
    words: r.words,
    madeAt: r.madeAt,
    ...(mine ? { madeBy: r.madeBy } : {}),
    ...(mine && r.evidence ? { evidence: r.evidence } : {}),
    ...(r.answer ? { answer: r.answer } : {}),
    ...(r.withdrawnAt ? { withdrawnAt: r.withdrawnAt } : {}),
    mine,
    answerable: !mine && r.aboutEntityId === entityId && !r.answer && !r.withdrawnAt,
  };
}
