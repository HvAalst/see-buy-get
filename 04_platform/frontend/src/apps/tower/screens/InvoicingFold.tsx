import { useEffect, useState } from 'preact/hooks';
import { narrow, type Result } from '../../../lib/sbg';
import { useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ConsoleFold } from '../ConsoleFold';

/** How a country's company sends its invoices, as the server says it (invoice-sender.ts on the server). */
export interface InvoicingView {
  applies: boolean;
  perSale?: boolean;
  sentAs?: string;
  tradingName?: string;
  legalName?: string;
  vatNumber?: string;
  address?: string;
  chargesTax: boolean;
  missing: Array<'vat_number' | 'address'>;
  waiting: number;
}

const MISSING: Record<InvoicingView['missing'][number], MessageKey> = { vat_number: 'tower.invoicing.missing.vat_number', address: 'tower.invoicing.missing.address' };

/** One line of state for the fold's row: how invoices go out, or what they wait for. */
export function invoicingHint(view: InvoicingView, t: Translate): string {
  if (view.missing.length) return t('tower.invoicing.waitFor', { what: view.missing.map((m) => t(MISSING[m])).join(', ') });
  return t('tower.invoicing.goesOutAs', { name: view.sentAs ?? '' });
}

/**
 * 2026-12-22 — WHO SENDS THIS COUNTRY'S INVOICES (the owner: "the VAT (BTW) number should be an input field per country. Same
 * for the trade name that sends the invoice"). On the company's own page: the name its invoices go out under and its VAT
 * number, each typed here and saved where it is kept: the trade name in the company's record, the VAT number with its tax
 * (the same number as Rates › Tax). Above them, whether invoices go out, or what a real one waits for and how many wait.
 */
export function InvoicingFold({
  entityId,
  load,
  saveVat,
  saveName,
  mayVat,
  mayName,
  busy,
}: {
  entityId: string;
  load: (entityId: string) => Promise<Result<unknown>>;
  saveVat: (number: string) => Promise<boolean>;
  saveName: (name: string) => Promise<boolean>;
  /** Whoever may set this company's tax: its VAT number goes with it. */
  mayVat: boolean;
  /** Whoever keeps the company's record: staff before it is switched on, the company itself after. */
  mayName: boolean;
  busy: string | null;
}) {
  const t = useT();
  const [view, setView] = useState<InvoicingView | null>(null);
  const [vat, setVat] = useState('');
  const [name, setName] = useState('');

  const read = async () => {
    const r = await load(entityId);
    const v = r.error || !r.data ? null : narrow<InvoicingView>(r.data);
    setView(v);
    setVat(v?.vatNumber ?? '');
    setName(v?.tradingName ?? '');
  };
  useEffect(() => {
    void read();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityId]);

  if (!view || !view.applies) return null;
  const after = (ok: boolean) => (ok ? read() : undefined);

  return (
    <ConsoleFold title={t('tower.invoicing.title')} hint={invoicingHint(view, t)} defaultOpen={view.missing.length > 0}>
      {view.missing.length ? (
        <p class="cerr">
          <Abbreviated text={invoicingHint(view, t) + (view.waiting ? ` ${t('tower.invoicing.waiting', { n: view.waiting })}` : '')} />
        </p>
      ) : (
        <p class="chint">
          <b>{invoicingHint(view, t)}</b>
          {view.legalName && view.legalName !== view.sentAs ? ` (${view.legalName})` : ''}
          {view.vatNumber ? ` · ${t('tower.invoicing.vat')}: ${view.vatNumber}` : ''}
        </p>
      )}
      {view.perSale ? <p class="chint">{t('tower.invoicing.perSale')}</p> : null}
      <label class="cfield">
        <span class="cfield__label">{t('tower.invoicing.vat')}</span>
        <input class="cinput" value={vat} disabled={!mayVat} autocomplete="off" spellcheck={false} onInput={(e) => setVat(e.currentTarget.value)} />
      </label>
      <p class="chint">
        <Abbreviated text={t(view.chargesTax ? 'tower.invoicing.vatHint' : 'tower.invoicing.vatHintNoTax')} />
      </p>
      {mayVat ? (
        <button type="button" class="cbtn cbtn--primary" disabled={busy !== null || vat.trim() === (view.vatNumber ?? '')} onClick={() => void saveVat(vat.trim()).then(after)}>
          {t('tower.invoicing.saveVat')}
        </button>
      ) : null}
      <label class="cfield">
        <span class="cfield__label">{t('tower.invoicing.tradeName')}</span>
        <input class="cinput" value={name} disabled={!mayName} onInput={(e) => setName(e.currentTarget.value)} />
      </label>
      <p class="chint">{t('tower.invoicing.tradeNameHint')}</p>
      {mayName ? (
        <button type="button" class="cbtn cbtn--primary" disabled={busy !== null || name.trim() === (view.tradingName ?? '')} onClick={() => void saveName(name.trim()).then(after)}>
          {t('tower.invoicing.saveName')}
        </button>
      ) : null}
      {!mayVat || !mayName ? <p class="chint">{t('tower.invoicing.notYours')}</p> : null}
    </ConsoleFold>
  );
}
