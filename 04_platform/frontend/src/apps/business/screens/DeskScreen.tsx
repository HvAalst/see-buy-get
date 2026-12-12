import { ctag, type CtagTone } from '../../../shared/ui/ctag';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { readerLocale, useT, type MessageKey } from '../../../shared/i18n';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Listing } from '../../../shared/ui/Listing';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import type { BusinessClient } from '../api';
import { deskGroups, type DeskRow, type DeskView } from '../clearing';
import { ClearanceRecordPanel } from '../../tower/screens/ClearanceRecordPanel';
import type { ClearanceRecordView } from '../../tower/imports';

/**
 * 2026-12-11 — THE CLEARING DESK (the clearing-agent plan, part 1; the owner, D3: "one desk; the three sections stay as views of
 * it"). Every file this business clears — imports and exports it is appointed on, parcels into the countries it accepted, a
 * country it was named for — grouped by whose move it is, the agent's own first and the longest-waiting at the top. One tap opens
 * the file where the act is done (the owner's rule: fewer taps). Nothing here is a score: "since" says how long it has waited.
 */
export function DeskScreen({ client, onOpen, recordOf }: { client: BusinessClient | null; onOpen: (row: DeskRow) => void; recordOf?: string }) {
  const [view, setView] = useState<DeskView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mine, setMine] = useState<{ record: ClearanceRecordView; measured?: string } | null>(null);
  const load = useCallback(async () => {
    if (!client) return;
    const r = await client.clearing.desk();
    if (r.error) return setError(refusalSentence(r.error));
    setError(null);
    setView(r.data ?? null);
  }, [client]);
  useEffect(() => void load(), [load]);
  // 2026-12-12 — a company with no Imports section (appointed only on road loads) reads its own record here, below its desk.
  useEffect(() => {
    if (!client || !recordOf) return;
    void client.api.clearanceRecord(recordOf).then((r) => setMine(r.error ? null : (r.data as unknown as { record: ClearanceRecordView; measured?: string })));
  }, [client, recordOf]);
  return (
    <>
      <DeskPanel view={view} error={error} onOpen={onOpen} />
      {mine ? <ClearanceRecordPanel mine={mine} /> : null}
    </>
  );
}

const GROUP: Record<DeskRow['waiting'], MessageKey> = {
  you: 'business.desk.group.you',
  customs: 'business.desk.group.customs',
  them: 'business.desk.group.them',
  done: 'business.desk.group.done',
};
const KIND: Record<DeskRow['kind'], MessageKey> = {
  import: 'business.desk.kind.import',
  export: 'business.desk.kind.export',
  parcel: 'business.desk.kind.parcel',
  country: 'business.desk.kind.country',
  mandate: 'business.desk.kind.mandate',
  freight: 'business.desk.kind.freight',
};
const TONE: Record<DeskRow['waiting'], CtagTone> = { you: 'warn', customs: 'info', them: 'quiet', done: 'ok' };

/** What the file waits for, in the reader's words. */
export function deskStepKey(row: DeskRow): MessageKey {
  return `business.desk.step.${row.step}` as MessageKey;
}

/** The screen as it reads: kept apart from its calls so it can be tested. */
export function DeskPanel(p: { view: DeskView | null; error: string | null; onOpen: (row: DeskRow) => void }) {
  const t = useT();
  const day = (iso: string) => (iso ? new Date(iso).toLocaleDateString(readerLocale(), { day: 'numeric', month: 'short' }) : '');
  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('business.desk.title')}</h1>
        <p class="cons__lede">{t('business.desk.lede')}</p>
        {p.view && p.view.yours > 0 ? <p class="chint">{t('business.desk.yours', { count: p.view.yours })}</p> : null}
      </header>
      {p.error ? (
        <p class="cerr">
          <Abbreviated text={p.error} />
        </p>
      ) : null}
      {p.view && !p.view.rows.length ? <p class="chint">{t('business.desk.empty')}</p> : null}
      {deskGroups(p.view?.rows ?? []).map((g) => (
        <section class="cons__panel" key={g.waiting}>
          <div class="cons__panelhead">
            <span class="cons__panelt">{t(GROUP[g.waiting])}</span>
          </div>
          {g.waiting === 'customs' ? <p class="chint">{t('business.desk.customsNote')}</p> : null}
          <Listing rows={g.rows} words={(r) => [r.code, r.title, r.party, r.place, r.country]}>
            {(shown) => (
              <div class="crows">
                {shown.map((r) => (
                  <button type="button" class="crow" key={`${r.kind}:${r.id}`} onClick={() => p.onOpen(r)}>
                    <span class="crow__body">
                      <span class="crow__top">
                        <span class="crow__name mono">{r.code}</span>
                        <span class={ctag(TONE[r.waiting])}>{t(KIND[r.kind])}</span>
                      </span>
                      <span class="crow__sub">{[r.title, r.party, r.place].filter(Boolean).join(' · ')}</span>
                      <span class="crow__sub">
                        {t(deskStepKey(r), { count: r.count ?? 0 })}
                        {r.since ? ` · ${t('business.desk.since', { date: day(r.since) })}` : ''}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Listing>
        </section>
      ))}
    </>
  );
}
