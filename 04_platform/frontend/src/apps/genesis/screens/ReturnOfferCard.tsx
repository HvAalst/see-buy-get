import { useMemo, useState } from 'preact/hooks';
import { createConsumerApi, type SbgClient, type SbgError } from '../../../lib/sbg';
import { formatDate, formatMoney, useT } from '../../../shared/i18n';
import { Button, ErrorNote } from '../../../shared/ui';

/** The offer to bring a parcel nobody collected back to the person who sent it (the server's senderOfferView). */
export interface SenderReturnOffer {
  offerId: string;
  status: 'offered' | 'accepted' | 'declined' | 'expired';
  /** The total: the way back, and the days it waited where they are added. */
  amount: number;
  /** 2026-12-18 — the way back on its own, and the days it waited: what, how many, a day's rate, and whether the journey's price stopped them. */
  way?: number;
  holding?: number;
  days?: number;
  perDay?: number;
  capped?: boolean;
  currency: string;
  until: string;
}

/**
 * 2026-12-18 (L20) — A PARCEL NOBODY COLLECTED, OFFERED BACK TO THE PERSON WHO SENT IT (the couriers' practice: goods nobody collects go
 * back to their sender, the sender paying the way back). What it costs, paid at the shop it was handed in at as they collect it, and by
 * when they answer; yes or no, one tap each. Answered, it says what was chosen; the parcel taking it back shows itself under its own number.
 */
export function ReturnOfferCard({ parcelId, offer, client, onDone }: { parcelId: string; offer: SenderReturnOffer; client: SbgClient | null; onDone: () => void }) {
  const t = useT();
  const api = useMemo(() => (client ? createConsumerApi(client) : null), [client]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const amount = formatMoney(offer.amount, offer.currency);
  if (offer.status === 'declined') return <p class="hint" data-return-offer="declined">{t('send.returnOffer.declined')}</p>;
  if (offer.status !== 'offered') return null;
  const answer = async (accept: boolean) => {
    if (!api) return;
    setBusy(true);
    setError(null);
    const r = (await api.answerReturnOffer(parcelId, accept)) as { error?: SbgError | null };
    setBusy(false);
    if (r.error) return setError(r.error);
    onDone();
  };
  return (
    <div class="card" role="group" aria-label={t('send.returnOffer.title')} data-return-offer="offered">
      <p class="t-body">
        <b>{t('send.returnOffer.title')}</b>
      </p>
      <p class="t-body">{t('send.returnOffer.body', { amount, until: formatDate(offer.until, { dateStyle: 'medium' }) })}</p>
      {/* 2026-12-18 — the two lines it is made of, before they answer: the way back, and the days it waited (their count and a day's rate). */}
      {offer.holding ? (
        <div data-return-offer-lines>
          <div class="kv">
            <span>{t('send.returnOffer.lineWay')}</span>
            <b>{formatMoney(offer.way ?? offer.amount - offer.holding, offer.currency)}</b>
          </div>
          <div class="kv">
            <span>{offer.perDay ? t('send.returnOffer.lineDays', { days: offer.days ?? 0, rate: formatMoney(offer.perDay, offer.currency) }) : t('send.returnOffer.lineDaysNoRate', { days: offer.days ?? 0 })}</span>
            <b>{formatMoney(offer.holding, offer.currency)}</b>
          </div>
          <div class="kv">
            <span>{t('send.returnOffer.lineTotal')}</span>
            <b>{amount}</b>
          </div>
        </div>
      ) : null}
      {offer.holding ? <p class="hint">{offer.capped ? t('send.returnOffer.daysCapped') : t('send.returnOffer.daysStop')}</p> : null}
      <p class="hint">{t('send.returnOffer.noAnswer')}</p>
      {error ? <ErrorNote error={error} showDetail /> : null}
      <Button chevron={false} busy={busy} onClick={() => void answer(true)}>
        {t('send.returnOffer.yes', { amount })}
      </Button>
      <Button variant="link" icon="close" onClick={() => void answer(false)}>
        {t('send.returnOffer.no')}
      </Button>
    </div>
  );
}
