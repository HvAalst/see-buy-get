import { useEffect, useState } from 'preact/hooks';
import { addEnglish, readerLocale, useT } from '../i18n';
import { enShopWeek } from '../i18n/catalogs/en.shop-week';
import { clockNamed, closureDaysSaid, closuresWithin, readerClock, saysHours, weekRows, type ShopWeekCard } from '../shopWeek';

// Its own words, added as its file loads (en.shop-week.ts): a page that never shows a shop's week never downloads them. Not in the
// shared parts' index on purpose: whatever imports that index would carry these words into its first download.
addEnglish(enShopWeek);

const FOLD = 'min-height:44px;padding:10px 0;cursor:pointer;font-weight:600';

export interface ShopWeekProps {
  card: ShopWeekCard;
  /** Fold it under a line that opens it ("Opening hours"), where many shops are listed. */
  fold?: boolean;
  /** The moment to read today by; a test hands its own. Otherwise now, once the page is the browser's (never at build time). */
  now?: number;
  /** The reader's own clock; a test hands its own. Otherwise the browser's. */
  reader?: string;
}

/**
 * 2026-12-17 — A SHOP'S WHOLE WEEK, wherever the public reads one shop (the owner: "Fix the opening hours"; shared/shopWeek.ts says
 * the rules). Sunday to Saturday, each day its hours or "Closed", today marked in words; its clock named to a reader on another;
 * the closures it planned within a fortnight by their dates. Nothing where it set no hours and planned no closure.
 *
 * Today is read only in the browser: a page built for search engines is read on other days, so the build draws the week without
 * it, and the browser marks it as it takes the page over.
 */
export function ShopWeek({ card, fold, now: given, reader: givenReader }: ShopWeekProps) {
  const t = useT();
  const [now, setNow] = useState<number | null>(given ?? null);
  useEffect(() => {
    if (given === undefined) setNow(Date.now());
  }, [given]);
  if (!saysHours(card, now)) return null;
  const locale = readerLocale();
  // A period past midnight said in words on the day it opens ("18:00 – 02:00 the next day"): never read as closing before it opens.
  const rows = weekRows(card, now, locale, (from, to) => t('shopWeek.nextDay', { from, to }));
  // The reader's clock is known only in the browser: the build names the shop's clock always.
  const clock = rows.length ? clockNamed(card.clock, locale, now ?? Date.now(), now === null ? undefined : (givenReader ?? readerClock())) : null;
  const closures = now === null ? [...(card.closedDays ?? [])] : closuresWithin(card.closedDays ?? [], card.clock, now);
  const body = (
    <>
      {rows.length ? (
        <div role="list" aria-label={t('shopWeek.title')}>
          {rows.map((r) => (
            <div key={r.day} class="kv" role="listitem" aria-current={r.today ? 'date' : undefined}>
              {r.today ? (
                <span>
                  <strong>{r.name}</strong> · {t('shopWeek.today')}
                </span>
              ) : (
                <span>{r.name}</span>
              )}
              <b>{r.closedOn ? t('shopWeek.closedOn', { date: closureDaysSaid({ from: r.closedOn, to: r.closedOn }, locale) }) : (r.hours ?? t('shopWeek.closed'))}</b>
            </div>
          ))}
        </div>
      ) : null}
      {clock ? <p class="card__note">{t('shopWeek.clock', { clock })}</p> : null}
      {closures.map((c) => (
        <p key={c.from} class="hint">
          {t('shopWeek.closedDays', { days: closureDaysSaid(c, locale) })}
        </p>
      ))}
    </>
  );
  if (fold) {
    // Its look carried with it (a line a thumb can open), so no page that never folds a week loads a rule for it.
    return (
      <details>
        <summary style={FOLD}>{t('shopWeek.title')}</summary>
        {body}
      </details>
    );
  }
  return (
    <section aria-label={t('shopWeek.title')}>
      <h3 class="t-card">{t('shopWeek.title')}</h3>
      {body}
    </section>
  );
}
