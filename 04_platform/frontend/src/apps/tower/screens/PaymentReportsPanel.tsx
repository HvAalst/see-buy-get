import { useCallback, useEffect, useState } from 'preact/hooks';
import { readerLocale, useT } from '../../../shared/i18n';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Listing } from '../../../shared/ui/Listing';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { countryNameIn } from '../../../shared/documents/documents';
import type { SbgError, components } from '../../../lib/sbg';
import type { TowerActions } from '../useTowerApp';
import { tabAtTheTap } from '../../../shared/openPage';
import { stampDay } from '../stamp';
import { Queue } from '../Queue';

/*
 * 2026-12-11 — PAYMENTS ASKED FOR WITH NO RECEIPT, AS STAFF READ THEM (the clearing-agent plan, part 6; D6). A trader or its
 * clearing agent reported one on a file; staff of the country the goods are cleared in read it, with the other party's answer
 * beside it, and keep a note of what they did. Staff do not judge it here and nothing here changes the file, the quotation or
 * anybody's standing: what follows (a word with the company, a report to the authority) is done outside and noted. Those
 * nobody has answered, taken back or noted come first.
 */

type Row = components['schemas']['PaymentReportStaffRow'];
type Client = ReturnType<TowerActions['client']>;
type Result<T> = Promise<{ data?: T; error?: SbgError | null }>;

const dayOf = (v: string) => stampDay(v);

export function PaymentReportsPanel({ client, onOpen }: { client: Client; onOpen: (entityId: string) => void }) {
  const t = useT();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!client) return;
    const r = await (client.api.clearingReports() as unknown as Result<{ items: Row[] }>);
    setRows(r.error ? null : (r.data?.items ?? []));
  }, [client]);
  useEffect(() => void load(), [load]);
  if (!client || !rows) return null;
  const open = rows.filter((r) => r.open);

  /** 2026-12-12 (W3) — the report's file, opened in a tab taken at the tap (Safari refuses one opened after the wait). */
  const openFile = async (r: Row) => {
    setError(null);
    const tab = tabAtTheTap();
    try {
      const got = await (client.api.clearingReportFile(r.reportId) as unknown as Result<Blob>);
      if (got.error || !got.data) return setError(t('tower.payReports.fileGone'));
      tab.show(got.data);
    } finally {
      tab.cancel();
    }
  };

  const note = async (r: Row) => {
    const words = notes[r.reportId]?.trim();
    if (!words) return;
    setBusy(r.reportId);
    setError(null);
    const got = await (client.api.noteClearingReport(r.reportId, { words }) as unknown as Result<Row>);
    setBusy(null);
    if (got.error) return setError(refusalSentence(got.error));
    setNotes({ ...notes, [r.reportId]: '' });
    await load();
  };

  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.payReports.title')}</span>
        <span class="chint">{t('tower.biz.waitingCount', { n: open.length })}</span>
      </div>
      <p class="chint">{t('tower.payReports.lede')}</p>
      {error ? (
        <p class="cerr">
          <Abbreviated text={error} />
        </p>
      ) : null}
      {rows.length ? (
        <Listing rows={rows} words={(r) => [r.reporterName, r.aboutName ?? '', r.fileCode, r.country, r.words]}>
          {(shown) => (
            <Queue
              rows={shown}
              rowKey={(r) => r.reportId}
              onOpen={(r) => onOpen(r.reporterEntityId)}
              cols={[
                { head: t('tower.col.state'), cell: (r) => <span class={ctag(r.withdrawnAt ? 'quiet' : r.open ? 'warn' : 'info')}>{t(r.withdrawnAt ? 'tower.payReports.withdrawn' : r.open ? 'tower.payReports.open' : 'tower.payReports.seen')}</span> },
                { head: t('tower.col.who'), lead: true, cell: (r) => r.reporterName },
                {
                  head: t('tower.col.details'),
                  words: true,
                  cell: (r) =>
                    [
                      t(`tower.payReports.side.${r.reporterSide}` as never),
                      `${t(`tower.payReports.kind.${r.fileKind}` as never)} ${r.fileCode}`,
                      countryNameIn(r.country, readerLocale() ?? 'en'),
                      t('tower.payReports.askedOn', { date: dayOf(r.askedOn) }),
                    ].join(' · '),
                },
                {
                  head: t('tower.col.what'),
                  words: true,
                  cell: (r) => (
                    <>
                      {r.about === 'other_party' && r.aboutName ? t('tower.payReports.aboutParty', { name: r.aboutName }) : t(`tower.payReports.about.${r.about}` as never)}
                      {r.amount ? ` · ${r.currency ?? ''} ${r.amount.toLocaleString(readerLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ''}
                      {r.paid === undefined ? '' : ` · ${t(r.paid ? 'tower.payReports.paidYes' : 'tower.payReports.paidNo')}`}
                      {` · ${r.madeBy}`}
                    </>
                  ),
                },
                {
                  head: t('tower.col.note'),
                  words: true,
                  cell: (r) => (
                    <>
                      <div>“{r.words}”</div>
                      {r.answer ? (
                        <div class="chint">
                          {t('tower.payReports.answer', { name: r.aboutName ?? '' })} — “{r.answer.words}”{r.answer.reference ? ` · ${r.answer.reference}` : ''}
                        </div>
                      ) : null}
                      {(r.notes ?? []).map((n, i) => (
                        <div key={`${r.reportId}-${i}`} class="chint">
                          {t('tower.payReports.noted', { who: n.by, date: dayOf(n.at) })} — “{n.words}”
                        </div>
                      ))}
                    </>
                  ),
                },
                {
                  head: t('tower.col.act'),
                  cell: (r) => (
                    <>
                      {r.evidence ? (
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => void openFile(r)}>
                          {t('tower.payReports.openFile', { name: r.evidence.fileName })}
                        </button>
                      ) : null}
                      <div class="twr-panelend">
                        <input
                          class="cinput cinput--sm"
                          placeholder={t('tower.payReports.notePlaceholder')}
                          aria-label={t('tower.payReports.notePlaceholder')}
                          value={notes[r.reportId] ?? ''}
                          onInput={(e) => setNotes({ ...notes, [r.reportId]: e.currentTarget.value })}
                        />
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy === r.reportId || !notes[r.reportId]?.trim()} onClick={() => void note(r)}>
                          {t('tower.payReports.note')}
                        </button>
                      </div>
                    </>
                  ),
                },
              ]}
            />
          )}
        </Listing>
      ) : (
        <p class="cons__empty">{t('tower.payReports.none')}</p>
      )}
    </section>
  );
}
