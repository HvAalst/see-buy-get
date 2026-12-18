import { useMemo, useState } from 'preact/hooks';
import { createConsumerApi, type SbgClient, type SbgError } from '../../../lib/sbg';
import { formatDate, formatMoney, useT } from '../../../shared/i18n';
import { Button, ErrorNote } from '../../../shared/ui';

/** The offer to bring a parcel nobody collected back to the person who sent it (the server's senderOfferView). */
export interface SenderReturnOffer {
  offerId: string;
  status: 'offered' | 'accepted' | 'declined' | 'expired';
  amount: number;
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
      <p class="hint">{t('send.returnOffer.noAnswer')}</p>
      {error ? <ErrorNote error={error} showDetail /> : null}
      <Button chevron={false} busy={busy} onClick={() => void answer(true)}>
        {t('send.returnOffer.yes', { amount })}
      </Button>
      <Button variant="link" onClick={() => void answer(false)}>
        {t('send.returnOffer.no')}
      </Button>
    </div>
  );
}
