import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { countryNameIn } from '../../../shared/documents/documents';
import type { GeoPoint } from '../../../shared/geo';
import { useLocale, useT, type MessageKey } from '../../../shared/i18n';
import { fromPlaceWords } from '../../../shared/placewords';
import { Button, Icon, Listing, OsmCredit, PlaceMap } from '../../../shared/ui';
import { Choice } from '../../../shared/ui/Choice';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { PlaceMapPlot } from '../../../shared/ui/PlaceMapPlot';
import { normalizePhone } from '../logic';
import { KEPT_DAYS, heldDraft, keepDraft, nearestFirst, pausedUntil, refusedField, shopWhere, shopsNamed, shopsOf, type OrderDoors, type OrderLink, type OrderPlaced, type OrderPrice, type OrderShop, type ShopNear } from '../order';
import { PRIVACY_PATH } from '../pages';
import { townPrice } from '../townPrice';
import { CodeBox, PhoneBox, Said, ShopCard, WriteToUs, usePhoneCode } from './OrderParts';

/*
 * 2026-12-30 — THE PAGE OF AN ORDER LINK BEFORE THE ORDER: what is sold and by whom, whether they look first or pay first, the shop, the
 * price, who they are and the code to their number. Everything on one page, in the order somebody asks it, and one button at its end.
 */

/** What goes on after an order: the session that opens it again, and the shop it goes to. */
export type Placed = (done: OrderPlaced, shop: OrderShop | null) => void;

/** Nobody looks through a long list on a phone: the nearest few first. */
const SHOPS_SHOWN = 6;

function How({ link }: { link: OrderLink }) {
  const t = useT();
  const seller = link.seller;
  return (
    <div class="ord__said">
      <Icon name={link.lookFirst ? 'eye' : 'wallet'} size={24} />
      <div>
        <h2 class="ord__saidt">{t(link.lookFirst ? 'order.how.look' : 'order.how.first')}</h2>
        <p>{t(link.lookFirst ? 'order.how.lookNote' : 'order.how.firstNote', { seller })}</p>
        <p>{t('order.how.money', { seller })}</p>
        <p>
          <b>{t('order.how.never')}</b>
        </p>
      </div>
    </div>
  );
}

/** 2026-12-31 — what is asked of whoever orders, before they do: that they come for it, and what happens when they do not. */
function ComeForIt({ limit }: { limit: NonNullable<OrderLink['limit']> }) {
  const t = useT();
  const { open, missed, days } = limit;
  return (
    <div class="ord__said" data-limit>
      <Icon name="info" size={24} />
      <div>
        <p class="ord__saidt">{t('order.limit.title')}</p>
        <p>{t('order.limit.note', { open, missed, days })}</p>
      </div>
    </div>
  );
}

/** The shop, found by where they are, by a place they type, in a list or on a map; one tap chooses it. */
function ShopChoice({ doors, link, shops, failed, onAgain, onPick }: { doors: OrderDoors; link: OrderLink; shops: OrderShop[] | null; failed: boolean; onAgain: () => void; onPick: (shop: OrderShop) => void }) {
  const t = useT();
  const locale = useLocale();
  const [near, setNear] = useState<GeoPoint | null>(null);
  const [typed, setTyped] = useState('');
  const [named, setNamed] = useState<OrderShop[] | null>(null);
  const [asking, setAsking] = useState<'here' | 'place' | null>(null);
  const [said, setSaid] = useState<MessageKey | null>(null);
  const [look, setLook] = useState<'list' | 'map'>('list');
  const open = useMemo(() => shopsOf(shops ?? [], link.country), [shops, link.country]);
  const rows = useMemo(() => nearestFirst(named ?? open, near), [named, open, near]);

  const here = async () => {
    setAsking('here');
    setSaid(null);
    const at = await doors.whereAmI();
    setAsking(null);
    if (!at) return setSaid('order.shop.hereNone');
    setNamed(null);
    setNear(at);
  };
  const find = async () => {
    const q = typed.trim();
    if (!q || asking) return;
    setSaid(null);
    const words = fromPlaceWords(q);
    // The name or the area of a shop, as it stands on our own list, before anybody is asked where a place is.
    const own = words ? [] : shopsNamed(open, q);
    if (own.length) return setNamed(own);
    setAsking('place');
    const at = words ?? (await doors.findPlace(q, link.country));
    setAsking(null);
    if (!at) return setSaid('order.shop.notFound');
    setNamed(null);
    setNear(at);
  };

  if (failed)
    return (
      <Said icon="offline" title={t('order.shop.failed')}>
        <Button variant="link" icon="refresh" full={false} onClick={onAgain}>
          {t('common.retry')}
        </Button>
      </Said>
    );
  if (!shops) return <p class="land__p" role="status">{t('order.shop.reading')}</p>;
  if (!open.length) return <Said icon="info" title={t('order.shop.none', { country: countryNameIn(link.country, locale) })} />;

  const pins = rows.filter((s) => s.location).map((s) => ({ id: s.did, label: s.shopName, point: s.location! }));
  const pick = (did: string) => {
    const shop = open.find((s) => s.did === did);
    if (shop) onPick(shop);
  };
  const map = { pins, onPick: pick, reference: near, label: t('order.shop.mapLabel') };
  const km = (s: ShopNear) => (s.km === undefined ? null : t('order.shop.km', { km: s.km.toLocaleString(locale, { maximumFractionDigits: s.km < 10 ? 1 : 0 }) }));

  return (
    <>
      <Button variant="outline" icon="pin" busy={asking === 'here'} onClick={() => void here()}>
        {t('order.shop.here')}
      </Button>
      <form
        class="ord__find"
        onSubmit={(e) => {
          e.preventDefault();
          void find();
        }}
      >
        <label class="field__label" for="ord-place">
          {t('order.shop.place')}
        </label>
        <div class="land__trackrow">
          <input id="ord-place" class="input" maxLength={120} autocomplete="street-address" value={typed} onInput={(e) => setTyped(e.currentTarget.value)} />
          <Button type="submit" variant="outline" icon="search" full={false} class="land__trackgo" busy={asking === 'place'} disabled={!typed.trim()}>
            {t('order.shop.find')}
          </Button>
        </div>
      </form>
      <p class="land__p" role="status">
        {asking === 'here' ? t('order.shop.finding') : said ? t(said) : near ? t('order.shop.nearest') : ''}
      </p>
      <div class="ord__looks">
        <Choice id="ord-look" label={t('order.shop.look')} labelHidden as="chips" value={look} onChange={(v) => setLook(v as 'list' | 'map')} options={[{ value: 'list', label: t('order.shop.list') }, { value: 'map', label: t('order.shop.map') }]} />
      </div>
      {look === 'map' ? (
        <>
          <p class="land__p">{t('order.shop.mapTip')}</p>
          {doors.example ? (
            <PlaceMapPlot {...map} />
          ) : (
            <>
              <PlaceMap {...map} nearest={near ? SHOPS_SHOWN : undefined} />
              <OsmCredit />
            </>
          )}
        </>
      ) : (
        // A list ordered anew starts at its first page.
        <Listing key={`${near?.lat}.${near?.lng}.${named?.length ?? ''}`} rows={rows} words={(s) => [s.shopName]} pageSize={SHOPS_SHOWN} searchFrom={Number.POSITIVE_INFINITY}>
          {(shown) => (
            <ul class="ord__shops">
              {shown.map((s) => (
                <li key={s.did}>
                  <button type="button" class="ord__shop" onClick={() => onPick(s)}>
                    <Icon name="home" size={24} />
                    <span class="ord__shopb">
                      <b><bdi>{s.shopName}</bdi></b>
                      <span><bdi>{shopWhere(s)}</bdi></span>
                      {km(s) || s.openNow === false ? <span>{[km(s), s.openNow === false ? t('order.shop.closed') : null].filter(Boolean).join(' · ')}</span> : null}
                    </span>
                    <Icon name="chevronRight" size={22} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Listing>
      )}
    </>
  );
}

/** What it costs to this shop, before anything is ordered. */
function PriceRows({ link, price }: { link: OrderLink; price: OrderPrice }) {
  const t = useT();
  const money = (v: number) => townPrice(v, price.currency);
  return (
    <>
      <div class="kv">
        <span>{t('order.price.goods')}</span>
        <b>{money(price.price)}</b>
      </div>
      <div class="kv">
        <span>{t('order.price.delivery')}</span>
        <b>{price.deliveryBy === 'seller' ? t('order.price.sellerPays', { seller: link.seller }) : money(price.delivery)}</b>
      </div>
      <div class="kv ord__total">
        <span>{t('order.price.total')}</span>
        <b>{money(price.total)}</b>
      </div>
      <p class="land__p">
        {t('order.price.when', { seller: link.seller })}
        {price.carrier ? ` ${t('order.price.carrier', { carrier: price.carrier })}` : ''}
      </p>
    </>
  );
}

export function OrderForm({ doors, code, link, onPlaced, onMoved }: { doors: OrderDoors; code: string; link: OrderLink; onPlaced: Placed; /** The link takes no orders any more: it is read again. */ onMoved: () => void }) {
  const t = useT();
  const example = doors.example;
  // What was typed before the phone threw the page away to read a text message.
  const first = useRef(example ? {} : heldDraft(code)).current;
  const [shops, setShops] = useState<OrderShop[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [shop, setShop] = useState<OrderShop | null>(null);
  const [price, setPrice] = useState<OrderPrice | null>(null);
  const [noPrice, setNoPrice] = useState<string | null>(null);
  const [name, setName] = useState(first.name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Their number is held back: whoever says it was not their fault writes to us. */
  const [held, setHeld] = useState(false);
  const p = usePhoneCode(doors, code, first);

  const readShops = async () => {
    setFailed(false);
    const r = await doors.shops(code);
    if (r.error || !Array.isArray(r.data)) return setFailed(true);
    setShops(r.data);
    const before = first.shopDid && shopsOf(r.data, link.country).find((s) => s.did === first.shopDid);
    if (before) setShop((now) => now ?? before);
  };
  useEffect(() => void readShops(), []);

  const asked = useRef(0);
  const readPrice = async (did: string): Promise<OrderPrice | null> => {
    const mine = ++asked.current;
    setPrice(null);
    setNoPrice(null);
    const r = await doors.price(code, did);
    if (mine !== asked.current) return null;
    if (r.error) {
      setNoPrice(refusalSentence(r.error));
      return null;
    }
    setPrice(r.data);
    return r.data;
  };
  useEffect(() => {
    if (shop) void readPrice(shop.did);
  }, [shop?.did]);

  useEffect(() => {
    if (!example) keepDraft(code, { shopDid: shop?.did ?? first.shopDid, name, phone: p.phone, via: p.via, sentAt: p.sentAt });
  }, [shop?.did, name, p.phone, p.via, p.sentAt]);

  const need: MessageKey | null = !shop ? 'order.you.needShop' : !price ? 'order.you.needPrice' : name.trim().length < 2 ? 'order.you.needName' : !p.valid ? 'order.you.needPhone' : null;

  /** What a refusal leads to: another shop, the link read again, or the sentence alone. */
  const refused = (e: SbgError) => {
    if (refusedField(e) === 'shopDid') {
      asked.current += 1;
      setShop(null);
      setPrice(null);
      void readShops();
    }
    if ((e.params as Record<string, unknown> | undefined)?.link) onMoved();
    setHeld(Boolean(pausedUntil(e)));
    setError(refusalSentence(e));
  };
  const send = async () => {
    if (need || p.sending) return;
    setError(null);
    setHeld(false);
    const no = await p.send();
    if (no) refused(no);
  };
  const order = async () => {
    if (need || busy || p.otp.length !== 6) return;
    setBusy(true);
    setError(null);
    setHeld(false);
    const r = await doors.place(code, { phone: normalizePhone(p.phone), otp: p.otp, name: name.trim(), shopDid: shop!.did, total: price!.total });
    if (r.data) {
      keepDraft(code, null);
      return onPlaced(r.data, r.data.order.shopDid === shop!.did ? shop : null);
    }
    if (r.error.code === 'PRICE_CHANGED') {
      const now = await readPrice(shop!.did);
      setBusy(false);
      return setError(now ? t('order.price.changed', { sum: townPrice(now.total, now.currency) }) : refusalSentence(r.error));
    }
    setBusy(false);
    // Wrong digits are typed again from the first box.
    if (r.error.code === 'OTP_INVALID' || r.error.code === 'OTP_LOCKED') p.setOtp('');
    refused(r.error);
  };

  return (
    <>
      <How link={link} />

      <section class="land__sec">
        <h2 class="land__h2">{t(shop ? 'order.shop.yours' : 'order.shop.title')}</h2>
        {shop ? (
          <>
            <ShopCard shop={shop} />
            <Button
              variant="link"
              icon="pin"
              full={false}
              disabled={busy}
              onClick={() => {
                asked.current += 1;
                setShop(null);
                setPrice(null);
                setNoPrice(null);
              }}
            >
              {t('order.shop.other')}
            </Button>
          </>
        ) : (
          <ShopChoice doors={doors} link={link} shops={shops} failed={failed} onAgain={() => void readShops()} onPick={setShop} />
        )}
      </section>

      {shop ? (
        <section class="land__sec" aria-live="polite">
          <h2 class="land__h2">{t('order.price.title')}</h2>
          {price ? (
            <PriceRows link={link} price={price} />
          ) : noPrice ? (
            <Said icon="warning" title={noPrice} alert>
              <Button variant="link" icon="refresh" full={false} onClick={() => void readPrice(shop.did)}>
                {t('common.retry')}
              </Button>
            </Said>
          ) : (
            <p class="land__p">{t('order.price.reading')}</p>
          )}
        </section>
      ) : null}

      <section class="land__sec">
        <h2 class="land__h2">{t('order.you.title')}</h2>
        <form
          class="ord__form"
          onSubmit={(e) => {
            e.preventDefault();
            void (p.sentAt ? order() : send());
          }}
        >
          {p.sentAt ? (
            <>
              <CodeBox doors={doors} p={p} busy={busy} onRefused={setError} />
              <Button
                variant="link"
                icon="edit"
                full={false}
                disabled={busy}
                onClick={() => {
                  setError(null);
                  p.forget();
                }}
              >
                {t('order.you.other')}
              </Button>
            </>
          ) : (
            <>
              <div class="field">
                <label class="field__label" for="ord-name">
                  {t('order.you.name')}
                </label>
                <input id="ord-name" class="input" maxLength={60} autocomplete="name" value={name} onInput={(e) => setName(e.currentTarget.value)} aria-describedby="ord-name-hint" />
                <p class="land__fine" id="ord-name-hint">
                  {t('order.you.nameHint', { seller: link.seller })}
                </p>
              </div>
              <PhoneBox doors={doors} p={p} country={link.country} hint={t('order.you.phoneHint', { seller: link.seller })} />
            </>
          )}
          {error ? (
            <Said icon="warning" title={error} alert>
              {held ? <WriteToUs topic="parcel" /> : null}
            </Said>
          ) : null}
          {link.limit && !held ? <ComeForIt limit={link.limit} /> : null}
          {p.sentAt ? (
            <Button type="submit" chevron={false} busy={busy} disabled={Boolean(need) || p.otp.length !== 6}>
              {price ? t('order.you.order', { sum: townPrice(price.total, price.currency) }) : t('order.price.reading')}
            </Button>
          ) : (
            <Button type="submit" chevron={false} busy={p.sending} disabled={Boolean(need)}>
              {t('home.join.phone.cta')}
            </Button>
          )}
          {need ? <p class="land__fine">{t(need)}</p> : null}
        </form>
        <p class="land__fine">{t('order.you.keptMany', { days: KEPT_DAYS })}</p>
        <p class="pg__links">
          <a class="land__link" href={PRIVACY_PATH}>
            {t('front.foot.data')}
            <Icon name="chevronRight" size={18} />
          </a>
        </p>
      </section>
    </>
  );
}

/** They ordered here before: the number and its code open that order, on this phone too. */
export function OrderAgain({ doors, code, country, over, onPlaced, onBack }: { doors: OrderDoors; code: string; country?: string; /** It was open here until now, and the number is asked again. */ over: boolean; onPlaced: Placed; onBack?: () => void }) {
  const t = useT();
  const p = usePhoneCode(doors, code, {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  const go = async () => {
    if (busy || p.sending) return;
    setError(null);
    if (!p.sentAt) {
      const no = p.valid ? await p.send() : null;
      return no ? setError(refusalSentence(no)) : undefined;
    }
    if (p.otp.length !== 6) return;
    setBusy(true);
    const r = await doors.place(code, { phone: normalizePhone(p.phone), otp: p.otp });
    if (r.data) return onPlaced(r.data, null);
    setBusy(false);
    const field = refusedField(r.error);
    // The number is right and holds no open order: the server then asks for what a new order needs.
    setError(field === 'name' || field === 'shopDid' ? t('order.again.none') : refusalSentence(r.error));
  };
  return (
    <section class="land__sec">
      <h2 class="land__h2" ref={title} tabIndex={-1}>
        {t('order.again.title')}
      </h2>
      <p class="land__p">{t(over ? 'order.again.over' : 'order.again.note')}</p>
      <form
        class="ord__form"
        onSubmit={(e) => {
          e.preventDefault();
          void go();
        }}
      >
        {p.sentAt ? <CodeBox doors={doors} p={p} busy={busy} onRefused={setError} /> : <PhoneBox doors={doors} p={p} country={country} />}
        {error ? <Said icon="warning" title={error} alert /> : null}
        <Button type="submit" chevron={false} busy={busy || p.sending} disabled={p.sentAt ? p.otp.length !== 6 : !p.valid}>
          {t(p.sentAt ? 'order.you.openMine' : 'home.join.phone.cta')}
        </Button>
      </form>
      {onBack ? (
        <Button variant="link" icon="chevronLeft" full={false} onClick={onBack}>
          {t('order.again.back')}
        </Button>
      ) : null}
    </section>
  );
}
