import { useEffect, useMemo, useState } from 'preact/hooks';
import { readerLocale, useT } from '../../../shared/i18n';
import { ServerListing, useServerListing, type ServerPage } from '../../../shared/ui/Listing';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { ctag } from '../../../shared/ui/ctag';
import { countryNameIn } from '../../../shared/documents/documents';
import { recordChecked, type MissingDeclarationRow } from '../../../shared/recordDeclaration';
import { recordRowId, useBringIntoSight, useSoughtRecord } from '../../../shared/soughtBox';
import type { TowerActions } from '../useTowerApp';
import { stampDay } from '../stamp';
import { Queue } from '../Queue';

type Client = ReturnType<TowerActions['client']>;

const DAY_MS = 86_400_000;
/** Whole days since then, never below none. */
const daysSince = (iso: string | undefined, now: number) => (iso ? Math.max(0, Math.floor((now - Date.parse(iso)) / DAY_MS)) : 0);
const dayOf = (iso: string) => stampDay(iso);

/**
 * 2026-12-16 — A DECLARATION MISSING (E5), on the vetting queue: the shops, hubs and drivers let in before their country's law asked
 * a criminal record, whose country asks it now (backend GET sbg/record-declarations/missing, in the reader's countries, a page at a
 * time). A shop's or a hub's owner is asked in their own app and declares it there: staff read whether they were asked, and when.
 * A driver's record is checked by vetting staff themselves, as at joining — "Record checked" says the one who did, in two taps.
 * 2026-12-16 (E12) — only a driver riding for themselves is listed: a fleet's driver is checked by their own office in the Fleet app.
 * Nobody is stopped by this list (re-screening practice: an existing licensee is asked, never stopped by the change itself).
 * 2026-12-17 (round 4) — A FLEET OFFICE THAT DID NOT ANSWER: once its drivers' checks are still missing past its country's limit after
 * it was asked, the office is a line here — its name, how many drivers, how long since it was asked — with "Call the office" (its
 * number, called in one tap, never printed) and "Show the fleet" (its row under Fleets, below, brought into view and marked). By the
 * practice of a compliance request that failed its reminder, staff chase the office; they never tick its drivers (E12).
 * 2026-12-17 (round 5, V2) — THE NOTICE OPENS THE OFFICE'S LINE: a staff notice about one office past the limit opens Approvals at its line
 * (`?go=approvals&record=<office>`), brought into sight and marked "This one" — in words and by its edge, never a tint alone. The list is
 * paged: an office not on the page shown is searched for, the search left in the box for the reader to clear (as Where we operate does).
 */
export function MissingDeclarationsPanel({
  client,
  onShowFleet,
  fleetListed = () => true,
  now = Date.now(),
}: {
  client: Client;
  /** Brings the fleet's row under Fleets into view, marked. */
  onShowFleet?: (did: string) => void;
  /** Whether the fleet's row is on this reader's screen at all: "Show the fleet" is offered only where there is a row to show. */
  fleetListed?: (did: string) => boolean;
  now?: number;
}) {
  const t = useT();
  const sbg = useMemo(() => client?.client.sbg ?? null, [client]);
  const list = useServerListing<MissingDeclarationRow>(async (ask): Promise<ServerPage<MissingDeclarationRow> | null> => {
    if (!sbg) return null;
    const r = await sbg.request<{ items: MissingDeclarationRow[]; total?: number }>((c) =>
      c.GET('/v1/sbg/record-declarations/missing' as never, { params: { query: { ...(ask.q?.trim() ? { q: ask.q.trim() } : {}), limit: String(ask.limit), offset: String(ask.offset) } } } as never) as never,
    );
    const page = r.error ? undefined : r.data;
    return page && Array.isArray(page.items) ? { items: page.items, total: Number(page.total ?? page.items.length) } : null;
  }, [sbg]);
  // The office a notice named (asked before the early return: a hook is never conditional). Its line is marked wherever it turns up;
  // not on the page shown, it is searched for, once per link.
  const sought = useSoughtRecord();
  const soughtId = sought?.ids[0];
  const lead = soughtId ? list.rows?.find((r) => r.kind === 'fleet' && r.id === soughtId) : undefined;
  const [searchedSeq, setSearchedSeq] = useState(0);
  useEffect(() => {
    if (!soughtId || !sought || list.rows === null || lead || searchedSeq === sought.seq) return;
    setSearchedSeq(sought.seq);
    list.setTyped(soughtId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soughtId, sought?.seq, list.rows, lead]);
  const lineId = (r: MissingDeclarationRow) => recordRowId(`${r.kind}:${r.id}:${r.country}`);
  useBringIntoSight(lead ? lineId(lead) : undefined, sought?.seq, Boolean(lead));
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  // Shown only while somebody's declaration is missing: none at all, and there is nothing to read here.
  if (!sbg || list.rows === null || list.whole === 0) return null;

  const check = async (did: string) => {
    setBusy(true);
    setRefusal(null);
    const r = await recordChecked(sbg, did);
    setBusy(false);
    if (r.error) {
      setRefusal(refusalSentence(r.error));
      return;
    }
    setConfirming(null);
    list.reload();
  };

  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.recordMissing.title')}</span>
        {list.total ? <span class="chint">{t('tower.recordMissing.count', { n: list.total })}</span> : null}
      </div>
      <p class="chint">{t('tower.recordMissing.lede')}</p>
      <ServerListing list={list} empty={<p class="cons__empty">{t('tower.recordMissing.none')}</p>}>
        {(shown) => (
          <Queue
            rows={shown}
            rowKey={(r) => `${r.kind}:${r.id}:${r.country}`}
            rowProps={(r) => {
              const here = r.kind === 'fleet' && r.id === soughtId;
              return { id: lineId(r), tabIndex: -1, class: here ? 'is-sought' : undefined, 'aria-current': here ? 'true' : undefined };
            }}
            cols={[
              {
                head: t('tower.col.state'),
                cell: (r) => (
                  <>
                    {r.kind === 'fleet' && r.id === soughtId ? <span class={ctag('info')}>{t('common.thisOne')}</span> : null}
                    <span class={ctag('warn')}>{t(r.kind === 'shop' ? 'tower.recordMissing.kind.shop' : r.kind === 'hub' ? 'tower.recordMissing.kind.hub' : r.kind === 'fleet' ? 'tower.recordMissing.kind.fleet' : 'tower.recordMissing.kind.driver')}</span>
                  </>
                ),
              },
              { head: t('tower.col.name'), lead: true, cell: (r) => r.name },
              { head: t('tower.col.country'), cell: (r) => countryNameIn(r.country, readerLocale() ?? 'en') },
              {
                head: t('tower.col.details'),
                words: true,
                cell: (r) =>
                  r.kind === 'fleet'
                    ? t('tower.recordMissing.fleetWaited', { n: r.drivers ?? 1, days: daysSince(r.askedAt ?? r.missingSince, now) })
                    : r.kind === 'driver' ? t('tower.recordMissing.driverHow') : r.askedAt ? t('tower.recordMissing.asked', { date: dayOf(r.askedAt) }) : t('tower.recordMissing.notAskedYet'),
                sub: (r) => (r.kind === 'fleet' ? t('tower.recordMissing.fleetHow') : null),
              },
              // 2026-12-16 — a courier's check: since when it is on this list (more than 30 days, staff are told).
              { head: t('tower.col.since'), cell: (r) => (r.kind === 'driver' && r.missingSince ? dayOf(r.missingSince) : '') },
              {
                head: t('tower.col.act'),
                cell: (r) =>
                  r.kind === 'fleet' ? (
                    <>
                      {r.phone ? (
                        <a class="cbtn cbtn--ghost cbtn--sm" href={`tel:${r.phone.replace(/[^+\d]/g, '')}`}>
                          {t('tower.recordMissing.callOffice')}
                        </a>
                      ) : null}
                      {onShowFleet && fleetListed(r.id) ? (
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => onShowFleet(r.id)}>
                          {t('tower.recordMissing.showFleet')}
                        </button>
                      ) : null}
                    </>
                  ) : r.kind === 'driver' && confirming !== r.id ? (
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => { setRefusal(null); setConfirming(r.id); }}>
                      {t('tower.recordMissing.check')}
                    </button>
                  ) : null,
              },
            ]}
            under={(r) =>
              confirming === r.id ? (
                <>
                  {r.kind === 'driver' ? (
                    <div class="twr-panelend">
                      <span class="chint">{t('tower.recordMissing.confirm')}</span>
                      <button type="button" class="cbtn cbtn--sm" disabled={busy} onClick={() => void check(r.id)}>
                        {t('tower.recordMissing.checked')}
                      </button>
                      <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setConfirming(null)}>
                        {t('tower.recordMissing.notYet')}
                      </button>
                    </div>
                  ) : null}
                  {refusal ? <div class="chint" role="alert">{refusal}</div> : null}
                </>
              ) : null
            }
          />
        )}
      </ServerListing>
    </section>
  );
}
