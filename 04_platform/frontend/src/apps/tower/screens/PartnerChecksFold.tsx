import { useEffect, useState } from 'preact/hooks';
import { narrow, type Result } from '../../../lib/sbg';
import { useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { cash } from '../../../shared/money';
import { PARTNER_WORK, type PartnerOwedRow, type PartnerWork } from '../../../shared/partnerOwed';
import { Listing } from '../../../shared/ui/Listing';
import { ConsoleFold } from '../ConsoleFold';
import { Queue } from '../Queue';
import { refusalSentence } from '../../../shared/ui/ErrorNote';

/**
 * 2026-11-20 — CHECKS ON THE PARTNER'S FIGURES, FOR OUR STAFF (the payments plan, 3b; the owner: "We also need AI anti fraud
 * scrutiny on the figures"). On a partner company's own page: each finding of the fixed rules and of the daily AI review, why —
 * in figures — and a "Looked at" with what was found. Nothing here stops a step or holds a payout: it tells staff where to look.
 */
export type PartnerCheckRule = 'twice' | 'never_held' | 'own_parcels' | 'off_list' | 'volume' | 'money_no_parcel' | 'payout_new_number' | 'paid_beyond_owed' | 'mollie_account' | 'ai';

export interface PartnerFlagRow {
  flagId: string;
  rule: PartnerCheckRule;
  payeeId: string;
  payeeKind: PartnerOwedRow['payeeKind'];
  lineIds: string[];
  facts: { work?: PartnerWork; reference?: string; times?: number; amount?: number; listed?: number; currency?: string; day?: string; count?: number; usual?: number; parcels?: string[]; missing?: boolean; owed?: number; changedOn?: string; organizationName?: string; registrationNumber?: string; connectedBy?: string; same?: 'yes' | 'no' | 'unknown' };
  reason?: string;
  severity: 'look' | 'urgent';
  foundAt: string;
  looked?: { by: string; at: string; note?: string };
}

export interface PartnerReviewRow {
  day: string;
  at: string;
  state: 'done' | 'failed' | 'off';
  flags: number;
  why?: 'refused' | 'cut_short' | 'unreadable' | 'unreachable';
  rows?: number;
}

export interface PartnerChecksView {
  open: PartnerFlagRow[];
  looked: PartnerFlagRow[];
  review?: PartnerReviewRow;
  aiReady: boolean;
}

const RULE: Record<PartnerCheckRule, MessageKey> = {
  twice: 'tower.partner.checks.rule.twice',
  never_held: 'tower.partner.checks.rule.never_held',
  own_parcels: 'tower.partner.checks.rule.own_parcels',
  off_list: 'tower.partner.checks.rule.off_list',
  volume: 'tower.partner.checks.rule.volume',
  money_no_parcel: 'tower.partner.checks.rule.money_no_parcel',
  payout_new_number: 'tower.partner.checks.rule.payout_new_number',
  paid_beyond_owed: 'tower.partner.checks.rule.paid_beyond_owed',
  mollie_account: 'tower.partner.checks.rule.mollie_account',
  ai: 'tower.partner.checks.rule.ai',
};
const KIND: Record<PartnerOwedRow['payeeKind'], MessageKey> = { shop: 'tower.partner.kind.shop', hub: 'tower.partner.kind.hub', driver: 'tower.partner.kind.driver', fleet: 'tower.partner.kind.fleet' };
const WHY: Record<NonNullable<PartnerReviewRow['why']>, MessageKey> = {
  refused: 'tower.partner.checks.why.refused',
  cut_short: 'tower.partner.checks.why.cut_short',
  unreadable: 'tower.partner.checks.why.unreadable',
  unreachable: 'tower.partner.checks.why.unreachable',
};
const when = (iso: string) => iso.slice(0, 16).replace('T', ' ');

/** Why a finding was raised, in the reader's own language and its figures — the AI review's own words as it gave them. */
export function flagWhy(f: PartnerFlagRow, t: Translate): string {
  const x = f.facts;
  const work = x.work ? t(PARTNER_WORK[x.work]) : '';
  switch (f.rule) {
    case 'twice':
      return t('tower.partner.checks.say.twice', { work, reference: x.reference ?? '', times: x.times ?? 2 });
    case 'never_held':
      return t(x.missing ? 'tower.partner.checks.say.notOnRecord' : 'tower.partner.checks.say.neverHeld', { reference: x.reference ?? '' });
    case 'own_parcels':
      return t('tower.partner.checks.say.ownParcels', { count: x.count ?? 0, day: x.day ?? '', parcels: (x.parcels ?? []).join(', ') });
    case 'off_list':
      return t('tower.partner.checks.say.offList', { amount: cash(x.amount, x.currency), work, reference: x.reference ?? '', listed: cash(x.listed, x.currency) });
    case 'volume':
      return x.usual != null ? t('tower.partner.checks.say.volume', { count: x.count ?? 0, day: x.day ?? '', usual: x.usual }) : t('tower.partner.checks.say.volumeNew', { count: x.count ?? 0, day: x.day ?? '' });
    // 2026-11-21 — the money checks (4e).
    case 'money_no_parcel':
      return t('tower.partner.checks.say.moneyNoParcel', { amount: cash(x.amount, x.currency), reference: x.reference ?? '', day: x.day ?? '' });
    case 'payout_new_number':
      return t('tower.partner.checks.say.payoutNewNumber', { amount: cash(x.amount, x.currency), day: x.day ?? '', changedOn: x.changedOn ?? '' });
    case 'paid_beyond_owed':
      return t('tower.partner.checks.say.paidBeyondOwed', { amount: cash(x.amount, x.currency), owed: cash(x.owed, x.currency) });
    // 2026-11-26 — the counters' Mollie account: whose company, by whom; another company's is not used.
    case 'mollie_account': {
      const vars = { by: x.connectedBy ?? '', name: x.organizationName ?? '', reg: x.registrationNumber ?? t('tower.partner.checks.noReg'), day: x.day ?? '' };
      return t(x.same === 'yes' ? 'tower.partner.checks.say.mollieYes' : x.same === 'no' ? 'tower.partner.checks.say.mollieNo' : 'tower.partner.checks.say.mollieUnknown', vars);
    }
    default:
      return f.reason ?? '';
  }
}

/** Where the daily AI review stands: not set up, not run yet, run (and what it found), or did not finish (and why). */
export function reviewWords(view: Pick<PartnerChecksView, 'review' | 'aiReady'>, t: Translate): string {
  const r = view.review;
  if (!view.aiReady || r?.state === 'off') return t('tower.partner.checks.reviewOff');
  if (!r) return t('tower.partner.checks.reviewNone');
  if (r.state === 'failed') return t('tower.partner.checks.reviewFailed', { at: when(r.at), why: t(WHY[r.why ?? 'unreachable']) });
  return t('tower.partner.checks.reviewDone', { at: when(r.at), n: r.flags });
}

/** The fold's inside, from what the server said — pure, for the test. */
export function PartnerChecksBody({ view, t, busy, onLooked, onReview }: { view: PartnerChecksView; t: Translate; busy?: string | null; onLooked?: (flagId: string, note: string) => void; onReview?: () => void }) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  return (
    <>
      <p class="chint">{t('tower.partner.checks.lede')}</p>
      <p class="chint">
        {reviewWords(view, t)}{' '}
        {view.aiReady && onReview ? (
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy === 'review'} onClick={onReview}>
            {t('tower.partner.checks.reviewBtn')}
          </button>
        ) : null}
      </p>
      {view.open.length === 0 ? (
        <p class="cons__empty">{t('tower.partner.checks.none')}</p>
      ) : (
        <Queue
          rows={view.open}
          rowKey={(f) => f.flagId}
          cols={[
            { head: t('tower.col.state'), cell: (f) => (f.severity === 'urgent' ? <span class="ctag ctag--warn">{t('tower.partner.checks.urgent')}</span> : null) },
            { head: t('tower.col.what'), lead: true, cell: (f) => t(RULE[f.rule]) },
            { head: t('tower.col.kind'), cell: (f) => (f.rule === 'mollie_account' ? null : <span class="ctag ctag--quiet">{t(KIND[f.payeeKind])}</span>) },
            { head: t('tower.col.details'), words: true, cell: (f) => flagWhy(f, t) },
            { head: t('tower.col.who'), cell: (f) => f.payeeId },
            { head: t('tower.col.when'), num: true, cell: (f) => when(f.foundAt) },
            onLooked && {
              head: t('tower.col.note'),
              cell: (f) => (
                <input
                  class="cinput cinput--sm"
                  maxLength={500}
                  aria-label={t('tower.partner.checks.notePh')}
                  placeholder={t('tower.partner.checks.notePh')}
                  value={notes[f.flagId] ?? ''}
                  onInput={(e) => setNotes({ ...notes, [f.flagId]: (e.target as HTMLInputElement).value })}
                />
              ),
            },
            onLooked && {
              head: t('tower.col.act'),
              cell: (f) => (
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy === f.flagId} onClick={() => onLooked(f.flagId, notes[f.flagId] ?? '')}>
                  {t('tower.partner.checks.lookedBtn')}
                </button>
              ),
            },
          ]}
        />
      )}
      {view.looked.length ? (
        <>
          <p class="cfield__label">{t('tower.partner.checks.lookedTitle')}</p>
          <Listing rows={view.looked} words={(f) => [t(RULE[f.rule]), f.payeeId, f.payeeKind, flagWhy(f, t), f.looked?.by, f.looked?.note]}>
            {(shown) => (
              <Queue
                rows={shown}
                rowKey={(f) => f.flagId}
                cols={[
                  { head: t('tower.col.what'), lead: true, cell: (f) => t(RULE[f.rule]) },
                  { head: t('tower.col.kind'), cell: (f) => (f.rule === 'mollie_account' ? null : <span class="ctag ctag--quiet">{t(KIND[f.payeeKind])}</span>) },
                  { head: t('tower.col.details'), words: true, cell: (f) => flagWhy(f, t) },
                  {
                    head: t('tower.col.note'),
                    words: true,
                    cell: (f) =>
                      f.looked ? (
                        <>
                          {t('tower.partner.checks.lookedBy', { by: f.looked.by, at: when(f.looked.at) })}
                          {f.looked.note ? ` · ${f.looked.note}` : ''}
                        </>
                      ) : null,
                  },
                ]}
              />
            )}
          </Listing>
        </>
      ) : null}
    </>
  );
}

type Load = (entityId: string) => Promise<Result<unknown>>;

export function PartnerChecksFold({ entityId, load, looked, review }: { entityId: string; load: Load; looked: (entityId: string, flagId: string, note?: string) => Promise<Result<unknown>>; review: Load }) {
  const t = useT();
  const [view, setView] = useState<PartnerChecksView | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const refresh = () => load(entityId).then((r) => setView(r.error || !r.data ? null : narrow<PartnerChecksView>(r.data)));
  useEffect(() => {
    void refresh();
  }, [entityId]);
  const act = async (key: string, run: () => Promise<Result<unknown>>) => {
    setBusy(key);
    setFailed(null);
    const r = await run();
    setBusy(null);
    if (r.error) setFailed(refusalSentence(r.error));
    await refresh();
  };
  if (!view) return null;
  const hint = view.open.length ? t('tower.partner.checks.hintOpen', { n: view.open.length }) : t('tower.partner.checks.hintNone');
  return (
    <ConsoleFold title={t('tower.partner.checks.title')} hint={hint} defaultOpen={view.open.length > 0}>
      {failed ? <p class="cerr">{failed}</p> : null}
      <PartnerChecksBody view={view} t={t} busy={busy} onLooked={(flagId, note) => void act(flagId, () => looked(entityId, flagId, note))} onReview={() => void act('review', () => review(entityId))} />
    </ConsoleFold>
  );
}
