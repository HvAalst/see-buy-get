import { CopyButton } from '../../../shared/CopyButton';
import { formatDate, formatMoney, useT } from '../../../shared/i18n';
import { Card } from '../../../shared/ui';
import { trackingLink } from '../logic';
import type { ConsumerParcelView } from '../types';

type Translate = ReturnType<typeof useT>;

/**
 * 2026-12-29 — TELL YOUR RECEIVER (the owner: "Build all three"). A parcel between two people is at the shop and its receiver could not be
 * told in the app: no account, or no phone that takes our notices. We never text a receiver, so only whoever sent it can say so. What is
 * sent is one message with all that is needed at the counter: the place, the code, until when it is free, and the link that follows it.
 */
export function tellWords(parcel: ConsumerParcelView, t: Translate): string {
  const to = parcel.tellReceiver;
  if (!to) return '';
  const lines = [t('send.tell.shareAt', { place: to.address ? `${to.shop}, ${to.address}` : to.shop })];
  if (parcel.collectToken) lines.push(t('send.tell.shareCode', { code: parcel.collectToken.code }));
  const w = parcel.waiting;
  if (w?.freeUntil) lines.push(t('send.tell.shareFree', { when: formatDate(w.freeUntil, { dateStyle: 'medium', timeStyle: 'short' }) }));
  else if (w?.owed) lines.push(t('send.tell.shareCost', { rate: formatMoney(w.perDay, w.currency) }));
  return lines.join(' ');
}

export function TellReceiver({ parcel }: { parcel: ConsumerParcelView }) {
  const t = useT();
  if (!parcel.tellReceiver) return null;
  return (
    <Card title={t('send.tell.title')}>
      {/* 2026-12-30 — sold in a chat, the code is the buyer's alone, on the page of their order: this message has none, and says so. */}
      <p class="card__note">{t(parcel.sale ? 'genesis.sale.tell' : 'send.tell.detail', { shop: parcel.tellReceiver.shop })}</p>
      <div style="margin-top:10px">
        <CopyButton
          variant="primary"
          share
          withWords
          text={parcel.trackingKey ? trackingLink(parcel.trackingKey) : ''}
          words={tellWords(parcel, t)}
          label={t('send.tell.button')}
          copied={t('send.tell.copied')}
        />
      </div>
    </Card>
  );
}
