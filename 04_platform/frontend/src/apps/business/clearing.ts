import type { SbgClient, components, SbgError } from '../../lib/sbg';
import type { ClearingJobFileView, ClearingJobMine, ClearingWorkOffer, ClearingWorkRow, NewClearingJob } from './clearingJobs';

/*
 * 2026-11-19 — A CLEARING AGENT'S OWN SIDE (parcels across a border, step 4): the arrival countries it is named to clear in, its
 * owner's acceptance, and the parcels into those countries — coming from abroad, waiting for customs, held — with what customs
 * decided and when a held one is paid.
 */
export type ClearingView = components['schemas']['ClearingView'];
export type ClearingRow = ClearingView['rows'][number];
/** 2026-12-11 — the Clearing desk (the clearing-agent plan, part 1): every file this business clears, what waits on it first. */
export type DeskView = components['schemas']['DeskView'];
export type DeskRow = DeskView['rows'][number];

/** 2026-12-11 — the authorisation a trader gives its clearing agent (the clearing-agent plan, part 2). */
export type MandateView = components['schemas']['MandateView'];
export type MandateAsk = components['schemas']['MandateAsk'];
export type Authorise = components['schemas']['AuthoriseDto'];
/** 2026-12-12 — who clears a road load across a border, as its reader sees it (the clearing-agent plan, part 7). */
export type FreightClearingView = components['schemas']['FreightClearingView'];
export type FreightBorderRelease = components['schemas']['FreightBorderRelease'];

/** 2026-12-11 — a clearing agent's licence, checked against the authority's list (the clearing-agent plan, part 3). */
export type LicenceList = components['schemas']['ClearingLicenceList'];
export type LicenceView = LicenceList['items'][number];
export type LicenceAsked = LicenceList['asked'][number];

/** 2026-12-11 — a payment asked for without a receipt, reported privately (the clearing-agent plan, part 6). */
export type PaymentReportView = components['schemas']['PaymentReportView'];
export type NewPaymentReport = components['schemas']['NewPaymentReportDto'];
/** An import, an export, or (2026-12-12) one side of a road load at a border: `<freightId>:<side>`. */
export type ReportFileKind = NewPaymentReport['fileKind'];
/** 2026-12-12 — one side of a road load at a border, as the server sends it (part 7's W1, W2). */
export type FreightSide = FreightClearingView['sides'][number];
export type FreightFeeBody = components['schemas']['FreightFeeDto'];

type Result<T> = { data?: T; error?: SbgError | null };

export interface ClearingApi {
  view(): Promise<Result<ClearingView>>;
  desk(): Promise<Result<DeskView>>;
  accept(country: string): Promise<Result<ClearingView>>;
  customs(parcelId: string, body: { outcome: 'released' | 'held'; amount?: number; reference?: string }): Promise<Result<ClearingRow>>;
  paid(parcelId: string): Promise<Result<ClearingRow>>;
  mandates(): Promise<Result<{ items: MandateView[] }>>;
  mandateAsk(agentEntityId: string, country?: string): Promise<Result<MandateAsk>>;
  newMandate(body: Authorise & { agentEntityId: string }): Promise<Result<MandateView>>;
  cosignMandate(mandateId: string, signAs: string): Promise<Result<MandateView>>;
  acceptMandate(mandateId: string): Promise<Result<MandateView>>;
  endMandate(mandateId: string, reason?: string): Promise<Result<MandateView>>;
  licences(): Promise<Result<LicenceList>>;
  declareLicence(body: { country: string; number: string; validUntil?: string }): Promise<Result<LicenceView>>;
  reports(fileKind: ReportFileKind, fileId: string): Promise<Result<{ items: PaymentReportView[] }>>;
  makeReport(body: NewPaymentReport): Promise<Result<PaymentReportView>>;
  answerReport(reportId: string, body: { words: string; reference?: string }): Promise<Result<PaymentReportView>>;
  withdrawReport(reportId: string): Promise<Result<PaymentReportView>>;
  /** 2026-12-12 (W3) — a report's file, for the company that made the report alone. */
  reportFile(reportId: string): Promise<Result<Blob>>;
  /** 2026-12-28 — clearing put out for agents to offer on: one of the trader's own files, then what it does with it. */
  jobFile(fileKind: ReportFileKind, fileId: string): Promise<Result<ClearingJobFileView>>;
  putJob(body: NewClearingJob): Promise<Result<ClearingJobMine>>;
  withdrawJob(jobId: string): Promise<Result<ClearingJobMine>>;
  chooseOffer(jobId: string, body: { offerId: string; authorise?: Authorise }): Promise<Result<ClearingJobMine>>;
  /** And a clearing agent's side of it: the open work, its own fee said, and taken back. */
  work(): Promise<Result<{ items: ClearingWorkRow[] }>>;
  offerOnWork(jobId: string, body: ClearingWorkOffer): Promise<Result<ClearingWorkRow>>;
  takeOfferBack(jobId: string): Promise<Result<ClearingWorkRow>>;
}

export function clearingApi(sbg: SbgClient): ClearingApi {
  const call = <T>(fn: Parameters<SbgClient['request']>[0]) => sbg.request(fn) as unknown as Promise<Result<T>>;
  const id = (v: string) => encodeURIComponent(v);
  return {
    view: () => call((c) => c.GET('/v1/sbg/business/me/clearing' as never, {} as never) as never),
    desk: () => call((c) => c.GET('/v1/sbg/business/me/clearing/desk' as never, {} as never) as never),
    accept: (country) => call((c) => c.POST(`/v1/sbg/business/me/clearing/${id(country)}/accept` as never, {} as never) as never),
    customs: (parcelId, body) => call((c) => c.POST(`/v1/sbg/business/me/clearing/parcels/${id(parcelId)}/customs` as never, { body } as never) as never),
    paid: (parcelId) => call((c) => c.POST(`/v1/sbg/business/me/clearing/parcels/${id(parcelId)}/paid` as never, {} as never) as never),
    mandates: () => call((c) => c.GET('/v1/sbg/business/me/mandates' as never, {} as never) as never),
    mandateAsk: (agentEntityId, country) => call((c) => c.GET('/v1/sbg/business/me/mandates/ask' as never, { params: { query: { agentEntityId, ...(country ? { country } : {}) } } } as never) as never),
    newMandate: (body) => call((c) => c.POST('/v1/sbg/business/me/mandates' as never, { body } as never) as never),
    cosignMandate: (mandateId, signAs) => call((c) => c.POST(`/v1/sbg/business/me/mandates/${id(mandateId)}/sign` as never, { body: { signAs } } as never) as never),
    acceptMandate: (mandateId) => call((c) => c.POST(`/v1/sbg/business/me/mandates/${id(mandateId)}/accept` as never, {} as never) as never),
    endMandate: (mandateId, reason) => call((c) => c.POST(`/v1/sbg/business/me/mandates/${id(mandateId)}/end` as never, { body: reason ? { reason } : {} } as never) as never),
    licences: () => call((c) => c.GET('/v1/sbg/business/me/clearing-licences' as never, {} as never) as never),
    declareLicence: (body) => call((c) => c.POST('/v1/sbg/business/me/clearing-licences' as never, { body } as never) as never),
    reports: (fileKind, fileId) => call((c) => c.GET('/v1/sbg/business/me/clearing/reports' as never, { params: { query: { fileKind, fileId } } } as never) as never),
    makeReport: (body) => call((c) => c.POST('/v1/sbg/business/me/clearing/reports' as never, { body } as never) as never),
    answerReport: (reportId, body) => call((c) => c.POST(`/v1/sbg/business/me/clearing/reports/${id(reportId)}/answer` as never, { body } as never) as never),
    withdrawReport: (reportId) => call((c) => c.POST(`/v1/sbg/business/me/clearing/reports/${id(reportId)}/withdraw` as never, {} as never) as never),
    reportFile: (reportId) => call((c) => c.GET(`/v1/sbg/business/me/clearing/reports/${id(reportId)}/file` as never, { parseAs: 'blob' } as never) as never),
    jobFile: (fileKind, fileId) => call((c) => c.GET('/v1/sbg/business/me/clearing-jobs/file' as never, { params: { query: { fileKind, fileId } } } as never) as never),
    putJob: (body) => call((c) => c.POST('/v1/sbg/business/me/clearing-jobs' as never, { body } as never) as never),
    withdrawJob: (jobId) => call((c) => c.POST(`/v1/sbg/business/me/clearing-jobs/${id(jobId)}/withdraw` as never, {} as never) as never),
    chooseOffer: (jobId, body) => call((c) => c.POST(`/v1/sbg/business/me/clearing-jobs/${id(jobId)}/choose` as never, { body } as never) as never),
    work: () => call((c) => c.GET('/v1/sbg/business/me/clearing-work' as never, {} as never) as never),
    offerOnWork: (jobId, body) => call((c) => c.POST(`/v1/sbg/business/me/clearing-work/${id(jobId)}/offer` as never, { body } as never) as never),
    takeOfferBack: (jobId) => call((c) => c.POST(`/v1/sbg/business/me/clearing-work/${id(jobId)}/offer/withdraw` as never, {} as never) as never),
  };
}

/** The desk's rows by whose move it is, in the order the server gave them (the oldest first within each). */
export function deskGroups(rows: DeskRow[]): Array<{ waiting: DeskRow['waiting']; rows: DeskRow[] }> {
  return (['you', 'customs', 'them', 'done'] as const).map((waiting) => ({ waiting, rows: rows.filter((r) => r.waiting === waiting) })).filter((g) => g.rows.length > 0);
}

/** The rows by what is to be done with them. */
export function clearingGroups(rows: ClearingRow[]): { coming: ClearingRow[]; customs: ClearingRow[]; held: ClearingRow[]; givenUp: ClearingRow[] } {
  return { coming: rows.filter((r) => r.step === 'coming'), customs: rows.filter((r) => r.step === 'customs'), held: rows.filter((r) => r.step === 'held'), givenUp: rows.filter((r) => r.step === 'given_up') };
}

/**
 * What the appointment sends: the terms chosen, with only the one way of signing the record allows — a named signer, or the owner's
 * declaration where it names nobody. Undefined where an authorisation already covers it.
 */
export function authoriseBody(ask: MandateAsk, form: { representation: Authorise['representation'] | ''; signAs: string; declare: boolean; validUntil: string }): Authorise | undefined {
  if (ask.covering || !form.representation) return undefined;
  return {
    representation: form.representation,
    ...(form.validUntil ? { validUntil: form.validUntil } : {}),
    ...(ask.signers.length ? { signAs: form.signAs } : { declare: form.declare }),
  };
}

/** Whether the form can be sent: a representation, and the signer the record asks for or the declaration where it names nobody. */
export function authoriseReady(ask: MandateAsk, form: { representation: string; signAs: string; declare: boolean }, inline = true): boolean {
  if (ask.covering) return true;
  if (!ask.maySign || !form.representation) return false;
  return ask.signers.length ? signersFor(ask, inline).some((s) => s.name === form.signAs) : form.declare;
}

/** Who may sign here: with an appointment, only those who sign alone, since it cannot wait for a second person. */
export function signersFor(ask: MandateAsk, inline: boolean): MandateAsk['signers'] {
  return inline ? ask.signers.filter((s) => s.signing === 'alone') : ask.signers;
}
