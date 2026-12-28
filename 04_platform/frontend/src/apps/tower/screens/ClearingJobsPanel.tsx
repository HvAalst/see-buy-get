import { useCallback, useEffect, useState } from 'preact/hooks';
import { readerLocale, useT } from '../../../shared/i18n';
import { Listing } from '../../../shared/ui/Listing';
import { ctag, type CtagTone } from '../../../shared/ui/ctag';
import { countryNameIn } from '../../../shared/documents/documents';
import { cash } from '../../../shared/money';
import type { SbgError, components } from '../../../lib/sbg';
import type { TowerActions } from '../useTowerApp';
import { stampDay } from '../stamp';
import { Queue } from '../Queue';

/*
 * 2026-12-28 — CLEARING WORK TRADERS PUT OUT, AS STAFF READ IT (the owner: "shouldn't we advertise it for registered clearance agents to
 * take the clearance job?"). Read only: the trader chooses its own agent, and nobody here does it for them. What staff can do stands
 * out: where no clearing agent was told, because none works there yet, somebody has to find one. Those open come first.
 */
type Row = components['schemas']['ClearingJobStaffRow'];
type Client = ReturnType<TowerActions['client']>;
type Result<T> = Promise<{ data?: T; error?: SbgError | null }>;

/** Out, and nobody there to take it: no agent was told and none has offered since. */
export const nobodyThere = (r: Pick<Row, 'state' | 'told' | 'offers'>): boolean => r.state === 'open' && !r.told && !r.offers.some((o) => !o.withdrawnAt);

const TONE: Record<Row['state'], CtagTone> = { open: 'info', taken: 'ok', withdrawn: 'quiet', ended: 'quiet' };

export function ClearingJobsPanel({ client, onOpen }: { client: Client; onOpen: (entityId: string) => void }) {
  const t = useT();
  const [rows, setRows] = useState<Row[] | null>(null);
  const load = useCallback(async () => {
    if (!client) return;
    const r = await (client.api.clearingJobs() as unknown as Result<{ items: Row[] }>);
    setRows(r.error ? null : (r.data?.items ?? []));
  }, [client]);
  useEffect(() => void load(), [load]);
  if (!client || !rows) return null;
  const where = (code: string) => countryNameIn(code, readerLocale() ?? 'en');
  const alone = rows.filter(nobodyThere).length;

  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.clearjobs.title')}</span>
        <span class="chint">{t('tower.clearjobs.count', { n: rows.filter((r) => r.state === 'open').length })}</span>
      </div>
      <p class="chint">{t('tower.clearjobs.lede')}</p>
      {alone ? <p class="cons__caveat">{t('tower.clearjobs.alone', { n: alone })}</p> : null}
      {rows.length ? (
        <Listing rows={rows} words={(r) => [r.code, r.fileCode, r.traderName, r.place, where(r.country), r.goods]}>
          {(shown) => (
            <Queue
              rows={shown}
              rowKey={(r) => r.jobId}
              onOpen={(r) => onOpen(r.traderEntityId)}
              cols={[
                { head: t('tower.col.state'), cell: (r) => <span class={ctag(nobodyThere(r) ? 'warn' : TONE[r.state])}>{t(nobodyThere(r) ? 'tower.clearjobs.nobody' : `tower.clearjobs.state.${r.state}`)}</span> },
                { head: t('tower.col.who'), lead: true, cell: (r) => r.traderName },
                // Its own reference, and under it the file it is for.
                { head: t('tower.col.ref'), cell: (r) => <bdi>{r.code}</bdi>, sub: (r) => <bdi>{r.fileCode}</bdi> },
                { head: t('tower.col.what'), words: true, cell: (r) => <bdi>{r.goods}</bdi>, sub: (r) => (
                  <>
                    <bdi>{r.place}</bdi>, {where(r.country)}
                  </>
                ) },
                {
                  head: t('tower.col.details'),
                  words: true,
                  cell: (r) =>
                    [
                      t('tower.clearjobs.put', { date: stampDay(r.putAt) }),
                      ...(r.wantedBy ? [t('tower.clearjobs.by', { date: stampDay(r.wantedBy) })] : []),
                      t('tower.clearjobs.told', { n: r.told }),
                    ].join(' · '),
                },
                {
                  head: t('tower.clearjobs.offers'),
                  words: true,
                  cell: (r) => {
                    const standing = r.offers.filter((o) => !o.withdrawnAt);
                    if (r.takenBy) return t('tower.clearjobs.takenBy', { name: r.takenBy });
                    return standing.length
                      ? standing.map((o) => (
                          <div key={o.entityId}>
                            <bdi>{o.name}</bdi>: <bdi>{cash(o.amount, o.currency)}</bdi>
                          </div>
                        ))
                      : t('tower.clearjobs.noOffer');
                  },
                },
              ]}
            />
          )}
        </Listing>
      ) : (
        <p class="cons__empty">{t('tower.clearjobs.none')}</p>
      )}
    </section>
  );
}
