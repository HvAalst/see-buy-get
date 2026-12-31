import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { computerLink, type ComputerSignedIn } from '../../../shared/account/computers';
import { useComputerCode } from '../../../shared/account/ComputerSignIn';
import { leaveStoreSignIn } from '../../../shared/account/storeSignIn';
import { EXAMPLE_PAGE } from '../../../shared/exampleSeller';
import type { GeoPoint } from '../../../shared/geo';
import { addEnglish, formatDate, formatNumber, getLocale, useT, wordsOf } from '../../../shared/i18n';
import { enComputer } from '../../../shared/i18n/catalogs/en.computer';
import { enOrder } from '../../../shared/i18n/catalogs/en.order';
import { enSelling } from '../../../shared/i18n/catalogs/en.selling';
import { useIsComputer } from '../../../shared/isComputer';
import { qrMatrix, qrPath } from '../../../shared/qr';
import { tvCodeSaid } from '../../../shared/tv/tvCode';
import { Icon } from '../../../shared/ui';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { QrBlock } from '../../../shared/ui/QrBlock';
import { fetchTownPrices, homeConfig, type TownPrices } from '../api';
import { countryNamer } from '../countryChoices';
import { askPhone } from '../near';
import { linkPhoto, orderPath, reportThing } from '../order';
import { PLACES, countryHere, exampleAsked, exampleGoods, examplePhoto } from '../orderExample';
import { forPath } from '../pages';
import { currentAddress } from '../prerendered';
import { guessCountry } from '../quote';
import { fetchForSale, keepSeen, leastDelivery, pickGoods, seenGoods, sellersOf, wantsMore, SHOWN, type ForSale, type ForSaleView } from '../selling';
import { pathIn, splitLocale } from '../sitePaths';
import { townPrice } from '../townPrice';
import { ReportSheet } from './ReportSheet';
import './selling.css';

addEnglish(enSelling);
addEnglish(enOrder);
addEnglish(enComputer);
wordsOf('selling', 'order', 'computer');

export interface SellingProps {
  /** What the page asks of others: a test hands its own. */
  forSale?: typeof fetchForSale;
  prices?: typeof fetchTownPrices;
  guess?: () => Promise<string | undefined>;
  /** The phone's position, asked only when the visitor taps for it. Never a pretend one. */
  locate?: () => Promise<GeoPoint | null>;
  /** That something here is not right: the photo and the name go to one of us. */
  report?: typeof reportThing;
}

/**
 * 2026-12-31 — OUR PAGE ABOUT SELLING, at /store/ (the owner: "I would rather that it opened with the QR sign in as well. besides, it could show an
 * overview of chat sellers near the user ... It should not entirely take away the attention of the core business ... the focus of that landingpage
 * would be more in the 'How does it work' with real examples"). Before it the address opened the front page.
 *
 * Four parts, in the owner's order: a few words and the way in; one sale told step by step, with who has the parcel and what it costs; four things
 * for sale, by chance; three short answers. The story's money is a country's own, the same as on the buyer's example page it opens.
 *
 * WHERE NOBODY SELLS YET the example's three things stand there, and it says that they are an example: never a made-up seller as a real one.
 */
export function SellingScreen({ forSale = fetchForSale, prices = fetchTownPrices, guess = guessCountry, locate = askPhone, report = reportThing }: SellingProps) {
  // The first frame is the built page's: by the language alone. Then the country the address asks for, or the visitor's.
  const [land, setLand] = useState(countryHere);
  const [found, setFound] = useState<{ country: string; view: ForSaleView } | null>(null);
  useEffect(() => {
    let on = true;
    const asked = exampleAsked(globalThis.location?.search ?? '');
    if (asked) {
      setLand(asked);
      return;
    }
    void guess().then(async (country) => {
      if (!on || !country) return;
      if (PLACES[country]) setLand(country);
      const r = await forSale(country);
      if (on && r.data?.items.length) setFound({ country, view: r.data });
    });
    return () => {
      on = false;
    };
  }, []);
  return (
    <div class="sell">
      <Top />
      <How land={land} />
      {found ? <Goods key={found.country} country={found.country} first={found.view} forSale={forSale} prices={prices} locate={locate} report={report} /> : <ExampleGoods land={land} />}
      <Asked />
    </div>
  );
}

/** An address of ours in the language this page is read in. */
const here = (path: string): string => pathIn(splitLocale(currentAddress()).locale, path);

/* ------------------------------------------------------------------------------------------------------- the way in -- */

function Top() {
  const t = useT();
  return (
    <section>
      <div class="pub__in sell__topin">
        <div>
          <h1 class="sell__h1">{t('selling.title')}</h1>
          <p class="sell__lede">{t('selling.lede')}</p>
          <p class="sell__acts">
            <a class="pbtn pbtn--primary" href="/?join=vendor" data-tap="join-vendor">
              {t('selling.start')}
            </a>
            {/* On a computer the whole box beside it is the way in. */}
            <a class="pbtn sell__onphone" href="/vendor/" data-tap="signin">
              {t('selling.signIn')}
            </a>
          </p>
        </div>
        <Door />
      </div>
    </section>
  );
}

/**
 * On a computer alone (selling.css hides it from a phone, which is what scans): the same code the Store app shows beside its own sign-in. It is
 * asked for only once the page is up, so the built page and the first frame hold its place and no code.
 */
function Door() {
  const t = useT();
  const computer = useIsComputer();
  const [up, setUp] = useState(false);
  useEffect(() => setUp(true), []);
  return (
    <div class="sell__door">
      <div class="sell__code">{up && computer ? <DoorCode /> : null}</div>
      <div>
        <h2 class="sell__h3">{t('computer.signIn.title')}</h2>
        <p class="sell__doorp">{t('selling.door.how')}</p>
        <p class="sell__or">
          <a href="/vendor/?signin=phone" data-tap="signin">
            <Icon name="phone" size={20} /> {t('selling.door.phone')}
          </a>
          <a href="/vendor/?signin=email" data-tap="signin">
            <Icon name="mail" size={20} /> {t('selling.door.email')}
          </a>
        </p>
      </div>
    </div>
  );
}

function DoorCode() {
  const t = useT();
  const enter = (c: ComputerSignedIn) => {
    // Where this browser keeps nothing the Store app opens at its own sign-in, which shows a code as well.
    leaveStoreSignIn(c);
    location.assign('/vendor/');
  };
  const { shows, noSignal, again } = useComputerCode(homeConfig(), 'vendor', enter);
  return (
    <>
      {shows.at === 'code' ? (
        <>
          <QrBlock value={computerLink({ origin: location.origin, pathname: '/vendor/' }, shows.code)} size={168} label={t('computer.signIn.qr', { app: 'Store' })} />
          <p class="sell__letters" dir="ltr" aria-label={t('computer.codeAria', { code: shows.code.split('').join(' ') })}>
            {tvCodeSaid(shows.code)}
          </p>
        </>
      ) : shows.at === 'paused' ? (
        <>
          <p>{t('computer.signIn.paused')}</p>
          <button type="button" class="pbtn" onClick={again}>
            {t('computer.signIn.again')}
          </button>
        </>
      ) : (
        <p role="status">{t(shows.at === 'opening' ? 'computer.signIn.opening' : 'computer.signIn.asking')}</p>
      )}
      {noSignal ? <p role="status">{t('computer.signIn.noSignal')}</p> : null}
    </>
  );
}

/* ---------------------------------------------------------------------------------------------------- how it works -- */

/** Where in the example's town the two shops are, and what is paid with there: a name of its own, said as it is. The Netherlands: "her bank app". */
const STREETS: Record<string, { from: string; to: string; way?: string; am?: readonly [string, string] }> = {
  KE: { from: 'Westlands', to: 'Kilimani', way: 'M-Pesa' },
  ET: { from: 'Piassa', to: 'Bole', way: 'Telebirr', am: ['ፒያሳ', 'ቦሌ'] },
  NL: { from: 'Overvecht', to: 'Lombok' },
};
/** The story's clock: a Monday, a Tuesday and a Wednesday, said as the reader's language says them. */
const at = (iso: string): string => formatDate(`2026-11-${iso}:00Z`, { weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });

interface Step {
  /** Who has the dress: still being talked about, or with us. The line under the pictures says it by its shape. */
  ours: boolean;
  when: string;
  head: string;
  text: string;
  money?: string;
  pic: ComponentChildren;
}

function How({ land }: { land: string }) {
  const t = useT();
  const [web, setWeb] = useState(false);
  const { price, delivery, currency } = PLACES[land]!;
  const street = STREETS[land]!;
  const [from, to] = (getLocale() === 'am' && street.am) || [street.from, street.to];
  const goods = townPrice(price, currency);
  const ship = townPrice(delivery, currency);
  const both = townPrice(price + delivery, currency);
  const road: Step = { ours: true, when: at('03T11:15'), head: t('selling.road'), text: t('selling.roadSub', { from, to }), pic: <Art of="bike" /> };
  const shops = (title: string) => (
    <div class="sell__screen">
      <b>{title}</b>
      <span class="sell__row sell__row--on">
        <span>✓ Amani Shop</span> <span>{t('order.shop.km', { km: formatNumber(0.4) })}</span>
      </span>
      <span class="sell__row">
        <span>Lulu Shop</span> <span>{t('order.shop.km', { km: formatNumber(1.2) })}</span>
      </span>
      <span>{t('selling.goods.delivery', { price: ship })}</span>
    </div>
  );
  const dress = examplePhoto(exampleGoods(land)[0]!.code);
  const steps: Step[] = web
    ? [
        { ours: false, when: at('02T10:20'), head: t('selling.web.order'), text: t('selling.web.orderSub'), money: t('selling.pays', { price: both }), pic: shops(t('selling.web.where')) },
        { ours: false, when: at('02T14:00'), head: t('selling.web.label'), text: t('selling.web.labelSub'), pic: <Label /> },
        { ours: true, when: at('02T17:40'), head: t('selling.web.handIn'), text: t('selling.web.handInSub', { from }), money: t('selling.web.handInMoney', { price: ship }), pic: <Art of="shop" /> },
        road,
        { ours: true, when: at('04T18:05'), head: t('selling.web.collect'), text: t('selling.web.collectSub'), pic: <img class="sell__art" src={dress} alt="" loading="lazy" /> },
      ]
    : [
        {
          ours: false,
          when: at('02T10:20'),
          head: t('selling.chat.agree'),
          text: t('selling.chat.agreeSub'),
          pic: (
            <div class="sell__chat">
              <span class="sell__say">{t('selling.chat.ask')}</span>
              <span class="sell__say sell__say--me">{t('selling.chat.answer')}</span>
              <span class="sell__say sell__say--me sell__say--link">
                <img src={dress} alt="" loading="lazy" />
                <span>
                  <b>{t('order.example.what')}</b> {goods}
                </span>
              </span>
            </div>
          ),
        },
        { ours: false, when: at('02T10:26'), head: t('selling.chat.choose'), text: t('selling.chat.chooseSub'), pic: shops(t('selling.chat.where')) },
        { ours: true, when: at('02T17:40'), head: t('selling.chat.handIn'), text: t('selling.chat.handInSub', { from }), money: t('selling.chat.handInMoney', { price: ship }), pic: <Art of="shop" /> },
        road,
        { ours: true, when: at('04T18:05'), head: t('selling.chat.look'), text: street.way ? t('selling.chat.lookSub', { way: street.way }) : t('selling.chat.lookBank'), money: t('selling.pays', { price: both }), pic: <Art of="look" /> },
      ];
  return (
    <section class="sell__how" aria-labelledby="selling-how">
      <div class="pub__in">
        <h2 class="sell__h2" id="selling-how">
          {t('selling.how.title')}
        </h2>
        <p class="sell__lede">{t(web ? 'selling.how.introWeb' : 'selling.how.introChat')}</p>
        <div class="sell__pick" role="group" aria-label={t('selling.how.which')}>
          {([false, true] as const).map((w) => (
            <button key={String(w)} type="button" aria-pressed={web === w} onClick={() => setWeb(w)} data-tap="how">
              {t(w ? 'selling.how.web' : 'selling.how.chat')}
            </button>
          ))}
        </div>
        <ol class="sell__story">
          {steps.map((s, i) => (
            <li key={s.head} class="sell__step">
              {/* The picture says nothing the words under it do not. */}
              <div class="sell__pic" aria-hidden="true">
                {s.pic}
              </div>
              <div class={`sell__node${s.ours ? ' sell__node--ours' : ''}`} aria-hidden="true">
                <span>{formatNumber(i + 1)}</span>
              </div>
              <div class="sell__said">
                <p class="sell__when">{s.when}</p>
                <h3 class="sell__h3">{s.head}</h3>
                <p>{s.text}</p>
                {s.money ? <p class="sell__money">{s.money}</p> : null}
              </div>
            </li>
          ))}
        </ol>
        <div class="sell__sum">
          <p>
            <b>{goods}</b> <span>{t(web ? 'selling.sum.web' : 'selling.sum.chat')}</span>
          </p>
          <p>
            <b>{ship}</b> <span>{t('selling.sum.delivery')}</span>
          </p>
        </div>
        <p class="sell__fine">{t('selling.how.example')}</p>
        <p class="sell__acts">
          {web ? (
            <a class="pbtn" href={here(forPath('stores'))}>
              {t('selling.try.web')}
            </a>
          ) : (
            <>
              <a class="pbtn" href={here(`/order/?example=${land}`)} data-tap="how">
                {t('selling.try.buyer')}
              </a>
              <a class="pbtn" href={`/vendor/?practice=first-sale&country=${land}&currency=${currency}`} data-tap="how">
                {t('selling.try.practice')}
              </a>
            </>
          )}
        </p>
      </div>
    </section>
  );
}

/** The site's own line drawings: the shop with its counter, the bicycle that brings it, and the opened box beside a phone that says it is paid. */
const DRAWN = {
  shop: (
    <>
      <path class="sell__floor" d="M12 104H148" />
      <rect class="sell__paper" x="30" y="34" width="100" height="70" />
      <path class="sell__sand" d="M24 24H136V37Q126.7 47 117.3 37Q108 47 98.7 37Q89.3 47 80 37Q70.7 47 61.3 37Q52 47 42.7 37Q33.3 47 24 37Z" />
      <circle class="sell__paper" cx="98" cy="58" r="7" />
      <path class="sell__sand" d="M86 76L87 70C88 66 92 65 98 65C104 65 108 66 109 70L110 76" />
      <rect class="sell__paper" x="34" y="74" width="92" height="30" />
      <rect class="sell__box" x="46" y="56" width="28" height="18" />
      <path d="M60 56V74" />
    </>
  ),
  bike: (
    <>
      <path class="sell__floor" d="M12 104H148" />
      <circle class="sell__wheel" cx="42" cy="88" r="15" />
      <circle class="sell__wheel" cx="120" cy="88" r="15" />
      <circle class="sell__paper" cx="42" cy="88" r="5" />
      <circle class="sell__paper" cx="120" cy="88" r="5" />
      <path d="M42 88L62 64H96L120 88M62 64L74 80H98L106 66M106 66L112 46H122" />
      <path d="M66 60H92" />
      <rect class="sell__box" x="30" y="38" width="30" height="24" />
    </>
  ),
  look: (
    <>
      <path class="sell__floor" d="M10 104H150" />
      <path class="sell__box" d="M20 62H84V104H20Z" />
      <path class="sell__sand" d="M20 62L8 46H40L52 62M84 62L98 46H66L52 62" />
      <path class="sell__paper" d="M40 58C40 40 46 32 52 32C58 32 64 40 64 58" />
      <rect class="sell__paper" x="108" y="30" width="38" height="70" rx="6" />
      <path d="M118 62L125 70L137 54M121 92H133" />
    </>
  ),
} as const;

function Art({ of }: { of: keyof typeof DRAWN }) {
  return (
    <svg class={`sell__art${of === 'bike' ? ' sell__art--goes' : ''}`} viewBox="0 0 160 120">
      {DRAWN[of]}
    </svg>
  );
}

const LABEL_CODE = qrMatrix('SEEBUYGET', { ecc: 'L' });
function Label() {
  return (
    <div class="sell__label">
      <svg viewBox={`0 0 ${LABEL_CODE.length} ${LABEL_CODE.length}`}>
        <path d={qrPath(LABEL_CODE)} />
      </svg>
      <b>AMANI SHOP</b>
      <span>1 / 1</span>
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------------- for sale -- */

function Goods({ country, first, forSale, prices, locate, report }: { country: string; first: ForSaleView; forSale: typeof fetchForSale; prices: typeof fetchTownPrices; locate: () => Promise<GeoPoint | null>; report: typeof reportThing }) {
  const t = useT();
  const [telling, setTelling] = useState(false);
  const [view, setView] = useState(first);
  const [shown, setShown] = useState<ForSale[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [table, setTable] = useState<TownPrices[]>([]);
  const place = useRef<GeoPoint | undefined>(undefined);
  const live = useRef(true);

  const show = (v: ForSaleView) => {
    const next = pickGoods(v.items, seenGoods());
    keepSeen(next);
    setView(v);
    setShown(next);
  };
  useEffect(() => {
    show(first);
    // What a delivery costs at least, from the same list as the town pages: only where somebody sells with the delivery on top.
    if (first.items.some((g) => g.deliveryBy === 'buyer')) void prices().then((r) => live.current && r.data && setTable(r.data.items));
    return () => {
      live.current = false;
    };
  }, []);

  const others = async () => {
    setNote(null);
    if (!wantsMore(view.items, seenGoods())) return show(view);
    setBusy(true);
    const r = await forSale(country, place.current);
    if (!live.current) return;
    setBusy(false);
    show(r.data?.items.length ? r.data : view);
  };
  const mine = async () => {
    setBusy(true);
    setNote(t('selling.goods.asking'));
    const at = await locate();
    const r = at ? await forSale(country, at) : null;
    if (!live.current) return;
    setBusy(false);
    if (!r) return setNote(t('selling.goods.noPlace'));
    if (r.error || !r.data) return setNote(r.error ? refusalSentence(r.error) : null);
    if (!r.data.near) return setNote(t('selling.goods.noneNear'));
    place.current = at!;
    setNote(null);
    show(r.data);
  };

  const sellers = useMemo(() => sellersOf(view.items), [view]);
  const name = countryNamer(getLocale())(country);
  const delivery = (g: ForSale): string => {
    if (g.deliveryBy === 'seller') return t('selling.goods.included');
    const least = leastDelivery(table, country, g.currency, g.size);
    return least === undefined ? t('selling.goods.onTop') : t('selling.goods.from', { price: townPrice(least, g.currency) });
  };
  return (
    <Shelf title={view.near ? t('selling.goods.near') : t('selling.goods.in', { country: name })} note={t('selling.goods.note')}>
      <ul class="sell__goods">
        {shown.map((g) => (
          <Thing key={g.code} href={here(orderPath(g.code, g.page))} photo={linkPhoto(g.code)} what={g.what} price={townPrice(g.price, g.currency)} seller={g.seller} delivery={delivery(g)} />
        ))}
      </ul>
      <p class="sell__acts">
        {view.items.length > SHOWN ? (
          <button type="button" class="pbtn" disabled={busy} onClick={() => void others()}>
            {t('selling.goods.more')}
          </button>
        ) : null}
        {view.near ? null : (
          <button type="button" class="pbtn" disabled={busy} onClick={() => void mine()} data-tap="near">
            <Icon name="pin" size={20} /> {t('selling.goods.mine')}
          </button>
        )}
      </p>
      <p class="sell__note" role="status">
        {note}
      </p>
      {sellers.length ? (
        <div class="sell__sellers">
          <h3 class="sell__h3">{view.near ? t('selling.goods.sellersNear') : t('selling.goods.sellersIn', { country: name })}</h3>
          <ul>
            {sellers.map((s) => (
              <li key={s.page}>
                <a href={here(`/@${s.page}`)}>
                  <Icon name="bag" size={20} /> <bdi>{s.name}</bdi>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p class="sell__fine">
        <button type="button" class="sell__tell" onClick={() => setTelling(true)} data-tap="help">
          {t('selling.goods.tell')}
        </button>
      </p>
      {telling && shown.length ? <ReportSheet things={shown} report={report} onClose={() => setTelling(false)} /> : null}
    </Shelf>
  );
}

/** Nobody sells here yet, or the address asks for the example: the example's three things, said to be one. Each opens the buyer's example page. */
function ExampleGoods({ land }: { land: string }) {
  const t = useT();
  const { delivery, currency } = PLACES[land]!;
  return (
    <Shelf title={t('selling.goods.exampleTitle')} note={t('selling.goods.exampleNote')}>
      <ul class="sell__goods">
        {exampleGoods(land).map((g) => (
          <Thing key={g.code} href={here(orderPath(g.code, EXAMPLE_PAGE))} photo={examplePhoto(g.code)!} what={g.what} price={townPrice(g.price, currency)} seller="Hana Fashion" delivery={t('selling.goods.delivery', { price: townPrice(delivery, currency) })} />
        ))}
      </ul>
    </Shelf>
  );
}

function Shelf({ title, note, children }: { title: string; note: string; children: ComponentChildren }) {
  return (
    <section class="sell__near" aria-labelledby="selling-goods">
      <div class="pub__in">
        <h2 class="sell__h2 sell__h2--small" id="selling-goods">
          {title}
        </h2>
        <p class="sell__fine">{note}</p>
        {children}
      </div>
    </section>
  );
}

/** One thing: its photo, what it is, the price, whose it is and what bringing it costs. All of it is the link. */
function Thing({ href, photo, what, price, seller, delivery }: { href: string; photo: string; what: string; price: string; seller: string; delivery: string }) {
  const [gone, setGone] = useState(false);
  return (
    <li>
      <a class="sell__good" href={href}>
        {gone ? (
          <span class="sell__goodpic" aria-hidden="true">
            <Icon name="bag" size={36} />
          </span>
        ) : (
          <img class="sell__goodpic" src={photo} alt="" loading="lazy" onError={() => setGone(true)} />
        )}
        <span class="sell__goodb">
          <b>
            <bdi>{what}</bdi>
          </b>
          <span class="sell__goodp">{price}</span>
          <span>
            <bdi>{seller}</bdi>
          </span>
          <span>{delivery}</span>
        </span>
      </a>
    </li>
  );
}

/* ---------------------------------------------------------------------------------------------------- good to know -- */

function Asked() {
  const t = useT();
  return (
    <section class="sell__ask" aria-labelledby="selling-ask">
      <div class="pub__in">
        <h2 class="sell__h2 sell__h2--small" id="selling-ask">
          {t('selling.ask.title')}
        </h2>
        <dl>
          {([['selling.ask.q1', 'selling.ask.a1'], ['selling.ask.q2', 'selling.ask.a2'], ['selling.ask.q3', 'selling.ask.a3']] as const).map(([q, a]) => (
            <div key={q}>
              <dt>{t(q)}</dt>
              <dd>{t(a)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
