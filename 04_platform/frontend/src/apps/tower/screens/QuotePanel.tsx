import { Abbreviated } from '../../../shared/ui/Abbr';
import { useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { paperForUpload } from '../../../shared/media';
import { uploadFailureSentence, refusalSentence } from '../../../shared/ui/ErrorNote';
import { refusalWords, uploadHint } from '../../../shared/upload';
import { isDisbursement, lineSplit, quoteFigure, quoteWho, receiptDiffers, saysNoReceipt, type QuoteLineView, type QuoteView } from '../../../shared/quote';
import { ctag } from '../../../shared/ui/ctag';
import type { MessageKey } from '../../../shared/i18n';
import { ConsoleFold } from '../ConsoleFold';
import { tabAtTheTap } from '../../../shared/openPage';
import type { SbgError } from '../../../lib/sbg';

type Api = {
  attachProforma: (quoteId: string, body: { dataUrl: string; fileName?: string }) => Promise<{ data?: unknown; error?: SbgError | null }>;
  proformaFile: (quoteId: string) => Promise<{ data?: unknown; error?: unknown }>;
  setQuoteStatus: (quoteId: string, body: { status: 'open' | 'paid'; reference?: string }) => Promise<{ data?: unknown; error?: SbgError | null }>;
  attachReceipt: (quoteId: string, lineId: string, body: { reference?: string; dataUrl?: string; fileName?: string; amount?: number }) => Promise<{ data?: unknown; error?: SbgError | null }>;
  receiptFile: (quoteId: string, lineId: string) => Promise<{ data?: unknown; error?: unknown }>;
};

/**
 * ONE QUOTATION, in full — the figure, who asked whom, the proforma, and open or paid as a party confirms it.
 *
 * The user, 2026-10-04: "we do handle quotations for anyone ... the user needs to confirm open/paid. That keeps all vital
 * information in one place." Shown wherever a price lives: an agent's fee on an import, a carrier's price on a
 * business's load or booking. Nothing here moves money; "paid" is somebody saying so, and the panel says who.
 *
 * `canChange` is whether this reader is a party who may act (a viewer and network staff read only). The server holds
 * the same rule; this only stops offering what would be refused.
 */
export function QuotePanel({ quote, api, canChange, onChanged }: { quote: QuoteView; api: Api | null; canChange: boolean; onChanged: () => void | Promise<void> }) {
  const t = useT();
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 2026-12-11 (part 5) — the line whose receipt is being given, its number, and the file chosen for it.
  const [receiptFor, setReceiptFor] = useState<string | null>(null);
  const [receiptRef, setReceiptRef] = useState('');
  const [receiptFile, setReceiptFile] = useState<{ dataUrl: string; fileName: string } | null>(null);
  // 2026-12-11 (R2) — the amount printed on the receipt, optional.
  const [receiptAmount, setReceiptAmount] = useState('');

  const act = async (fn: () => Promise<{ error?: SbgError | null }>) => {
    setBusy(true);
    setError(null);
    const r = await fn();
    setBusy(false);
    if (r.error) {
      setError(refusalWords(r.error) ?? (refusalSentence(r.error)));
      return false;
    }
    setReference('');
    await onChanged();
    return true;
  };

  /*
   * THE PROFORMA, CHECKED HERE FIRST (2026-11-02, the owner: "if we put a filesize limit, it needs to show or tell"): a PDF
   * over the most is refused before it is sent, with its size and the most; a photo of it is made smaller to fit. It used to
   * be read raw, and a read that failed said nothing at all.
   */
  const attach = async (file: File) => {
    if (!api) return;
    setError(null);
    let dataUrl: string;
    try {
      dataUrl = await paperForUpload(file);
    } catch (e) {
      return setError(uploadFailureSentence(e));
    }
    await act(() => api.attachProforma(quote.quoteId, { dataUrl, fileName: file.name }));
  };

  /** A receipt's file, checked here first like the proforma's; kept until "Keep the receipt" sends it with its number. */
  const pickReceipt = async (file: File) => {
    setError(null);
    try {
      setReceiptFile({ dataUrl: await paperForUpload(file), fileName: file.name });
    } catch (e) {
      setError(uploadFailureSentence(e));
    }
  };

  const keepReceipt = async (lineId: string) => {
    if (!api) return;
    const amount = Number(receiptAmount) > 0 ? Math.round(Number(receiptAmount) * 100) / 100 : undefined;
    const ok = await act(() => api.attachReceipt(quote.quoteId, lineId, { ...(receiptRef.trim() ? { reference: receiptRef.trim() } : {}), ...(receiptFile ?? {}), ...(amount != null ? { amount } : {}) }));
    if (ok) {
      setReceiptFor(null);
      setReceiptRef('');
      setReceiptFile(null);
      setReceiptAmount('');
    }
  };

  const openReceipt = async (lineId: string) => {
    if (!api) return;
    const tab = tabAtTheTap();
    try {
      const r = await api.receiptFile(quote.quoteId, lineId);
      if (r.error || !r.data) return setError(t('quote.proformaGone'));
      tab.show(r.data as Blob);
    } finally {
      tab.cancel();
    }
  };

  /** One line: what it is, its amount, and — for a cost paid out — its receipt, or "No receipt" said beside it (D5). */
  const lineRow = (l: QuoteLineView) => (
    <div class="crow" key={l.lineId}>
      <span class="crow__body">
        <span class="crow__top">
          <span class="crow__name">{l.label ? `${t(`quote.kind.${l.kind}` as MessageKey)}: ${l.label}` : t(`quote.kind.${l.kind}` as MessageKey)}</span>
          <b>{quoteFigure({ amount: l.amount, currency: quote.currency })}</b>
          {saysNoReceipt(quote, l) ? <span class={ctag('warn')}>{t('quote.lines.noReceipt')}</span> : null}
          {l.receipt ? <span class={ctag('ok')}>{t('quote.lines.receiptGiven')}</span> : null}
          {receiptDiffers(l) != null ? <span class={ctag('warn')}>{t('quote.lines.receiptSays', { amount: quoteFigure({ amount: receiptDiffers(l)!, currency: quote.currency }) })}</span> : null}
        </span>
        {l.receipt ? (
          <span class="crow__sub">
            {l.receipt.reference ? t('quote.lines.receiptRef', { ref: l.receipt.reference }) : ''}
            {l.receipt.fileName ? (
              <>
                {' '}
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void openReceipt(l.lineId)}>
                  {l.receipt.fileName}
                </button>
              </>
            ) : null}
            <span class="chint"> {t('quote.proformaBy', { who: quoteWho(l.receipt.addedBy, l.receipt.addedByStaff, t), when: l.receipt.addedAt.slice(0, 10) })}</span>
          </span>
        ) : null}
        {canChange && isDisbursement(l.kind) && receiptFor !== l.lineId ? (
          <span>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => { setReceiptFor(l.lineId); setReceiptRef(''); setReceiptFile(null); setReceiptAmount(''); }}>
              {t(l.receipt ? 'quote.lines.changeReceipt' : 'quote.lines.addReceipt')}
            </button>
          </span>
        ) : null}
        {canChange && receiptFor === l.lineId ? (
          <span class="twr-panelend">
            <input class="cinput cinput--sm" maxLength={80} placeholder={t('quote.lines.receiptNumber')} value={receiptRef} onInput={(e) => setReceiptRef((e.target as HTMLInputElement).value)} />
            <input class="cinput cinput--sm" type="number" min={0} step="0.01" aria-label={t('quote.lines.receiptAmount')} placeholder={t('quote.lines.receiptAmount')} value={receiptAmount} onInput={(e) => setReceiptAmount((e.target as HTMLInputElement).value)} />
            <label class="cbtn cbtn--ghost cbtn--sm twr-quote__file">
              {receiptFile ? receiptFile.fileName : t('quote.lines.receiptFile')}
              <input
                type="file"
                data-upload="document"
                accept="application/pdf,image/png,image/jpeg,image/webp,image/heic,image/heif"
                disabled={busy}
                onChange={(e) => {
                  const file = (e.target as HTMLInputElement).files?.[0];
                  if (file) void pickReceipt(file);
                  (e.target as HTMLInputElement).value = '';
                }}
              />
            </label>
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || !api || (!receiptRef.trim() && !receiptFile && !(l.receipt && Number(receiptAmount) > 0))} onClick={() => void keepReceipt(l.lineId)}>
              {t('quote.lines.saveReceipt')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setReceiptFor(null)}>
              {t('quote.lines.cancel')}
            </button>
          </span>
        ) : null}
      </span>
    </div>
  );

  const open = async () => {
    if (!api) return;
    const tab = tabAtTheTap();
    try {
      const r = await api.proformaFile(quote.quoteId);
      if (r.error || !r.data) return setError(t('quote.proformaGone'));
      tab.show(r.data as Blob);
    } finally {
      tab.cancel();
    }
  };

  return (
    <div class="twr-quote">
      <dl class="cons__facts">
        <div class="cons__fact">
          <dt class="cons__factk">{t('quote.figure')}</dt>
          <dd class="cons__factv">
            <b>{quoteFigure(quote)}</b>
            {quote.reference ? <span class="chint"> · {t('quote.theirRef', { ref: quote.reference })}</span> : null}
          </dd>
        </div>
        {quote.lines?.length ? (
          <div class="cons__fact">
            <dt class="cons__factk">{t('quote.lines.title')}</dt>
            <dd class="cons__factv">
              <span class="chint">{t('quote.lines.split', { fee: quoteFigure({ amount: lineSplit(quote.lines).fee, currency: quote.currency }), out: quoteFigure({ amount: lineSplit(quote.lines).out, currency: quote.currency }) })}</span>
              <div class="crows">{quote.lines.map(lineRow)}</div>
              {canChange && quote.lines.some((l) => isDisbursement(l.kind)) ? <span class="chint">{uploadHint('document')}</span> : null}
            </dd>
          </div>
        ) : null}
        <div class="cons__fact">
          <dt class="cons__factk">{t('quote.between')}</dt>
          <dd class="cons__factv">{t('quote.fromTo', { from: quote.issuer.name, to: quote.payer.name })}</dd>
        </div>
        {quote.note ? (
          <div class="cons__fact">
            <dt class="cons__factk">{t('quote.note')}</dt>
            <dd class="cons__factv">{quote.note}</dd>
          </div>
        ) : null}
        <div class="cons__fact">
          <dt class="cons__factk">{t('quote.proforma')}</dt>
          <dd class="cons__factv">
            {quote.proforma ? (
              <>
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void open()}>
                  {quote.proforma.fileName}
                </button>
                <span class="chint"> {t('quote.proformaBy', { who: quoteWho(quote.proforma.addedBy, quote.proforma.addedByStaff, t), when: quote.proforma.addedAt.slice(0, 10) })}</span>
              </>
            ) : (
              <span class="chint">{t('quote.noProforma')}</span>
            )}
            {canChange ? (
              <label class="cbtn cbtn--ghost cbtn--sm twr-quote__file">
                {quote.proforma ? t('quote.replaceProforma') : t('quote.addProforma')}
                <input
                  type="file"
                  data-upload="document"
                  accept="application/pdf,image/png,image/jpeg,image/webp,image/heic,image/heif"
                  disabled={busy}
                  onChange={(e) => {
                    const file = (e.target as HTMLInputElement).files?.[0];
                    if (file) void attach(file);
                    (e.target as HTMLInputElement).value = '';
                  }}
                />
              </label>
            ) : null}
            {canChange ? <span class="chint">{uploadHint('document')}</span> : null}
          </dd>
        </div>
        <div class="cons__fact">
          <dt class="cons__factk">{t('quote.status')}</dt>
          <dd class="cons__factv">
            {quote.status === 'paid' ? (
              <span class="ctag ctag--ok">{t('quote.paidBy', { who: quoteWho(quote.paidBy, quote.paidByStaff, t) || '—', when: (quote.paidAt ?? '').slice(0, 10) })}</span>
            ) : (
              <span class="ctag ctag--warn">{t('quote.open')}</span>
            )}
            {quote.paidReference ? <span class="chint"> · {t('quote.paidRef', { ref: quote.paidReference })}</span> : null}
          </dd>
        </div>
      </dl>

      {canChange ? (
        quote.status === 'open' ? (
          <div class="twr-panelend">
            <input class="cinput" value={reference} placeholder={t('quote.paidRefPlaceholder')} onInput={(e) => setReference((e.target as HTMLInputElement).value)} />
            <button type="button" class="cbtn cbtn--primary" disabled={busy || !api} onClick={() => void act(() => api!.setQuoteStatus(quote.quoteId, { status: 'paid', ...(reference.trim() ? { reference: reference.trim() } : {}) }))}>
              {t('quote.markPaid')}
            </button>
          </div>
        ) : (
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--ghost" disabled={busy || !api} onClick={() => void act(() => api!.setQuoteStatus(quote.quoteId, { status: 'open' }))}>
              {t('quote.markOpen')}
            </button>
          </div>
        )
      ) : null}
      <p class="chint">{t('quote.ours')}</p>
      {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}

      <ConsoleFold title={t('quote.historyTitle')} hint={t('quote.historyCount', { n: quote.history.length })}>
        <ul class="twr-checklist">
          {[...quote.history].reverse().map((h, i) => (
            <li key={`${h.at}-${i}`}>
              {t(`quote.event.${h.what}` as never, { who: quoteWho(h.by, h.byStaff, t) })}
              {h.note ? ` — ${h.note}` : ''}
              <span class="chint"> {h.at.slice(0, 16).replace('T', ' ')}</span>
            </li>
          ))}
        </ul>
      </ConsoleFold>
    </div>
  );
}
