import { useEffect, useState } from 'preact/hooks';
import { narrow, type Result } from '../lib/sbg';
import { useT, type MessageKey, type Translate, readerLocale } from './i18n';
import { followLink } from './launch';
import { cash } from './money';
import { Button, Card, Listing, Note, PastLink } from './ui';

/**
 * 2026-11-20 — WHAT THE PARTNER OWES YOU, NAMED (the payments plan, 3a; the owner: the hands see it, "Yes, named"). In a country
 * where a partner company contracts and pays for the network, a shop, a hub, a courier and a fleet's office each see the steps
 * the partner owes them for, at its own rates, in its money — and who it is. Nothing where nothing is owed.
 */
export interface PartnerOwedRow {
  lineId: string;
  partnerName: string;
  payeeId: string;
  payeeKind: 'shop' | 'hub' | 'driver' | 'fleet';
  amount: number;
  currency: string;
  reference: string;
  step: 'labour' | 'sort' | 'receiving' | 'pass_on' | 'haul' | 'cash';
  at: string;
  /** A step undone (a parcel voided or called off at the shop): what was owed for it, taken back — its amount below zero. */
  takenBack?: boolean;
  /** Which work, exactly: a take-in, a shelving, a release… (3b). Absent on a line from before it was said. */
  work?: PartnerWork;
  /** What the partner’s own list said for that work when it was owed. */
  listed?: number;
  /** 4c — paid to the hand by the partner’s daily payout. */
  paid?: boolean;
  /** 2026-12-26 — owed by a carrier that pays its hands itself, week by week: shown on its own card (carrierPay.tsx). */
  carrier?: boolean;
}

export type PartnerWork = 'take_in' | 'shelving' | 'release' | 'handover' | 'holding' | 'sort' | 'receiving' | 'pass_on' | 'bag_load' | 'road' | 'cash_taken';

export interface MyPartnerOwed {
  lines: PartnerOwedRow[];
  totals?: Array<{ partnerName: string; currency: string; amount: number; paid?: number }>;
  /** 2026-12-29 — something is still to be paid, and this sign-in has not said where it wants its money. */
  needsNumber?: boolean;
}

/** 2026-12-29 — MONEY WAITS, AND NOBODY KNOWS WHERE TO SEND IT: said to the one who can end it, with the place to set it one tap away. */
export function NeedsNumber({ t, carrier }: { t: Translate; /** E14 — the carrier whose days to pay start only then: for a week that is over. */ carrier?: string }) {
  return (
    <div class="stack" style="margin:12px 0">
      <Note tone="warn" icon="wallet" title={t('partner.needsNumber')} {...(carrier ? { detail: t('partner.needsNumber.days', { carrier }) } : {})} />
      <Button variant="outline" icon="wallet" full={false} chevron={false} onClick={() => void followLink('/?settings=payout')}>
        {t('partner.needsNumber.set')}
      </Button>
    </div>
  );
}

export const PARTNER_STEP: Record<PartnerOwedRow['step'], MessageKey> = {
  labour: 'partner.owed.step.labour',
  sort: 'partner.owed.step.sort',
  receiving: 'partner.owed.step.receiving',
  pass_on: 'partner.owed.step.pass_on',
  haul: 'partner.owed.step.haul',
  cash: 'partner.owed.work.cash_taken',
};

/** 2026-11-20 — which work, said as the hand did it: “Taken in”, “Handed out”, “A bag loaded” (3b). */
export const PARTNER_WORK: Record<PartnerWork, MessageKey> = {
  take_in: 'partner.owed.work.take_in',
  shelving: 'partner.owed.work.shelving',
  release: 'partner.owed.work.release',
  handover: 'partner.owed.work.handover',
  holding: 'partner.owed.work.holding',
  sort: 'partner.owed.work.sort',
  receiving: 'partner.owed.work.receiving',
  pass_on: 'partner.owed.work.pass_on',
  bag_load: 'partner.owed.work.bag_load',
  road: 'partner.owed.work.road',
  cash_taken: 'partner.owed.work.cash_taken',
};

/** The words for a line's work: the very work where it is said, the kind of step where it is not. */
export const workWords = (l: Pick<PartnerOwedRow, 'work' | 'step'>): MessageKey => (l.work ? PARTNER_WORK[l.work] : PARTNER_STEP[l.step]);

const when = (at: string) => new Date(at).toLocaleString(readerLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** What a partner owes the hand in all — and, once it has paid some, what it paid and what it still owes (4c). */
export function totalWords(total: NonNullable<MyPartnerOwed['totals']>[number], t: Translate): string {
  if (!total.paid) return t('partner.owed.total', { partner: total.partnerName, amount: cash(total.amount, total.currency) });
  const open = Math.round((total.amount - total.paid) * 100) / 100;
  if (open <= 0.005) return t('partner.owed.allPaid', { partner: total.partnerName, paid: cash(total.paid, total.currency) });
  return t('partner.owed.totalPaid', { partner: total.partnerName, paid: cash(total.paid, total.currency), open: cash(open, total.currency) });
}

/** The steps themselves, newest first, twenty at a time: which work, for which parcel or bag, when, and its amount. */
export function OwedRows({ lines, t }: { lines: PartnerOwedRow[]; t: Translate }) {
  return (
    <Listing rows={lines} pageSize={20} words={(l) => [t(workWords(l)), l.reference, l.partnerName, when(l.at), cash(l.amount, l.currency)]}>
      {(shown) => (
        <div class="rows" role="list">
          {shown.map((l) => (
            <div class="row" role="listitem" key={l.lineId}>
              <span class="row__body">
                <span class="row__t">
                  {t(workWords(l))} · {l.reference}
                  {l.takenBack ? ` · ${t('partner.owed.takenBack')}` : null}
                  {l.paid ? ` · ${t('partner.owed.paid')}` : null}
                </span>
                <span class="row__meta">{when(l.at)}</span>
              </span>
              <span class="row__end">{cash(l.amount, l.currency)}</span>
            </div>
          ))}
        </div>
      )}
    </Listing>
  );
}

/** The card, from what the server said — pure, for the test. The total per partner; the steps behind it in a slide-up. */
export function PartnerOwedList({ owed, t }: { owed: MyPartnerOwed | null; t: Translate }) {
  // 2026-12-26 — a carrier pays by the week and says so itself: its steps are on its own card, never under "it pays once a day".
  const lines = owed?.lines.filter((l) => !l.carrier) ?? [];
  if (!owed || lines.length === 0) return null;
  return (
    <Card title={t('partner.owed.title')}>
      {(owed.totals ?? []).map((total) => (
        <p class="t-body" key={`${total.partnerName}|${total.currency}`}>
          <b>{totalWords(total, t)}</b>
        </p>
      ))}
      {owed.needsNumber ? <NeedsNumber t={t} /> : null}
      <p class="hint">{t('partner.owed.note')}</p>
      <p class="hint">{t('partner.owed.daily')}</p>
      {/* 2026-12-27 — the total is what is owed; each step behind it is looked up, so it is behind a link with how many. */}
      <PastLink title={t('partner.hand.steps')} count={lines.length} icon="paper">
        <OwedRows lines={lines} t={t} />
      </PastLink>
    </Card>
  );
}

/** Reads what the partners owe this sign-in, once, as the screen opens. */
export function PartnerOwedCard({ fetchOwed }: { fetchOwed: () => Promise<Result<unknown> | { data: null; error: null }> }) {
  const t = useT();
  const [owed, setOwed] = useState<MyPartnerOwed | null>(null);
  useEffect(() => {
    void fetchOwed().then((r) => setOwed(r.error || !r.data ? null : narrow<MyPartnerOwed>(r.data)));
  }, []);
  return <PartnerOwedList owed={owed} t={t} />;
}

/** The request every app makes for it, through its own client. */
export const PARTNER_OWED_PATH = '/v1/sbg/partner-owed/mine';
