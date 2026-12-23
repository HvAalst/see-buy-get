import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Result } from '../../../lib/sbg';
import { readerLocale, useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { useBringIntoSight } from '../../../shared/soughtBox';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Listing } from '../../../shared/ui/Listing';

/** Somebody a company of ours pays whose invoice lacks something (backend invoice-details.ts DetailsMissingRow). */
export interface DetailsMissingRow {
  entityId: string;
  country: string;
  kind: 'hub' | 'courier' | 'fleet' | 'shop' | 'partner';
  payeeId: string;
  name: string;
  missing: Array<'address' | 'vat_number'>;
  askedAt?: string;
  times?: number;
}

/** The company whose list a staff notice asked for (`?go=money&invoices=<company>`), and which link it was. */
export interface SoughtDetails {
  entityId: string;
  seq: number;
}

const KIND_WORDS: Record<DetailsMissingRow['kind'], MessageKey> = {
  hub: 'tower.partner.kind.hub',
  courier: 'tower.partner.kind.driver',
  fleet: 'tower.partner.kind.fleet',
  shop: 'tower.partner.kind.shop',
  partner: 'tower.money.details.kindPartner',
};
const MISSING_WORDS: Record<DetailsMissingRow['missing'][number], MessageKey> = { address: 'selfBilled.details.address', vat_number: 'selfBilled.details.vatNumber' };

/** The element a notice's link brings into sight. */
export const DETAILS_PANEL_ID = 'invoice-details-missing';

export const missingWords = (row: DetailsMissingRow, t: Translate): string => row.missing.map((m) => t(MISSING_WORDS[m])).join(', ');

/** When it was reminded, and from the second month running how many; or that it was not yet. */
export function remindedWords(row: DetailsMissingRow, t: Translate): string {
  if (!row.askedAt) return t('tower.money.details.notYet');
  const day = new Date(row.askedAt).toLocaleDateString(readerLocale(), { dateStyle: 'medium' });
  return (row.times ?? 1) > 1 ? t('tower.money.details.running', { date: day, n: row.times ?? 1 }) : day;
}

/**
 * 2026-12-23 — THE INVOICE DETAILS OF THOSE WE PAY, NOT COMPLETE (the owner: "automate the reminder and notify staff"), on the Money
 * screen, for staff who keep the money: whoever this company owes for work this month or last, whose invoice (made by us on the 1st)
 * would lack an address or a word on its VAT number, what is missing, and when it was reminded. It is reminded by itself in the
 * month's last five days; staff are told then, and once more two days before the month ends, and call whoever is left. Nothing is
 * filled in here: a party says what its own invoice carries; a partner's is its company record.
 */
export function InvoiceDetailsMissing({ entityId, load, sought }: { entityId: string; load: (() => Promise<Result<unknown>>) | undefined; sought?: SoughtDetails | null }) {
  const t = useT();
  const [read, setRead] = useState<DetailsMissingRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  const asked = sought?.entityId === entityId ? sought.seq : undefined;
  useEffect(() => {
    let gone = false;
    setFailed(false);
    void (async () => {
      const r = await load?.();
      if (gone || !r) return;
      if (r.error || !Array.isArray(r.data)) setFailed(true);
      else setRead(r.data as DetailsMissingRow[]);
    })();
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityId, asked, again]);
  // Drawn for the company chosen: another company’s list is never shown while its own is read.
  const rows = useMemo(() => read?.filter((row) => row.entityId === entityId) ?? null, [read, entityId]);
  useBringIntoSight(asked === undefined ? undefined : DETAILS_PANEL_ID, asked, rows !== null || failed);

  return (
    <section class="cons__panel" style="margin-top:18px" id={DETAILS_PANEL_ID} tabIndex={-1}>
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.money.details.title')}</span>
      </div>
      <p class="chint">
        <Abbreviated text={t('tower.money.details.lede')} />
      </p>
      {failed ? (
        <p class="cerr" role="alert">
          {t('common.listFailed')}{' '}
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setAgain((n) => n + 1)}>
            {t('common.retry')}
          </button>
        </p>
      ) : rows === null ? (
        <p class="cons__empty">{t('tower.queues.loading')}</p>
      ) : rows.length === 0 ? (
        <p class="cons__empty">{t('tower.money.details.empty')}</p>
      ) : (
        <Listing rows={rows} words={(row) => [row.name, t(KIND_WORDS[row.kind]), missingWords(row, t)]}>
          {(shown) => (
            <table class="ctbl ctbl--stack">
              <thead>
                <tr>
                  <th>{t('tower.money.details.who')}</th>
                  <th>{t('tower.money.details.missing')}</th>
                  <th>{t('tower.money.details.reminded')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <tr key={`${row.kind}:${row.payeeId}`}>
                    <td class="ctbl__strong">
                      {row.name}
                      <span class="ctbl__sub" style="display:block">
                        {t(KIND_WORDS[row.kind])}
                      </span>
                    </td>
                    <td>
                      <span class="ctbl__lbl">{t('tower.money.details.missing')}</span>
                      {missingWords(row, t)}
                    </td>
                    <td class="ctbl__sub">
                      <span class="ctbl__lbl">{t('tower.money.details.reminded')}</span>
                      {remindedWords(row, t)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Listing>
      )}
    </section>
  );
}
