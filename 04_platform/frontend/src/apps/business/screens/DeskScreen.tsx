import { ctag, type CtagTone } from '../../../shared/ui/ctag';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { readerLocale, useT, type MessageKey } from '../../../shared/i18n';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Icon } from '../../../shared/ui';
import { Listing } from '../../../shared/ui/Listing';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import type { BusinessClient } from '../api';
import { deskGroups, type DeskRow, type DeskView } from '../clearing';
import { ClearanceRecordPanel } from '../../tower/screens/ClearanceRecordPanel';
import { ClearanceOffer, type OfferSaid } from '../../tower/screens/ClearanceOffer';
import type { ClearanceRecordView } from '../../tower/imports';
import type { ConductStanding } from './ConductParts';
import { ClearingWork, type WorkAsked } from './ClearingWork';

/**
 * 2026-12-11 — THE CLEARING DESK (the clearing-agent plan, part 1; the owner, D3: "one desk; the three sections stay as views of
 * it"). Every file this business clears — imports and exports it is appointed on, parcels into the countries it accepted, a
 * country it was named for — grouped by whose move it is, the agent's own first and the longest-waiting at the top. One tap opens
 * the file where the act is done (the owner's rule: fewer taps). Nothing here is a score: "since" says how long it has waited.
 *
 * 2026-12-25 — below it, what is the agent's own: its record as others read it, and "What you clear", its line in the public list. They
 * stood on the Imports page, where an importer who clears nothing read them too; an agent looks for them where its work is.
 * 2026-12-28 — and between the two, the work traders put out for any agent to offer on (ClearingWork.tsx).
 */
export function DeskScreen({ client, onOpen, company, asked, onAsked, onGo }: { client: BusinessClient | null; onOpen: (row: DeskRow) => void; company: { entityId: string; name?: string; act: boolean }; asked?: WorkAsked | null; onAsked?: () => void; onGo: (where: 'details' | 'licences') => void }) {
  const t = useT();
  const [view, setView] = useState<DeskView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mine, setMine] = useState<{ record: ClearanceRecordView; measured?: string; handle?: string; offer?: OfferSaid; conduct?: ConductStanding } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [offerError, setOfferError] = useState<string | null>(null);
  /** What it says it clears changed: which open work fits it, and whether it may offer, is read again. */
  const [offerRev, setOfferRev] = useState(0);
  const load = useCallback(async () => {
    if (!client) return;
    const r = await client.clearing.desk();
    if (r.error) return setError(refusalSentence(r.error));
    setError(null);
    setView(r.data ?? null);
  }, [client]);
  useEffect(() => void load(), [load]);
  const readMine = useCallback(async () => {
    if (!client) return;
    const r = await client.api.clearanceRecord(company.entityId);
    setMine(r.error ? null : (r.data as unknown as typeof mine));
  }, [client, company.entityId]);
  useEffect(() => void readMine(), [readMine]);
  return (
    <>
      <DeskPanel view={view} error={error} onOpen={onOpen} />
      <ClearingWork key={offerRev} client={client} act={company.act} asked={asked} onAsked={onAsked} onGo={onGo} />
      {mine ? <ClearanceRecordPanel mine={mine} /> : null}
      {client && company.act ? (
        <section class="cons__panel">
          {saved ? (
            <p class="cnote" role="status">
              <Icon name="check" size={16} />
              <span>{t('tower.imports.offerSaved')}</span>
            </p>
          ) : null}
          <div class="cdos">
            <ClearanceOffer
              said={mine?.offer}
              handle={mine?.handle}
              conduct={mine?.conduct}
              busy={saving}
              error={offerError}
              onSave={async (body) => {
                setSaving(true);
                setSaved(false);
                setOfferError(null);
                const r = await client.api.setClearanceOffer(company.entityId, { ...body, ...(company.name ? { by: company.name } : {}) });
                setSaving(false);
                if (r.error) {
                  setOfferError(refusalSentence(r.error));
                  return false;
                }
                setSaved(true);
                setOfferRev((n) => n + 1);
                await readMine();
                return true;
              }}
            />
          </div>
        </section>
      ) : null}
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
