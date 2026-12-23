import { useEffect, useState } from 'preact/hooks';
import { Button, Card, Icon } from './ui';
import { formatMoney, readerLocale, useT } from './i18n';
import { pageGot, PaperSheet, usePaper } from './ui/PaperSheet';

/** Whatever a persona's client answers: read here as the invoice list, or a page of HTML. */
type Answer = Promise<{ data?: unknown; error?: unknown }>;

/** One monthly invoice as the server lists it (store-invoice.ts on the server). */
export interface MonthlyInvoiceRow {
  invoiceId: string;
  number: string;
  test: boolean;
  month: string;
  issuedAt: string;
  currency: string;
  gross: number;
  tax: number;
  lines: number;
  seller: string;
}

export interface MonthlyInvoiceList {
  items: MonthlyInvoiceRow[];
  /** Kenya: KRA eTIMS invoices every sale on its own (the tax invoices card), so no monthly invoice is made. */
  perSale?: boolean;
}

/** The months a statement can be asked for, newest first: this one (so far), then the ones before it. */
export function monthsBack(now: Date, count: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

/** A month as the reader says it: "November 2026". */
export function monthSaid(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(readerLocale(), { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

const SHOWN = 6;
const MONTHS_FIRST = 3;
const MONTHS_ALL = 12;

/**
 * 2026-12-22 — A STORE'S AND A BUSINESS'S INVOICES AND STATEMENTS (the money audit, slice 4). One invoice a month, for what
 * it bought the month before, paid from its balance already; and the statement of any month, this one so far included: the
 * balance it began with, every movement and the balance it ended with. Each opens in the slide-up as it prints. Where
 * Kenya's eTIMS invoices every sale on its own, only the statements are here: the tax invoices card has the rest.
 */
export function MonthlyInvoices({ load, page, statement, look = 'app', now }: { load: () => Answer; page: (invoiceId: string) => Answer; statement: (month?: string) => Answer; look?: 'app' | 'console'; now?: Date }) {
  const t = useT();
  const [list, setList] = useState<MonthlyInvoiceList | null>(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  const [earlier, setEarlier] = useState(false);
  const paper = usePaper();

  const read = () => {
    setFailed(false);
    void load().then((r) => {
      const data = r.data as MonthlyInvoiceList | undefined;
      if (r.error || !data || !Array.isArray(data.items)) return setFailed(true);
      setList(data);
    });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(read, []);

  const months = monthsBack(now ?? new Date(), earlier ? MONTHS_ALL : MONTHS_FIRST);
  const openInvoice = (row: MonthlyInvoiceRow) => paper.show(t('invoices.titleOf', { number: row.number }), async () => pageGot(await page(row.invoiceId), t('invoices.gone')));
  const openStatement = (month: string, i: number) => paper.show(t('invoices.statementOf', { month: monthSaid(month) }), async () => pageGot(await statement(i === 0 ? undefined : month), t('invoices.gone')));
  const rows = list?.items ?? [];
  const shown = all ? rows : rows.slice(0, SHOWN);
  const lede = list?.perSale ? t('invoices.perSale') : rows.length ? t('invoices.lede') : t('invoices.noneYet');

  if (look === 'console') {
    return (
      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('invoices.title')}</span>
        </div>
        {failed ? (
          <p class="cons__empty">
            {t('common.listFailed')}{' '}
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={read}>
              {t('common.retry')}
            </button>
          </p>
        ) : !list ? (
          <p class="cons__empty">{t('invoices.loading')}</p>
        ) : (
          <>
            <p class="chint">{lede}</p>
            {shown.length ? (
              <div class="crows">
                {shown.map((row) => (
                  <button type="button" class="crow" key={row.invoiceId} onClick={() => openInvoice(row)}>
                    <span class="crow__body">
                      <span class="crow__top">
                        <span class="crow__name">{monthSaid(row.month)}</span>
                        <span class="ctag">{formatMoney(row.gross, row.currency)}</span>
                      </span>
                      <span class="crow__sub">{[row.test ? t('invoices.test') : '', row.number, row.seller].filter(Boolean).join(' · ')}</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
            {!all && rows.length > SHOWN ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setAll(true)}>
                {t('invoices.showAll', { n: rows.length })}
              </button>
            ) : null}
          </>
        )}
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('invoices.statements')}</span>
        </div>
        <p class="chint">{t('invoices.statementsLede')}</p>
        <div class="crows">
          {months.map((m, i) => (
            <button type="button" class="crow" key={m} onClick={() => openStatement(m, i)}>
              <span class="crow__body">
                <span class="crow__top">
                  <span class="crow__name">{monthSaid(m)}</span>
                </span>
                {i === 0 ? <span class="crow__sub">{t('invoices.soFar')}</span> : null}
              </span>
            </button>
          ))}
        </div>
        {!earlier ? (
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setEarlier(true)}>
            {t('invoices.earlier')}
          </button>
        ) : null}
        <PaperSheet state={paper} look="console" />
      </section>
    );
  }

  return (
    <Card title={t('invoices.title')} aside={rows.length ? <span class="row__count">{rows.length}</span> : undefined}>
      {failed ? (
        <div class="note note--warn" role="alert">
          <p class="note__t">{t('common.listFailed')}</p>
          <Button variant="link" icon="refresh" full={false} onClick={read}>
            {t('common.retry')}
          </Button>
        </div>
      ) : !list ? (
        <p class="hint">{t('invoices.loading')}</p>
      ) : (
        <>
          <p class="hint">{lede}</p>
          {shown.map((row) => (
            <button type="button" class="row" key={row.invoiceId} onClick={() => openInvoice(row)}>
              <span class="row__ic">
                <Icon name="printer" size={24} />
              </span>
              <span class="row__body">
                <span class="row__t">{monthSaid(row.month)}</span>
                <span class="row__s">{[row.test ? t('invoices.test') : '', row.number].filter(Boolean).join(' · ')}</span>
                <span class="row__meta">{row.seller}</span>
              </span>
              <span class="row__end">
                <b>{formatMoney(row.gross, row.currency)}</b>
              </span>
            </button>
          ))}
          {!all && rows.length > SHOWN ? (
            <Button variant="link" icon="chevronDown" full={false} onClick={() => setAll(true)}>
              {t('invoices.showAll', { n: rows.length })}
            </Button>
          ) : null}
        </>
      )}
      <p class="hint">{t('invoices.statementsLede')}</p>
      {months.map((m, i) => (
        <button type="button" class="row" key={m} onClick={() => openStatement(m, i)}>
          <span class="row__ic">
            <Icon name="wallet" size={24} />
          </span>
          <span class="row__body">
            <span class="row__t">{t('invoices.statementOf', { month: monthSaid(m) })}</span>
            {i === 0 ? <span class="row__s">{t('invoices.soFar')}</span> : null}
          </span>
        </button>
      ))}
      {!earlier ? (
        <Button variant="link" icon="clock" full={false} onClick={() => setEarlier(true)}>
          {t('invoices.earlier')}
        </Button>
      ) : null}
      <PaperSheet state={paper} />
    </Card>
  );
}
