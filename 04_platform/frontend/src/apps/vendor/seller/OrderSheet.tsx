import { useState } from 'preact/hooks';
import { CopyButton } from '../../../shared/CopyButton';
import { formatDate, useT } from '../../../shared/i18n';
import { Button, CodeCard, ErrorNote, Icon, Note, PlaceView, Sheet } from '../../../shared/ui';
import { money } from '../logic';
import type { NetworkPoint } from '../types';
import type { SaleOrderView } from './api';
import { STATE, asksOf } from './logic';
import { Fact, GoodsPhoto, shopOf } from './parts';
import type { SellerActions, SellerState } from './useSellerApp';

/**
 * 2026-12-30 — ONE ORDER, WITH WHAT IT ASKS OF THE SELLER FIRST: whether the money is there, how they want goods back that nobody took, the
 * code to hand in with, or the words to pass on in the chat. What it is about stands under it. Opened by a tap on the order, or by its notice.
 */
export function OrderSheet({ order: o, state, actions }: { order: SaleOrderView | undefined; state: SellerState; actions: SellerActions }) {
  const t = useT();
  if (!o) return null;
  const close = () => actions.openOrder(null);
  const from = shopOf(state.points, o.dropOffDid);
  const to = shopOf(state.points, o.collectDid);
  const link = state.sales?.links.find((l) => l.linkId === o.linkId);
  const sum = money(o.total, o.currency);
  const s = STATE[o.state];
  return (
    <Sheet open onClose={close} title={o.what}>
      <p class="salestate">
        <Icon name={s.icon} size={22} /> <b>{t(s.said)}</b>
      </p>
      {state.error ? <ErrorNote error={state.error} showDetail /> : null}
      <Ask order={o} from={from} to={to} url={link?.url} sum={sum} busy={state.busy === o.orderId} actions={actions} />
      <div class="salegoods">
        <GoodsPhoto mediaId={o.photoRef} what={o.what} actions={actions} large />
        <dl class="salefacts">
          <Fact name="seller.order.buyer">
            <bdi>{o.buyer}</bdi>
            <span class="card__note">{t('seller.order.tail', { tail: o.tail })}</span>
          </Fact>
          <Fact name="seller.order.pays">
            {sum}
            <span class="card__note">{t(o.deliveryBy === 'buyer' ? 'seller.order.paysWith' : 'seller.order.paysIn', { price: money(o.price, o.currency), delivery: money(o.delivery, o.currency) })}</span>
          </Fact>
          <Fact name="seller.order.from">{from ? <bdi>{from.shopName}</bdi> : '…'}</Fact>
          <Fact name="seller.order.to">{to ? <bdi>{to.shopName}</bdi> : '…'}</Fact>
          <Fact name="seller.order.at">{formatDate(o.at, { dateStyle: 'medium', timeStyle: 'short' })}</Fact>
          <Fact name="seller.order.number"><bdi dir="ltr">{o.orderId}</bdi></Fact>
        </dl>
      </div>
      <Button variant="link" icon="check" onClick={close}>
        {t('common.done')}
      </Button>
    </Sheet>
  );
}

function Ask({ order: o, from, to, url, sum, busy, actions }: { order: SaleOrderView; from?: NetworkPoint; to?: NetworkPoint; url?: string; sum: string; busy: boolean; actions: SellerActions }) {
  const t = useT();
  const [sure, setSure] = useState(false);
  const asks = asksOf(o);
  if (asks === 'money') {
    return (
      <section class="saleask" aria-label={t('seller.money.title', { sum })}>
        <h3 class="saleask__t">{t('seller.money.title', { sum })}</h3>
        <p>{t(o.state === 'not_seen' ? 'seller.money.again' : 'seller.money.body', { name: o.buyer })}</p>
        {o.reference ? (
          <p>
            {t('seller.money.reference')} <b><bdi dir="ltr">{o.reference}</bdi></b>
          </p>
        ) : null}
        {o.staffNo ? <Note tone="warn" icon="person" title={t('seller.money.staffNo')} detail={<bdi>{o.staffNo}</bdi>} /> : null}
        <Button chevron={false} icon="check" busy={busy} onClick={() => void actions.money(o.orderId, true)}>
          {t('seller.money.here')}
        </Button>
        {o.state === 'said_paid' ? (
          <Button variant="outline" icon="close" chevron={false} disabled={busy} onClick={() => void actions.money(o.orderId, false)}>
            {t('seller.money.notHere')}
          </Button>
        ) : null}
        <p class="hint">{t('seller.money.then', { name: o.buyer })}</p>
      </section>
    );
  }
  if (asks === 'choose') {
    return (
      <section class="saleask" aria-label={t('seller.back.title')}>
        <h3 class="saleask__t">{t('seller.back.title')}</h3>
        <p>{o.uncollected ? t('seller.back.nobody', { name: o.buyer, shop: to?.shopName ?? '' }) : t('seller.back.why', { name: o.buyer, why: t(`seller.why.${o.unwantedWhy ?? 'changed_mind'}`), shop: to?.shopName ?? '' })}</p>
        {o.homePrice !== undefined ? (
          <Button chevron={false} icon="truck" busy={busy} onClick={() => void actions.back(o.orderId, 'home')}>
            {t('seller.back.home', { price: money(o.homePrice, o.homeCurrency), shop: from?.shopName ?? '' })}
          </Button>
        ) : null}
        <Button variant={o.homePrice !== undefined ? 'outline' : 'primary'} chevron={false} icon="home" disabled={busy} busy={busy && o.homePrice === undefined} onClick={() => void actions.back(o.orderId, 'here')}>
          {t('seller.back.here', { shop: to?.shopName ?? '' })}
        </Button>
        <p class="hint">{t(o.homePrice !== undefined ? 'seller.back.hint' : 'seller.back.hintHere')}</p>
        {o.uncollected ? <Tell order={o} to={to} url={url} /> : null}
      </section>
    );
  }
  if (o.back) {
    const shop = o.back.way === 'here' ? to : from;
    return (
      <section class="saleask" aria-label={t('seller.collect.title')}>
        <h3 class="saleask__t">{t(o.back.code ? 'seller.collect.title' : 'seller.collect.onWay', { shop: shop?.shopName ?? '' })}</h3>
        {o.back.code ? (
          <>
            <CodeCard label={t('seller.collect.code')} code={o.back.code} sayLabel={t('seller.collect.say')} />
            {o.back.due ? <p>{t('seller.collect.due', { sum: money(o.back.due, o.back.dueCurrency) })}</p> : null}
            <Where shop={shop} />
          </>
        ) : null}
      </section>
    );
  }
  if (asks === 'handIn') {
    return (
      <section class="saleask" aria-label={t('seller.handIn.title')}>
        <h3 class="saleask__t">{t('seller.handIn.title', { shop: from?.shopName ?? '' })}</h3>
        <p>{t('seller.handIn.body', { delivery: money(o.delivery, o.currency) })}</p>
        {o.handIn ? <div class="salecode" dangerouslySetInnerHTML={{ __html: o.handIn }} /> : null}
        <Where shop={from} />
        {o.handInBy ? <p class="hint">{t('seller.handIn.by', { when: formatDate(o.handInBy, { weekday: 'long', day: 'numeric', month: 'long' }) })}</p> : null}
        {sure ? (
          <>
            <p>{t('seller.cancel.sure', { name: o.buyer })}</p>
            <Button variant="outline" icon="close" chevron={false} busy={busy} onClick={() => void actions.cancel(o.orderId)}>
              {t('seller.cancel.yes')}
            </Button>
            <Button variant="link" icon="chevronLeft" onClick={() => setSure(false)}>
              {t('seller.cancel.no')}
            </Button>
          </>
        ) : (
          <Button variant="link" icon="close" onClick={() => setSure(true)}>
            {t('seller.cancel.ask')}
          </Button>
        )}
      </section>
    );
  }
  if (o.state === 'at_shop') {
    return (
      <section class="saleask" aria-label={t('seller.tell.title', { name: o.buyer })}>
        <h3 class="saleask__t">{t('seller.tell.title', { name: o.buyer })}</h3>
        <p>{t(o.lookFirst ? 'seller.tell.bodyLook' : 'seller.tell.body', { name: o.buyer })}</p>
        <Tell order={o} to={to} url={url} />
      </section>
    );
  }
  if (o.state === 'cancelled') return <p>{t(`seller.cancelled.${o.cancelledBy ?? 'seller'}`, { name: o.buyer })}</p>;
  const line = ({ on_way: 'seller.line.onWay', paid: 'seller.line.paid', done: 'seller.line.done', back_done: 'seller.line.backDone', lost: 'seller.line.lost' } as const)[o.state as 'on_way'];
  return (
    <>
      {line ? <p>{t(line, { name: o.buyer, shop: to?.shopName ?? '' })}</p> : null}
      {o.staffYes ? <Note tone="info" icon="person" title={t('seller.money.staffYes')} detail={<bdi>{o.staffYes}</bdi>} /> : null}
    </>
  );
}

/** The words a seller passes on in the chat, ready to be pasted: what is there, where, and the buyer's own page. */
function Tell({ order: o, to, url }: { order: SaleOrderView; to?: NetworkPoint; url?: string }) {
  const t = useT();
  const words = t(o.uncollected ? 'seller.tell.wordsLate' : 'seller.tell.words', { name: o.buyer, what: o.what, shop: to?.shopName ?? '' });
  return (
    <>
      <blockquote class="salewords">
        <bdi>{words}</bdi> {url ? <bdi dir="ltr">{url}</bdi> : null}
      </blockquote>
      <CopyButton text={url ?? ''} words={words} withWords label={t('seller.tell.copy')} copied={t('seller.copied')} variant="primary" />
      <CopyButton text={url ?? ''} words={words} withWords share label={t('seller.tell.share')} copied={t('seller.copied')} />
    </>
  );
}

/** Where a shop is: its name and its landmark, and the place itself as every place is shown (a map, or its three words). */
function Where({ shop }: { shop?: NetworkPoint }) {
  const t = useT();
  if (!shop) return null;
  return (
    <div class="saleshop">
      <p>
        <b><bdi>{shop.shopName}</bdi></b>
        {shop.landmark ? <> · <bdi>{shop.landmark}</bdi></> : null}
      </p>
      {shop.location ? <PlaceView point={shop.location} country={shop.country} mapLabel={t('seller.place.map', { shop: shop.shopName })} aloud={(words) => t('seller.place.aloud', { shop: shop.shopName, words })} aloudLabel={t('seller.place.hear')} /> : null}
    </div>
  );
}
