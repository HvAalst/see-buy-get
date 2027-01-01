import { useEffect, useState } from 'preact/hooks';
import { useLocale, useT } from '../../../shared/i18n';
import { currencyNameIn } from '../../../shared/currencies';
import { countryNameIn } from '../../../shared/documents/documents';
import { useBringIntoSight } from '../../../shared/soughtBox';
import { Icon, Listing, refusalSentence } from '../../../shared/ui';
import { handWants, type RateStep } from '../exchangeRateSteps';
import { BANKS_CREDIT, FROM_TAG, MARKET_CREDIT, besideLine, feedLines, moveLine, rateRowId, rateShown, sourceLine, troubleLine, untilLine, wantsLooking, type RateList, type RateView } from '../exchangeRates';
import { ConsoleFold } from '../ConsoleFold';
import type { TowerActions, TowerState } from '../useTowerApp';
import { stamp } from '../stamp';
import { Queue } from '../Queue';
import { ExchangeRateSteps, begunRate } from './ExchangeRateSteps';

/**
 * 2026-12-24 — EXCHANGE RATES (the owner: "If exchange is automated then build it"; backend exchange-rates.service.ts). The rates every price
 * between two currencies stands on are read by themselves twice a day; this is where staff who keep the money see them, for the money of the
 * countries they work in and no other. What waits on a person stands first: a rate a colleague asked for, a figure that was read and not
 * used, one nobody confirms any more. A rate may be set by hand, by two people, and the daily one taken up again by one.
 * `asked`: the currency a staff notice opened (`?go=fxrates&rate=KES`), or the steps of a country that has no rate yet.
 *
 * 2027-01-01 — what is DONE with a rate is done step by step (ExchangeRateSteps.tsx), one currency at a time; this page says how each stands,
 * and its one button says what waits there. Before, a colleague's figure was approved from its row, with nothing said of what it changed; and
 * seven columns put that button past the edge of a laptop's screen, so what has to be read in full, the changes too, is in the steps.
 */
export function ExchangeRatesScreen({ state, actions, asked }: { state: TowerState; actions: TowerActions; asked?: { currency: string; seq: number } | null }) {
  const t = useT();
  const client = actions.client();
  const locale = useLocale();
  const [list, setList] = useState<RateList | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [open, setOpen] = useState<{ currency: string; step?: RateStep; seq: number } | null>(null);
  const by = state.who?.name ? { by: state.who.name } : {};

  useEffect(() => {
    if (!client) return;
    let live = true;
    void client.api.exchangeRates().then((r) => {
      if (!live) return;
      if (r.error) return setFailed(refusalSentence(r.error));
      setFailed(null);
      setList(r.data as unknown as RateList);
    });
    return () => {
      live = false;
    };
    // The country picked at the top narrows the list the server gives.
  }, [client, state.picked, asked?.seq]);

  // A notice, or a country that waits for its rate, opens that currency's steps at what waits.
  useEffect(() => {
    if (asked) setOpen((was) => ({ currency: asked.currency, seq: (was?.seq ?? 0) + 1 }));
  }, [asked?.seq]);

  const nameOf = (code: string) => currencyNameIn(code, locale);
  const countryOf = (code: string) => countryNameIn(code, locale);
  const items = list?.items ?? [];
  // What waits on a person first; otherwise as the server gives them.
  const ours = [...items.filter((v) => v.countries.length > 0)].sort((a, b) => Number(wantsLooking(b)) - Number(wantsLooking(a)));
  const others = items.filter((v) => v.countries.length === 0);
  const sought = asked?.currency;
  useBringIntoSight(sought ? rateRowId(sought) : undefined, asked?.seq, items.some((v) => v.currency === sought));

  const openSteps = (currency: string, step?: RateStep) => setOpen((was) => ({ currency, step, seq: (was?.seq ?? 0) + 1 }));
  const reload = async () => {
    const again = await client?.api.exchangeRates();
    if (again && !again.error) setList(again.data as unknown as RateList);
  };
  const view = open && items.find((v) => v.currency === open.currency);
  if (client && list && open && view) {
    return (
      <ExchangeRateSteps
        key={`${open.currency}:${open.seq}`}
        v={view}
        list={list}
        openAt={open.step}
        api={client.api}
        by={by}
        onRow={(next) => setList((was) => (was ? { ...was, items: was.items.map((v) => (v.currency === next.currency ? next : v)) } : was))}
        reload={reload}
        onLeave={() => setOpen(null)}
      />
    );
  }

  const table = (shown: RateView[]) => (
    <RateTable
      rows={shown}
      nameOf={nameOf}
      whereOf={(v) => v.countries.map(countryOf)}
      sought={sought}
      isBegun={(currency) => begunRate(currency, state.who?.name)}
      onSteps={openSteps}
    />
  );
  const feed = list ? feedLines(list.feed, t) : null;
  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.fxrates.title')}</h1>
        <p class="cons__lede">{t('tower.fxrates.lede')}</p>
      </header>
      {failed ? (
        <p class="cerr" role="alert">
          {failed}
        </p>
      ) : null}
      {list === null && !failed ? <p class="cons__empty">{t('tower.imports.loading')}</p> : null}
      {list && feed ? (
        <>
          <section class="cons__panel">
            <div class="cons__panelhead">
              <h2 class="cons__panelt">{t('tower.fxrates.ours')}</h2>
            </div>
            <p class="chint">{feed.line}</p>
            {feed.silent ? (
              <p class="twr-fxwarn" role="status">
                {feed.silent}
              </p>
            ) : null}
            {ours.length ? (
              <Listing rows={ours} words={(v) => [v.currency, nameOf(v.currency), ...v.countries.map(countryOf)]}>
                {table}
              </Listing>
            ) : (
              <p class="cons__empty">{t('tower.fxrates.none')}</p>
            )}
          </section>
          {others.length ? (
            <ConsoleFold title={t('tower.fxrates.others', { n: others.length })} hint={t('tower.fxrates.othersLede')} defaultOpen={others.some((v) => v.currency === sought)}>
              <Listing rows={others} words={(v) => [v.currency, nameOf(v.currency), ...v.paysIn.map(countryOf)]}>
                {table}
              </Listing>
            </ConsoleFold>
          ) : null}
          <section class="cons__panel twr-fxsources">
            <h2 class="cons__panelt">{t('tower.fxrates.sources')}</h2>
            <p class="chint">{t('tower.fxrates.sourcesLede')}</p>
            <div class="twr-links">
              <a class="twr-link" href={BANKS_CREDIT.href} target="_blank" rel="noopener noreferrer">
                <Icon name="globe" size={16} />
                <span>{t('tower.fxrates.src.banks', { name: BANKS_CREDIT.name })}</span>
              </a>
              <a class="twr-link" href={MARKET_CREDIT.href} target="_blank" rel="noopener noreferrer">
                <Icon name="globe" size={16} />
                <span>{MARKET_CREDIT.name}</span>
              </a>
            </div>
          </section>
        </>
      ) : null}
    </>
  );
}

/** The currencies, one a row: its rate, where it comes from, what is wrong with it if anything is, what a colleague asked for, and the way in. */
function RateTable({ rows, nameOf, whereOf, sought, isBegun, onSteps }: { rows: RateView[]; nameOf: (code: string) => string; whereOf: (v: RateView) => string[]; sought?: string; isBegun: (currency: string) => boolean; onSteps: (currency: string, step?: RateStep) => void }) {
  const t = useT();
  return (
    <Queue
      rows={rows}
      rowKey={(v) => v.currency}
      rowProps={(v) => {
        const marked = sought === v.currency;
        return { id: rateRowId(v.currency), tabIndex: marked ? -1 : undefined, 'aria-current': marked ? 'true' : undefined, 'data-rate': v.currency, class: marked ? 'is-sought' : undefined };
      }}
      cols={[
        {
          head: t('tower.col.state'),
          cell: (v) => (
            <>
              {sought === v.currency ? <span class="ctag ctag--info">{t('common.thisOne')}</span> : null}
              {v.from ? <span class={`ctag ${v.from === 'start' ? 'ctag--quiet' : v.from === 'hand' ? 'ctag--info' : 'ctag--ok'}`}>{t(FROM_TAG[v.from])}</span> : null}
              {v.held ? <span class="ctag ctag--warn">{t('tower.fxrates.tag.held')}</span> : v.old ? <span class="ctag ctag--warn">{t('tower.fxrates.tag.old')}</span> : null}
              {v.proposal ? <span class="ctag ctag--info">{t('tower.fxrates.tag.waits')}</span> : null}
            </>
          ),
        },
        { head: t('tower.col.name'), lead: true, cell: (v) => { const name = nameOf(v.currency); return name !== v.currency ? `${v.currency} — ${name}` : v.currency; }, sub: (v) => whereOf(v).join(', ') },
        { head: t('tower.fxrates.col.rate'), num: true, cell: (v) => <strong class="twr-fxrate">{v.perBase === undefined ? t('tower.fxrates.noRate') : <bdi>{`${rateShown(v.perBase)} ${v.currency}`}</bdi>}</strong> },
        {
          head: t('tower.col.details'),
          words: true,
          cell: (v) => sourceLine(v, t),
          sub: (v) => {
            const beside = [untilLine(v, t), besideLine(v, t)].filter(Boolean).join(' ');
            const trouble = troubleLine(v, t);
            const p = v.proposal;
            const move = p ? moveLine(p.movePct, t) : null;
            return beside || trouble || p ? (
              <>
                {beside}
                {trouble ? <span class="twr-fxwarn">{trouble}</span> : null}
                {p ? (
                  <p>
                    {t('tower.fxrates.asked', { name: p.by, rate: rateShown(p.perBase), when: stamp(p.at), reason: p.reason })}
                    {move ? ` · ${move}` : ''}
                  </p>
                ) : null}
              </>
            ) : null;
          },
        },
        {
          head: t('tower.col.act'),
          cell: (v) => {
            const theirs = Boolean(v.proposal && !v.proposal.mine);
            const wrong = !v.proposal && Boolean(v.held || v.old || handWants(v));
            const begun = !v.proposal && isBegun(v.currency);
            // One button a row, that says what waits there; a rate in order is set by hand from it, or given back to the daily one.
            const said = theirs ? 'tower.fx.row.decide' : v.proposal ? 'tower.fx.row.see' : begun ? 'tower.zp.goOn' : wrong ? 'tower.fx.row.look' : v.from === 'hand' ? 'tower.fxrates.daily' : 'tower.fxrates.set';
            return (
              <button type="button" class={`cbtn ${theirs || wrong ? 'cbtn--primary' : 'cbtn--ghost'} cbtn--sm`} onClick={() => onSteps(v.currency, said === 'tower.fxrates.set' ? 'figure' : undefined)}>
                {t(said)}
              </button>
            );
          },
        },
      ]}
    />
  );
}
