import { useCallback, useEffect, useState } from 'preact/hooks';
import { readerLocale, useT } from '../../../shared/i18n';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence, uploadFailureSentence } from '../../../shared/ui/ErrorNote';
import { paperForUpload } from '../../../shared/media';
import { uploadHint } from '../../../shared/upload';
import { PaperSheet, paperOfBlob, usePaper } from '../../../shared/ui';
import { ConsolePick } from '../../tower/ConsolePick';
import { CurrencySelect } from '../../tower/screens/CurrencySelect';
import type { ClearingApi, NewPaymentReport, PaymentReportView, ReportFileKind } from '../clearing';

/*
 * 2026-12-11 — "I WAS ASKED FOR A PAYMENT WITH NO RECEIPT" (the clearing-agent plan, part 6; D6). Either party to a clearance
 * file — the trader or its agent — reports it here, on the file. Staff of the country the goods are cleared in read it; where it
 * is about the other party, that party is told and answers ONCE, beside it (both sides heard). It is never public, it never
 * changes the file, the quotation or anybody's standing, and the one who made it may take it back. Said before the form,
 * because a reader who thinks it is a complaints box or a rating will use it as one.
 *
 * 2026-12-12 (W3) — a file may go with it: a photo of a message, a note of the demand. Only the company that made the report
 * and staff of the country open it; the party it is about reads the words, never the file.
 */

export const REPORT_ABOUT = ['other_party', 'official', 'someone_else'] as const;
type About = (typeof REPORT_ABOUT)[number];
type Result<T> = Promise<{ data?: T; error?: unknown }>;

/** Today, as YYYY-MM-DD in the reader's own day: what the date box opens on. */
export function todayIso(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** What the form sends: the amount and currency only when both are given, the words trimmed. Undefined while it cannot be sent. */
export function reportBody(fileKind: ReportFileKind, fileId: string, f: ReportForm): NewPaymentReport | undefined {
  const words = f.words.trim();
  if (!words || !/^\d{4}-\d{2}-\d{2}$/.test(f.askedOn)) return undefined;
  const amount = Number(f.amount.replace(',', '.'));
  const hasAmount = f.amount.trim() !== '' && Number.isFinite(amount) && amount > 0;
  if (f.amount.trim() !== '' && !hasAmount) return undefined;
  if (hasAmount && !f.currency) return undefined;
  return {
    fileKind,
    fileId,
    about: f.about,
    askedOn: f.askedOn,
    words,
    ...(hasAmount ? { amount: Math.round(amount * 100) / 100, currency: f.currency } : {}),
    ...(f.paid === '' ? {} : { paid: f.paid === 'yes' }),
  };
}

/** 2026-12-12 (W3) — the report as sent: its file beside it where one was picked, nothing of a file where none was. */
export function reportToSend(body: NewPaymentReport, file: { dataUrl: string; fileName: string } | null): NewPaymentReport {
  return file ? { ...body, dataUrl: file.dataUrl, fileName: file.fileName } : body;
}

export interface ReportForm {
  about: About;
  askedOn: string;
  amount: string;
  currency: string;
  paid: '' | 'yes' | 'no';
  words: string;
}

const blank = (otherParty: boolean, currency = ''): ReportForm => ({ about: otherParty ? 'other_party' : 'official', askedOn: todayIso(), amount: '', currency, paid: '', words: '' });

export interface PaymentReportsProps {
  clearing: ClearingApi;
  /** For the currency list. */
  api: unknown;
  fileKind: ReportFileKind;
  fileId: string;
  /** A party to the file, signed in as its company. Others never see this part. */
  canReport: boolean;
  /** The file has a second party (an agent appointed, or the trader for the agent): "the other party" may be chosen. */
  otherParty: boolean;
  /** The file's own currency, offered first. */
  currency?: string;
}

export function PaymentReports(p: PaymentReportsProps) {
  const t = useT();
  const [items, setItems] = useState<PaymentReportView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<ReportForm>(() => blank(p.otherParty, p.currency));
  const [answers, setAnswers] = useState<Record<string, { words: string; reference: string }>>({});
  const [file, setFile] = useState<{ dataUrl: string; fileName: string } | null>(null);
  // The file opens in the slide-up, as every paper in the app does (the owner: "the print function in slide up").
  const paperSheet = usePaper();

  const read = useCallback(async () => {
    const r = await p.clearing.reports(p.fileKind, p.fileId);
    if (r.error) return setError(refusalSentence(r.error));
    setItems(r.data?.items ?? []);
  }, [p.clearing, p.fileKind, p.fileId]);
  useEffect(() => {
    void read();
  }, [read]);

  const act = async (write: () => Result<unknown>, after?: () => void) => {
    setBusy(true);
    setError(null);
    const r = await write();
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error as never));
    after?.();
    await read();
  };

  /** The file, checked here before it is kept for sending: a photo made smaller to fit, anything else refused with why. */
  const pickFile = async (picked: File) => {
    setError(null);
    try {
      setFile({ dataUrl: await paperForUpload(picked), fileName: picked.name });
    } catch (e) {
      setError(uploadFailureSentence(e));
    }
  };

  const openFile = (reportId: string, name: string) =>
    paperSheet.show(name, async () => {
      const r = await p.clearing.reportFile(reportId);
      if (r.error || !r.data) return { error: t('business.report.fileGone') };
      return { paper: await paperOfBlob(r.data) };
    });

  if (!p.canReport) return null;
  const body = reportBody(p.fileKind, p.fileId, form);
  const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString(readerLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
  const money = (r: PaymentReportView) => (r.amount ? `${r.currency ?? ''} ${r.amount.toLocaleString(readerLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`.trim() : null);

  return (
    <>
      <p class="cons__lede">{t('business.report.lede')}</p>
      {error ? (
        <p class="cerr">
          <Abbreviated text={error} />
        </p>
      ) : null}

      {items && items.length ? (
        <ul class="twr-checklist">
          {items.map((r) => (
            <li key={r.reportId}>
              <b>{t(r.mine ? 'business.report.ours' : 'business.report.aboutUs')}</b> · <span class="chint">{t('business.report.askedOn', { date: day(r.askedOn) })}</span>
              {r.withdrawnAt ? <span class={ctag('quiet')}>{t('business.report.withdrawn')}</span> : null}
              <div class="chint">
                {t(`business.report.about.${r.about}` as never)}
                {money(r) ? ` · ${money(r)}` : ''}
                {r.paid === undefined ? '' : ` · ${t(r.paid ? 'business.report.paidYes' : 'business.report.paidNo')}`}
                {r.mine && r.madeBy ? ` · ${r.madeBy}` : ''}
              </div>
              <div>“{r.words}”</div>
              {r.mine && r.evidence ? (
                <div class="twr-panelend">
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => openFile(r.reportId, r.evidence!.fileName)}>
                    {t('business.report.openFile', { name: r.evidence.fileName })}
                  </button>
                </div>
              ) : null}
              {r.answer ? (
                <div class="chint">
                  {t('business.report.theAnswer')} — “{r.answer.words}”{r.answer.reference ? ` · ${t('business.report.reference', { reference: r.answer.reference })}` : ''}
                </div>
              ) : null}
              {r.answerable ? (
                <div class="twr-panelend">
                  <input
                    class="cinput cinput--sm"
                    placeholder={t('business.report.f.answer')}
                    aria-label={t('business.report.f.answer')}
                    value={answers[r.reportId]?.words ?? ''}
                    onInput={(e) => setAnswers({ ...answers, [r.reportId]: { reference: answers[r.reportId]?.reference ?? '', words: e.currentTarget.value } })}
                  />
                  <input
                    class="cinput cinput--sm"
                    placeholder={t('business.report.f.reference')}
                    aria-label={t('business.report.f.reference')}
                    value={answers[r.reportId]?.reference ?? ''}
                    onInput={(e) => setAnswers({ ...answers, [r.reportId]: { words: answers[r.reportId]?.words ?? '', reference: e.currentTarget.value } })}
                  />
                  <button
                    type="button"
                    class="cbtn cbtn--ghost cbtn--sm"
                    disabled={busy || !answers[r.reportId]?.words?.trim()}
                    onClick={() =>
                      void act(
                        () => p.clearing.answerReport(r.reportId, { words: answers[r.reportId].words.trim(), ...(answers[r.reportId].reference.trim() ? { reference: answers[r.reportId].reference.trim() } : {}) }),
                        () => setAnswers({ ...answers, [r.reportId]: { words: '', reference: '' } }),
                      )
                    }
                  >
                    {t('business.report.answer')}
                  </button>
                </div>
              ) : null}
              {r.mine && !r.withdrawnAt ? (
                <div class="twr-panelend">
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => void act(() => p.clearing.withdrawReport(r.reportId))}>
                    {t('business.report.withdraw')}
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : items ? (
        <p class="cons__empty">{t('business.report.none')}</p>
      ) : null}

      {open ? (
        <div class="cfield">
          <ConsolePick
            label={t('business.report.f.about')}
            value={form.about}
            onChange={(v) => setForm({ ...form, about: v as About })}
            options={REPORT_ABOUT.filter((a) => a !== 'other_party' || p.otherParty).map((a) => ({ value: a, label: t(`business.report.about.${a}` as never) }))}
          />
          <label class="cfield">
            <span class="cfield__label">{t('business.report.f.askedOn')}</span>
            <input class="cinput" type="date" max={todayIso()} value={form.askedOn} onInput={(e) => setForm({ ...form, askedOn: e.currentTarget.value })} />
          </label>
          <label class="cfield">
            <span class="cfield__label">{t('business.report.f.amount')}</span>
            <input class="cinput" inputMode="decimal" value={form.amount} onInput={(e) => setForm({ ...form, amount: e.currentTarget.value })} />
          </label>
          {form.amount.trim() ? <CurrencySelect api={p.api as never} label={t('business.report.f.currency')} value={form.currency} onChange={(c) => setForm({ ...form, currency: c })} also={p.currency ? [p.currency] : []} /> : null}
          <ConsolePick
            label={t('business.report.f.paid')}
            value={form.paid}
            onChange={(v) => setForm({ ...form, paid: v as ReportForm['paid'] })}
            options={[
              { value: '', label: t('business.report.paidUnsaid') },
              { value: 'no', label: t('business.report.paidNo') },
              { value: 'yes', label: t('business.report.paidYes') },
            ]}
          />
          <label class="cfield">
            <span class="cfield__label">{t('business.report.f.words')}</span>
            <textarea class="cinput" rows={3} maxLength={1000} value={form.words} onInput={(e) => setForm({ ...form, words: e.currentTarget.value })} />
          </label>
          <div class="twr-panelend">
            <label class="cbtn cbtn--ghost cbtn--sm twr-quote__file">
              {file ? file.fileName : t('business.report.f.file')}
              <input
                type="file"
                data-upload="document"
                accept="application/pdf,image/png,image/jpeg,image/webp,image/heic,image/heif"
                disabled={busy}
                onChange={(e) => {
                  const picked = (e.target as HTMLInputElement).files?.[0];
                  if (picked) void pickFile(picked);
                  (e.target as HTMLInputElement).value = '';
                }}
              />
            </label>
            {file ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setFile(null)}>
                {t('business.report.dropFile')}
              </button>
            ) : null}
          </div>
          <p class="chint">{uploadHint('document')}</p>
          <p class="chint">{t('business.report.fileNote')}</p>
          <div class="twr-panelend">
            <button
              type="button"
              class="cbtn cbtn--ghost"
              disabled={busy}
              onClick={() => {
                setFile(null);
                setOpen(false);
              }}
            >
              {t('business.report.cancel')}
            </button>
            <button
              type="button"
              class="cbtn cbtn--primary"
              disabled={busy || !body}
              onClick={() =>
                body &&
                void act(
                  () => p.clearing.makeReport(reportToSend(body, file)),
                  () => {
                    setForm(blank(p.otherParty, p.currency));
                    setFile(null);
                    setOpen(false);
                  },
                )
              }
            >
              {t('business.report.send')}
            </button>
          </div>
        </div>
      ) : (
        <div class="twr-panelend">
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setOpen(true)}>
            {t('business.report.open')}
          </button>
        </div>
      )}
      <PaperSheet state={paperSheet} look="console" />
    </>
  );
}
