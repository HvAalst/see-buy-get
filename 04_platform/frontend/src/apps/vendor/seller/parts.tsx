import type { ComponentChildren } from 'preact';
import { useT, type MessageKey } from '../../../shared/i18n';
import { AuthImage, Icon, Note } from '../../../shared/ui';
import { money } from '../logic';
import type { NetworkPoint } from '../types';
import type { SaleOrderView, SellerView } from './api';
import { STATE, asksOf, rowSaid } from './logic';
import type { SellerActions } from './useSellerApp';

/** What a seller's pages share: a shop by its name, the picture of the goods, an order as one row. */

export const shopOf = (points: readonly NetworkPoint[], did: string | undefined): NetworkPoint | undefined => (did ? points.find((p) => p.did === did) : undefined);

/** Our staff stopped them: said on each page of theirs, with why and what they can do. */
export function StoppedNote({ me }: { me: SellerView }) {
  const t = useT();
  if (!me.stoppedAt) return null;
  return (
    <Note
      tone="warn"
      icon="block"
      title={t('seller.stopped.title')}
      detail={
        <>
          <bdi>{t('seller.stopped.why', { reason: me.stoppedWhy ?? '' })}</bdi> {t('seller.stopped.then')}
        </>
      }
    />
  );
}

/** A new seller with as many open orders as they may have: said where their links are, because a buyer who opens one cannot order. */
export function BusyNote({ me }: { me: SellerView }) {
  const t = useT();
  if (me.stoppedAt || !me.openMost || me.open < me.openMost) return null;
  return <Note tone="info" icon="clock" title={t('seller.busy.title')} detail={t('seller.busy.body', { n: me.openMost })} />;
}

export function GoodsPhoto({ mediaId, what, actions, large }: { mediaId: string; what: string; actions: SellerActions; large?: boolean }) {
  return <AuthImage mediaId={mediaId} load={actions.photo} alt={what} class={large ? 'goodspic goodspic--large' : 'goodspic'} />;
}

export function GoodsRow({ photo, title, sub, asks, end, onOpen, label }: { photo: ComponentChildren; title: ComponentChildren; sub: ComponentChildren; asks?: boolean; end?: ComponentChildren; onOpen: () => void; label?: string }) {
  return (
    <button type="button" class="row" onClick={onOpen} aria-label={label}>
      {photo}
      <span class="row__body">
        <span class="row__t">{title}</span>
        <span class={asks ? 'row__s row__s--warn' : 'row__s'}>{sub}</span>
      </span>
      <span class="row__end">
        {end}
        <Icon name="chevronRight" size={22} />
      </span>
    </button>
  );
}

export function OrderRow({ order: o, actions }: { order: SaleOrderView; actions: SellerActions }) {
  const t = useT();
  const said = t(rowSaid(o), { name: o.buyer, sum: money(o.total, o.currency) });
  return (
    <GoodsRow
      photo={<GoodsPhoto mediaId={o.photoRef} what={o.what} actions={actions} />}
      title={<bdi>{o.what}</bdi>}
      sub={
        <>
          <span class="goodsrow__said">
            <Icon name={STATE[o.state].icon} size={18} /> <span>{said}</span>
          </span>
          <span class="goodsrow__who"><bdi>{o.buyer}</bdi> · <bdi dir="ltr">…{o.tail}</bdi></span>
        </>
      }
      asks={Boolean(asksOf(o))}
      onOpen={() => actions.openOrder(o.orderId)}
    />
  );
}

/** A picture of their payment code, chosen from the phone: in the sheet where buyers pay, and on the last step of how that works. */
export function PictureChoice({ id, disabled = false, look = 'link', onCodePicture }: { id: string; disabled?: boolean; look?: 'link' | 'outline'; onCodePicture: (file: File) => void }) {
  const t = useT();
  return (
    <label class={`btn btn--${look}`}>
      <Icon name="image" size={20} class="btn__ic" />
      <span>{t('seller.pay.picture')}</span>
      <input
        id={id}
        class="sr-only"
        type="file"
        data-upload="photo"
        accept="image/*"
        disabled={disabled}
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (file) onCodePicture(file);
        }}
      />
    </label>
  );
}

/** A fact of an order: what it is, and the answer. */
export function Fact({ name, children }: { name: MessageKey; children: ComponentChildren }) {
  const t = useT();
  return (
    <div class="salefact">
      <dt>{t(name)}</dt>
      <dd>{children}</dd>
    </div>
  );
}
