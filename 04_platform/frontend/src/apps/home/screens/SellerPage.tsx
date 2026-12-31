import { useState } from 'preact/hooks';
import { EXAMPLE_PAGE } from '../../../shared/exampleSeller';
import { addEnglish, formatDate, getLocale, useT, wordsOf } from '../../../shared/i18n';
import { enOrder } from '../../../shared/i18n/catalogs/en.order';
import { countryNamer } from '../../../shared/lineZones';
import { Icon } from '../../../shared/ui';
import type { ProfileView } from '../api';
import { linkPhoto, orderPath } from '../order';
import { examplePhoto } from '../orderExample';
import { pathIn, splitLocale } from '../sitePaths';
import { townPrice } from '../townPrice';
import { BackToStore, FROM_STORE, Said, fromStorePage } from './OrderParts';
import '../pages.css';
import './order.css';

// The words of the page of an order link: this is what it stands on.
addEnglish(enOrder);
wordsOf('order');

type Thing = NonNullable<ProfileView['sale']>['links'][number];

/**
 * 2026-12-30 — THE PAGE OF SOMEBODY WHO SELLS IN A CHAT, at /@hana-fashion (the owner: "she has a simple storefront with us"): who they are, that
 * one of us looked at their ID and when, and what they sell now, each opening where it is ordered. No basket and no search: they agree with
 * their buyer in the chat, and this is what they put in their profile. What they agreed with one buyer alone is not on it.
 */
export function SellerPage({ page: p }: { page: ProfileView }) {
  const t = useT();
  const { sale } = p;
  if (!sale) return null;
  const seller = p.name;
  const example = p.handle === EXAMPLE_PAGE;
  return (
    <article class="land pg ord">
      <BackToStore example={example} />
      {example ? <p class="ord__example">{t('order.page.example')}</p> : null}
      <header class="pg__head">
        <h1 class="land__title">
          <bdi>{seller}</bdi>
        </h1>
        <p class="ord__seller">
          <bdi dir="ltr">@{p.handle}</bdi>
          {p.country ? <span>· {countryNamer(getLocale())(p.country)}</span> : null}
        </p>
        <p class="ord__seller">
          <Icon name="badge" size={20} />
          <span>{t('order.page.idSeen', { seller, date: formatDate(sale.idSeenAt, { dateStyle: 'long' }) })}</span>
        </p>
      </header>
      {sale.takes ? null : (
        <Said icon="pause" title={t('order.page.off', { seller })}>
          <p>{t('order.page.noneNote', { seller })}</p>
        </Said>
      )}
      {sale.links.length ? (
        <section class="ord__now" aria-labelledby="seller-now">
          <h2 class="land__h2" id="seller-now">
            {t('order.page.now')}
          </h2>
          <ul class="ord__goods">
            {sale.links.map((l) => (
              <Goods key={l.code} thing={l} page={p.handle} />
            ))}
          </ul>
        </section>
      ) : sale.takes ? (
        <Said icon="bag" title={t('order.page.none')}>
          <p>{t('order.page.noneNote', { seller })}</p>
        </Said>
      ) : null}
      <section class="land__sec">
        <h2 class="land__h2">{t('order.page.how')}</h2>
        <ul class="ord__points">
          <li>{t('order.page.how1')}</li>
          <li>{t('order.how.money', { seller })}</li>
          <li>{t('order.how.never')}</li>
        </ul>
      </section>
    </article>
  );
}

/** One thing: its photo, what it is and the price. All of it is the link. */
function Goods({ thing: l, page }: { thing: Thing; page: string }) {
  const t = useT();
  const [gone, setGone] = useState(false);
  return (
    <li>
      <a class="ord__good" href={`${pathIn(splitLocale(location.pathname).locale, orderPath(l.code, page))}${page !== EXAMPLE_PAGE && fromStorePage() ? `?${FROM_STORE}` : ''}`}>
        {gone ? (
          <span class="ord__goodpic" aria-hidden="true">
            <Icon name="bag" size={40} />
          </span>
        ) : (
          <img class="ord__goodpic" src={examplePhoto(l.code) ?? linkPhoto(l.code)} alt="" loading="lazy" onError={() => setGone(true)} />
        )}
        <span class="ord__goodb">
          <b class="ord__goodt">
            <bdi>{l.what}</bdi>
          </b>
          <span class="ord__goodp">{townPrice(l.price, l.currency)}</span>
          {l.left === 1 ? <span>{t('order.page.last')}</span> : null}
          <span class="ord__goodgo">
            {t('order.page.order')} <Icon name="chevronRight" size={20} />
          </span>
        </span>
      </a>
    </li>
  );
}
