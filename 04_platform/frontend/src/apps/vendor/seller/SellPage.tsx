import { useEffect, useState } from 'preact/hooks';
import { useBackLayer } from '../../../shared/nav';
import { useT, type MessageKey } from '../../../shared/i18n';
import { Button, Card, Choice, ErrorNote, Icon, Note, PhotoField, Stepper } from '../../../shared/ui';
import { ForbiddenGoods } from '../../../shared/ui/ForbiddenGoods';
import { KeptNote } from '../../../shared/ui/KeptNote';
import { money } from '../logic';
import { ShopPicker } from '../screens/ShopPicker';
import { LINK_DAYS, PIECES_MOST, SIZES, blankDraft, goodsStop, hasPayWay, priceOf, wayStop } from './logic';
import { LinkShare, linkWords } from './OrdersPage';
import { BusyNote, StoppedNote, shopOf } from './parts';
import { SizePicture } from './SizePicture';
import { StatusSheet } from './StatusSheet';
import type { SellerActions, SellerState } from './useSellerApp';

type Page = 'goods' | 'way' | 'shop';

/**
 * 2026-12-30 — AN ORDER LINK, MADE IN TWO PAGES: what is sold (a photo, a price, a size chosen from pictures), and how it goes (the shop
 * it is handed in at, who pays the delivery, whether the buyer looks first). Then the link itself, ready to be pasted. The shop of last
 * time is filled in, and every answer has the common one chosen, so the second time it is a photo, a price and a tap.
 */
export function SellPage({ state, actions, draftBack }: { state: SellerState; actions: SellerActions; draftBack: boolean }) {
  const t = useT();
  const [page, setPage] = useState<Page>('goods');
  const [status, setStatus] = useState(false);
  const { me, draft: d, made } = state;
  useEffect(() => globalThis.scrollTo?.(0, 0), [page, made]);
  // Back from the second page or the shops is the page before, not another tab.
  useBackLayer(page !== 'goods' && !made, () => setPage('goods'));
  useBackLayer(page === 'shop' && !made, () => setPage('way'));
  if (!me) return <p class="hint" role="status">{t(state.stale ? 'seller.orders.noSignal' : 'seller.orders.reading')}</p>;

  if (made) {
    return (
      <div class="scr">
        <h1 class="scr__title">{t('seller.made.title')}</h1>
        <p class="scr__lede">{t('seller.made.lede')}</p>
        {me.check.state === 'ok' ? null : <Note tone="warn" icon="badge" title={t(me.check.state === 'waiting' ? 'seller.made.waiting' : 'seller.made.noId')} detail={t(me.check.state === 'waiting' ? 'seller.made.waitingSub' : 'seller.made.noIdSub')} />}
        <BusyNote me={me} />
        <Card>
          <LinkShare link={made} onStatus={() => setStatus(true)} />
        </Card>
        {status ? <StatusSheet link={made} me={me} words={linkWords(made, t)} actions={actions} onClose={() => setStatus(false)} /> : null}
        {me.check.state === 'none' || me.check.state === 'refused' ? (
          <Button variant="outline" icon="badge" chevron={false} onClick={() => actions.openNeeds('id')}>
            {t('seller.made.sendId')}
          </Button>
        ) : null}
        <div class="linkcol">
          <Button
            variant="link"
            icon="plus"
            onClick={() => {
              setPage('goods');
              actions.anotherLink();
            }}
          >
            {t('seller.made.another')}
          </Button>
          <Button
            variant="link"
            icon="box"
            onClick={() => {
              setPage('goods');
              actions.anotherLink();
              actions.go('orders');
            }}
          >
            {t('seller.made.orders')}
          </Button>
        </div>
      </div>
    );
  }

  if (!me.on) {
    return (
      <div class="scr">
        <h1 class="scr__title">{t('seller.new.title')}</h1>
        <Note tone="info" icon="clock" title={t('seller.new.notHere')} detail={t('seller.new.notHereSub')} />
      </div>
    );
  }
  // Stopped by our staff: said at once, not after a photo and a price were filled in.
  if (me.stoppedAt) {
    return (
      <div class="scr">
        <h1 class="scr__title">{t('seller.new.title')}</h1>
        <StoppedNote me={me} />
      </div>
    );
  }
  // Whoever has no number to be paid on makes a link nobody can pay: asked first, where it is set.
  if (!hasPayWay(me.payWay)) {
    return (
      <div class="scr">
        <h1 class="scr__title">{t('seller.new.title')}</h1>
        <Card title={t('seller.new.payFirst')}>
          <p class="t-body">{t('seller.new.payFirstSub')}</p>
          <Button icon="wallet" onClick={() => actions.openNeeds('pay')}>
            {t('seller.new.payFirstCta')}
          </Button>
        </Card>
      </div>
    );
  }

  if (page === 'shop') {
    const here = state.points.filter((p) => !p.country || p.country === me.country);
    return (
      <div class="scr">
        <h1 class="scr__title">{t('seller.shop.title')}</h1>
        <p class="scr__lede">{t('seller.shop.lede')}</p>
        <ShopPicker
          points={here}
          findPlace={actions.findPlace}
          onPick={(did) => {
            actions.draft({ dropOffDid: did });
            setPage('way');
          }}
          placeId="seller-shop-place"
          placeLabel={t('seller.shop.place')}
          placeHolder={t('seller.shop.placeHint')}
          placeHint={t('seller.shop.find')}
          plain
          chooseLabel={t('seller.shop.choose')}
          sheetTitle={t('seller.shop.title')}
          mapLabel={(n) => t(n === 1 ? 'seller.shop.mapOne' : 'seller.shop.mapMany', { n })}
        />
        <Button variant="link" icon="chevronLeft" onClick={() => setPage('way')}>
          {t('common.back')}
        </Button>
      </div>
    );
  }

  const price = priceOf(d.price);
  const stop = page === 'goods' ? goodsStop(d, me.most) : wayStop(d);
  const said = (key: MessageKey) => t(key, { sum: money(me.most, me.currency) });

  if (page === 'goods') {
    return (
      <div class="scr">
        <h1 class="scr__title">{t('seller.new.title')}</h1>
        <p class="scr__lede">{t('seller.new.lede')}</p>
        <KeptNote back={draftBack} onAgain={() => actions.draft(blankDraft(me.dropOffDid))} />
        <Card title={t('seller.new.photo')}>
          <PhotoField id="seller-goods" value={d.photoRef} onCapture={(photoRef) => actions.draft({ photoRef })} upload={actions.uploadGoods} label={t('seller.new.photoTake')} />
          <p class="card__note">{t('seller.new.photoHint')}</p>
        </Card>
        <Card>
          <div class="field">
            <label class="field__label" for="seller-what">
              {t('seller.new.what')}
            </label>
            <input id="seller-what" class="input" maxLength={80} value={d.what} onInput={(e) => actions.draft({ what: e.currentTarget.value })} placeholder={t('seller.new.whatHint')} autocomplete="off" enterkeyhint="next" />
          </div>
          <div class="field">
            <label class="field__label" for="seller-price">
              {t('seller.new.price', { currency: me.currency })}
            </label>
            <input id="seller-price" class="input" inputMode="decimal" dir="ltr" value={d.price} onInput={(e) => actions.draft({ price: e.currentTarget.value })} autocomplete="off" enterkeyhint="done" />
            {/* A comma or a point is read one way: the price is said back before anybody else reads it. */}
            <p class="card__note" role="status">{price != null ? t('seller.new.priceSaid', { sum: money(price, me.currency) }) : me.most ? t('seller.new.priceMost', { sum: money(me.most, me.currency) }) : null}</p>
          </div>
        </Card>
        <Card title={t('seller.new.size')}>
          <p class="card__note">{t('seller.new.sizeHint')}</p>
          <div class="sizes" role="radiogroup" aria-label={t('seller.new.size')}>
            {SIZES.map((s) => {
              const on = d.size === s.size;
              return (
                <button key={s.size} type="button" role="radio" aria-checked={on} class={`sizes__one${on ? ' sizes__one--on' : ''}`} onClick={() => actions.draft({ size: s.size })}>
                  <SizePicture cm={s.cm} />
                  <span class="sizes__words">
                    <b>{t(s.name)}</b>
                    <span>{t(s.like)}</span>
                    <small>{t('seller.size.most', { cm: s.cm.join(' × '), kg: s.kg })}</small>
                  </span>
                  <span class="sizes__tick" aria-hidden="true">{on ? <Icon name="check" size={24} /> : null}</span>
                </button>
              );
            })}
          </div>
        </Card>
        {stop ? <p class="hint" role="status">{said(stop)}</p> : null}
        <div class="scr__cta">
          <Button disabled={Boolean(stop)} onClick={() => setPage('way')}>
            {t('seller.new.next')}
          </Button>
        </div>
      </div>
    );
  }

  const shop = shopOf(state.points, d.dropOffDid);
  return (
    <div class="scr">
      <h1 class="scr__title">{t('seller.way.title')}</h1>
      <Card title={t('seller.way.shop')}>
        {d.dropOffDid ? (
          <>
            <p class="t-body">
              <b><bdi>{shop?.shopName ?? '…'}</bdi></b>
              {shop?.landmark ? <> · <bdi>{shop.landmark}</bdi></> : null}
            </p>
            <Button variant="link" icon="repeat" full={false} onClick={() => setPage('shop')}>
              {t('seller.way.otherShop')}
            </Button>
          </>
        ) : (
          <>
            <p class="card__note">{t('seller.way.shopHint')}</p>
            <Button variant="outline" icon="home" onClick={() => setPage('shop')}>
              {t('seller.way.chooseShop')}
            </Button>
          </>
        )}
      </Card>
      <Card>
        <Choice
          id="seller-delivery"
          label={t('seller.way.delivery')}
          value={d.deliveryBy}
          onChange={(v) => actions.draft({ deliveryBy: v === 'seller' ? 'seller' : 'buyer' })}
          options={[
            { value: 'buyer', label: t('seller.way.byBuyer') },
            { value: 'seller', label: t('seller.way.bySeller') },
          ]}
        />
        <p class="card__note">{t(d.deliveryBy === 'buyer' ? 'seller.way.byBuyerSub' : 'seller.way.bySellerSub')}</p>
        <Choice
          id="seller-look"
          label={t('seller.way.look')}
          value={d.lookFirst ? 'yes' : 'no'}
          onChange={(v) => actions.draft({ lookFirst: v === 'yes' })}
          options={[
            { value: 'yes', label: t('seller.way.lookYes') },
            { value: 'no', label: t('seller.way.lookNo') },
          ]}
        />
        <p class="card__note">{t(d.lookFirst ? 'seller.way.lookYesSub' : 'seller.way.lookNoSub')}</p>
      </Card>
      <Card>
        <Stepper id="seller-pieces" label={t('seller.way.pieces')} value={d.pieces} min={1} max={PIECES_MOST} onChange={(pieces) => actions.draft({ pieces })} lessLabel={t('seller.way.piecesLess')} moreLabel={t('seller.way.piecesMore')} hint={t('seller.way.piecesHint')} />
        <Choice id="seller-days" label={t('seller.way.days')} value={String(d.days)} onChange={(v) => actions.draft({ days: Number(v) })} options={LINK_DAYS.map((n) => ({ value: String(n), label: t('seller.way.daysMany', { n }) }))} />
      </Card>
      <Card>
        <Choice
          id="seller-page"
          label={t('seller.way.page')}
          value={d.onPage ? 'all' : 'one'}
          onChange={(v) => actions.draft({ onPage: v === 'all' })}
          options={[
            { value: 'all', label: t('seller.way.pageAll') },
            { value: 'one', label: t('seller.way.pageOne') },
          ]}
        />
        <p class="card__note">{t(d.onPage ? 'seller.way.pageAllSub' : 'seller.way.pageOneSub')}</p>
      </Card>
      <ForbiddenGoods said={d.nothingForbidden} onChange={(nothingForbidden) => actions.draft({ nothingForbidden })} />
      {state.error ? <ErrorNote error={state.error} showDetail /> : null}
      {stop ? <p class="hint" role="status">{said(stop)}</p> : null}
      <div class="scr__cta">
        <Button chevron={false} icon="plus" busy={state.busy === 'link'} disabled={Boolean(stop)} onClick={() => void actions.makeLink()}>
          {t('seller.way.make')}
        </Button>
      </div>
      <Button variant="link" icon="chevronLeft" onClick={() => setPage('goods')}>
        {t('seller.way.back')}
      </Button>
    </div>
  );
}
