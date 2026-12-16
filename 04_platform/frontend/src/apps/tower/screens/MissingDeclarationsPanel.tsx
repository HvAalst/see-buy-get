import { useMemo, useState } from 'preact/hooks';
import { readerLocale, useT } from '../../../shared/i18n';
import { ServerListing, useServerListing, type ServerPage } from '../../../shared/ui/Listing';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { ctag } from '../../../shared/ui/ctag';
import { countryNameIn } from '../../../shared/documents/documents';
import { recordChecked, type MissingDeclarationRow } from '../../../shared/recordDeclaration';
import type { TowerActions } from '../useTowerApp';

type Client = ReturnType<TowerActions['client']>;

const dayOf = (iso: string) => new Date(iso).toLocaleDateString(readerLocale(), { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * 2026-12-16 — A DECLARATION MISSING (E5), on the vetting queue: the shops, hubs and drivers let in before their country's law asked
 * a criminal record, whose country asks it now (backend GET sbg/record-declarations/missing, in the reader's countries, a page at a
 * time). A shop's or a hub's owner is asked in their own app and declares it there: staff read whether they were asked, and when.
 * A driver's record is checked by vetting staff themselves, as at joining — "Record checked" says the one who did, in two taps.
 * 2026-12-16 (E12) — only a driver riding for themselves is listed: a fleet's driver is checked by their own office in the Fleet app.
 * Nobody is stopped by this list (re-screening practice: an existing licensee is asked, never stopped by the change itself).
 */
export function MissingDeclarationsPanel({ client }: { client: Client }) {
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
          <ul class="twr-checklist">
            {shown.map((r) => (
              <li key={`${r.kind}:${r.id}`}>
                <span class="crow__top">
                  <strong>{r.name}</strong>
                  <span class={ctag('warn')}>{t(r.kind === 'shop' ? 'tower.recordMissing.kind.shop' : r.kind === 'hub' ? 'tower.recordMissing.kind.hub' : 'tower.recordMissing.kind.driver')}</span>
                </span>
                <div class="chint">
                  {[
                    countryNameIn(r.country, readerLocale() ?? 'en'),
                    r.kind === 'driver' ? t('tower.recordMissing.driverHow') : r.askedAt ? t('tower.recordMissing.asked', { date: dayOf(r.askedAt) }) : t('tower.recordMissing.notAskedYet'),
                    // 2026-12-16 — a courier's check: since when it is on this list (more than 30 days, staff are told).
                    r.kind === 'driver' && r.missingSince ? t('tower.recordMissing.since', { date: dayOf(r.missingSince) }) : '',
                  ].filter(Boolean).join(' · ')}
                </div>
                {r.kind === 'driver' ? (
                  confirming === r.id ? (
                    <div class="twr-panelend">
                      <span class="chint">{t('tower.recordMissing.confirm')}</span>
                      <button type="button" class="cbtn cbtn--sm" disabled={busy} onClick={() => void check(r.id)}>
                        {t('tower.recordMissing.checked')}
                      </button>
                      <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setConfirming(null)}>
                        {t('tower.recordMissing.notYet')}
                      </button>
                    </div>
                  ) : (
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => { setRefusal(null); setConfirming(r.id); }}>
                      {t('tower.recordMissing.check')}
                    </button>
                  )
                ) : null}
                {confirming === r.id && refusal ? <div class="chint" role="alert">{refusal}</div> : null}
              </li>
            ))}
          </ul>
        )}
      </ServerListing>
    </section>
  );
}
