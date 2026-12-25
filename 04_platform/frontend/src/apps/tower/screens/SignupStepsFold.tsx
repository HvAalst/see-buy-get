import { useEffect, useState } from 'preact/hooks';
import { formatNumber, readerLocale, useT } from '../../../shared/i18n';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { Listing } from '../../../shared/ui/Listing';
import { countryNameIn } from '../../../shared/documents/documents';
import type { SbgError } from '../../../lib/sbg';
import { ConsoleFold } from '../ConsoleFold';
import { Queue } from '../Queue';
import { KIND_LABEL, STEP_LABEL, knownRows, mostStopped, stoppedShare, type SignupStepRow } from '../signupSteps';

type Api = { joinSteps: (days?: number) => Promise<{ data?: unknown; error?: SbgError | null }> };

/**
 * 2026-12-25 — WHERE SIGN-UPS STOP (signupSteps.ts), under the people who are joining: each step of the front page's sign-up
 * with how often it was reached, how often somebody went on, and how often they stopped there — the step that stops most
 * people first, and named on the folded row. In the reader's own countries; the steps before a country is chosen are read
 * by whoever works in every country. Counts only.
 */
export function SignupStepsFold({ client }: { client: { api: unknown } | null }) {
  const t = useT();
  const [rows, setRows] = useState<SignupStepRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    let gone = false;
    void (client.api as Api).joinSteps().then((r) => {
      if (gone) return;
      if (r.error || !r.data) {
        setError((r.error && refusalSentence(r.error)) || t('tower.signups.failed'));
        setRows([]);
        return;
      }
      setError(null);
      setRows(knownRows((r.data as { items?: unknown }).items));
    });
    return () => {
      gone = true;
    };
  }, [client]);

  const locale = readerLocale() ?? 'en';
  const where = (row: SignupStepRow) => (row.country ? countryNameIn(row.country, locale) : t('tower.signups.noCountry'));
  const most = rows ? mostStopped(rows) : null;
  const hint = rows === null ? t('tower.signups.loading') : error ? t('tower.signups.failed') : most ? t('tower.signups.most', { step: t(STEP_LABEL[most.step]) }) : t('tower.signups.none');

  return (
    <ConsoleFold title={t('tower.signups.title')} hint={hint}>
      <p class="cons__lede">{t('tower.signups.hint')}</p>
      {error ? (
        <p class="cerr">
          <Abbreviated text={error} />
        </p>
      ) : null}
      {!rows ? (
        <p class="cons__empty">{t('tower.signups.loading')}</p>
      ) : rows.length === 0 ? (
        error ? null : <p class="cons__empty">{t('tower.signups.none')}</p>
      ) : (
        <Listing rows={rows} words={(row) => [where(row), t(KIND_LABEL[row.role]), t(STEP_LABEL[row.step])]}>
          {(shown) => (
            <Queue
              data-signup-steps
              rows={shown}
              rowKey={(row) => `${row.country ?? '-'}|${row.role}|${row.step}`}
              cols={[
                { head: t('tower.col.country'), cell: (row) => where(row) },
                { head: t('tower.signups.col.kind'), cell: (row) => t(KIND_LABEL[row.role]) },
                { head: t('tower.signups.col.step'), lead: true, cell: (row) => t(STEP_LABEL[row.step]) },
                { head: t('tower.signups.col.reached'), num: true, cell: (row) => formatNumber(row.reached) },
                { head: t('tower.signups.col.passed'), num: true, cell: (row) => formatNumber(row.passed) },
                {
                  head: t('tower.signups.col.stopped'),
                  num: true,
                  cell: (row) => formatNumber(row.stopped),
                  // The share beside the number: of those who reached the step. The last step stops nobody, and says nothing.
                  sub: (row) => {
                    const share = row.step === 'done' ? null : stoppedShare(row);
                    return share === null ? null : formatNumber(share, { style: 'percent', maximumFractionDigits: 0 });
                  },
                },
              ]}
            />
          )}
        </Listing>
      )}
    </ConsoleFold>
  );
}
