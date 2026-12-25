import { useEffect, useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { useCurrencies } from '../../../shared/currencies';
import { useBringIntoSight } from '../../../shared/soughtBox';
import { Icon, Listing, Sheet, refusalSentence } from '../../../shared/ui';
import {
  BANKS_CREDIT,
  FAR_PCT,
  FROM_TAG,
  MARKET_CREDIT,
  besideLine,
  changeLine,
  feedLines,
  moveLine,
  moveOf,
  rateRowId,
  rateShown,
  rateTyped,
  sourceLine,
  troubleLine,
  wantsLooking,
  type RateList,
  type RateView,
} from '../exchangeRates';
import { ConsoleFold } from '../ConsoleFold';
import type { TowerActions, TowerState } from '../useTowerApp';
import { stamp } from '../stamp';
import { Queue } from '../Queue';

/**
 * 2026-12-24 — EXCHANGE RATES (the owner: "If exchange is automated then build it"; backend exchange-rates.service.ts). The rates every price
 * between two currencies stands on are read by themselves twice a day; this is where staff who keep the money see them, for the money of the
 * countries they work in and no other. What waits on a person stands first: a rate a colleague asked for, a figure that was read and not
 * used, one nobody confirms any more. A rate may be set by hand, by two people, and the daily one taken up again by one.
 * `asked`: the currency a staff notice opened (`?go=fxrates&rate=KES`), brought into sight and marked in words.
 */
export function ExchangeRatesScreen({ state, actions, asked }: { state: TowerState; actions: TowerActions; asked?: { currency: string; seq: number } | null }) {
  const t = useT();
  const client = actions.client();
  const names = useCurrencies(client?.api ?? null);
  const [list, setList] = useState<RateList | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [setting, setSetting] = useState<RateView | null>(null);
  const [saying, setSaying] = useState<{ view: RateView; reason: string } | null>(null);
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

  const nameOf = (code: string) => names.find((n) => n.code === code)?.name;
  const countryOf = (currency: string, code: string) => names.find((n) => n.code === currency)?.countries.find((c) => c.code === code)?.name ?? code;
  const items = list?.items ?? [];
  // What waits on a person first; otherwise as the server gives them.
  const ours = [...items.filter((v) => v.countries.length > 0)].sort((a, b) => Number(wantsLooking(b)) - Number(wantsLooking(a)));
  const others = items.filter((v) => v.countries.length === 0);
  const sought = asked?.currency;
  useBringIntoSight(sought ? rateRowId(sought) : undefined, asked?.seq, items.some((v) => v.currency === sought));

  /** What an act answers with is the row as it now stands; a refusal is said, and the list read again where somebody else got there first. */
  const act = async (call: Promise<{ data?: unknown; error?: unknown }>): Promise<boolean> => {
    setBusy(true);
    const r = await call;
    setBusy(false);
    if (r.error) {
      setFailed(refusalSentence(r.error as never));
      const again = await client?.api.exchangeRates();
      if (again && !again.error) setList(again.data as unknown as RateList);
      return false;
    }
    setFailed(null);
    const next = r.data as RateView;
    setList((was) => (was ? { ...was, items: was.items.map((v) => (v.currency === next.currency ? next : v)) } : was));
    return true;
  };

  const table = (shown: RateView[]) => (
    <RateTable
      rows={shown}
      nameOf={nameOf}
      whereOf={(v) => v.countries.map((c) => countryOf(v.currency, c))}
      sought={sought}
      busy={busy}
      canApprove={Boolean(state.who?.name?.trim())}
      onApprove={(v) => client && void act(client.api.approveExchangeRate(v.currency, by))}
      onDecline={(v) => setSaying({ view: v, reason: '' })}
      onSet={(v) => setSetting(v)}
      onDaily={(v) => client && void act(client.api.dailyExchangeRate(v.currency, by))}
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
              <Listing rows={ours} words={(v) => [v.currency, nameOf(v.currency) ?? '', ...v.countries.map((c) => countryOf(v.currency, c))]}>
                {table}
              </Listing>
            ) : (
              <p class="cons__empty">{t('tower.fxrates.none')}</p>
            )}
          </section>
          {others.length ? (
            <ConsoleFold title={t('tower.fxrates.others', { n: others.length })} hint={t('tower.fxrates.othersLede')} defaultOpen={others.some((v) => v.currency === sought)}>
              <Listing rows={others} words={(v) => [v.currency, nameOf(v.currency) ?? '', ...(names.find((n) => n.code === v.currency)?.countries ?? []).map((c) => c.name)]}>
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
      {setting && client ? (
        <SetByHand
          view={setting}
          busy={busy}
          onClose={() => setSetting(null)}
          onSend={async (perBase, reason) => {
            setBusy(true);
            const r = await client.api.askExchangeRate(setting.currency, { perBase, reason, ...by });
            setBusy(false);
            if (r.error) return refusalSentence(r.error);
            const next = r.data as unknown as RateView;
            setFailed(null);
            setList((was) => (was ? { ...was, items: was.items.map((v) => (v.currency === next.currency ? next : v)) } : was));
            setSetting(null);
            return null;
          }}
        />
      ) : null}
      {saying && client ? (
        <Sheet open onClose={() => setSaying(null)} title={t(saying.view.proposal?.mine ? 'tower.fxrates.takeBackTitle' : 'tower.fxrates.declineTitle', { currency: saying.view.currency })}>
          <label class="cfield">
            <span class="cfield__label">{t('tower.figures.why')}</span>
            <input class="cinput" maxLength={500} value={saying.reason} onInput={(e) => setSaying({ ...saying, reason: e.currentTarget.value })} />
          </label>
          <button
            type="button"
            class="cbtn cbtn--primary"
            disabled={busy || saying.reason.trim().length < 5}
            onClick={async () => {
              const s = saying;
              setSaying(null);
              await act(client.api.declineExchangeRate(s.view.currency, { reason: s.reason.trim(), ...by }));
            }}
          >
            {t(saying.view.proposal?.mine ? 'tower.fxrates.takeBack' : 'tower.fxrates.decline')}
          </button>
        </Sheet>
      ) : null}
    </>
  );
}

/** The currencies, one a row: its rate, where it comes from, what is wrong with it if anything is, and what a colleague asked for. */
function RateTable({ rows, nameOf, whereOf, sought, busy, canApprove, onApprove, onDecline, onSet, onDaily }: { rows: RateView[]; nameOf: (code: string) => string | undefined; whereOf: (v: RateView) => string[]; sought?: string; busy: boolean; canApprove: boolean; onApprove: (v: RateView) => void; onDecline: (v: RateView) => void; onSet: (v: RateView) => void; onDaily: (v: RateView) => void }) {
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
        { head: t('tower.col.name'), lead: true, cell: (v) => { const name = nameOf(v.currency); return name && name !== v.currency ? `${v.currency} — ${name}` : v.currency; } },
        { head: t('tower.fxrates.col.rate'), num: true, cell: (v) => <strong class="twr-fxrate">{v.perBase === undefined ? t('tower.fxrates.noRate') : t('tower.fxrates.line', { rate: rateShown(v.perBase), currency: v.currency })}</strong> },
        { head: t('tower.col.country'), words: true, cell: (v) => whereOf(v).join(', ') },
        {
          head: t('tower.col.details'),
          words: true,
          cell: (v) => sourceLine(v, t),
          sub: (v) => {
            const beside = besideLine(v, t);
            const trouble = troubleLine(v, t);
            return beside || trouble ? (
              <>
                {beside}
                {trouble ? <span class="twr-fxwarn">{trouble}</span> : null}
              </>
            ) : null;
          },
        },
        {
          head: t('tower.col.waiting'),
          words: true,
          cell: (v) => {
            const p = v.proposal;
            if (!p) return null;
            const move = moveLine(p.movePct, t);
            return (
              <>
                <span>
                  {t('tower.fxrates.asked', { name: p.by, rate: rateShown(p.perBase), when: stamp(p.at), reason: p.reason })}
                  {move ? ` · ${move}` : ''}
                </span>
                {p.mine ? <span class="chint">{t('tower.fxrates.mineWaits')}</span> : canApprove ? null : <span class="chint">{t('tower.presence.needName')}</span>}
              </>
            );
          },
          sub: (v) =>
            v.changes.length ? (
              <details>
                <summary class="chint">{t('tower.fxrates.changes', { n: v.changes.length })}</summary>
                <ul class="twr-checklist">
                  {v.changes.map((c) => (
                    <li key={`${c.at}:${c.kind}`} class="ctbl__sub">
                      {changeLine(c, t)}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null,
        },
        {
          head: t('tower.col.act'),
          cell: (v) => {
            const p = v.proposal;
            return p ? (
              <span class="twr-fxacts">
                {p.mine ? null : (
                  <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || !canApprove} onClick={() => onApprove(v)}>
                    {t('tower.fxrates.approve')}
                  </button>
                )}
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => onDecline(v)}>
                  {t(p.mine ? 'tower.fxrates.takeBack' : 'tower.fxrates.decline')}
                </button>
              </span>
            ) : (
              <span class="twr-fxacts">
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => onSet(v)}>
                  {t('tower.fxrates.set')}
                </button>
                {v.from === 'hand' ? (
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => onDaily(v)}>
                    {t('tower.fxrates.daily')}
                  </button>
                ) : null}
              </span>
            );
          },
        },
      ]}
    />
  );
}

/** The form for a rate by hand: the number with how far it lies from the one in use as it is typed, and why. Sent, it waits for a second person. */
function SetByHand({ view, busy, onClose, onSend }: { view: RateView; busy: boolean; onClose: () => void; onSend: (perBase: number, reason: string) => Promise<string | null> }) {
  const t = useT();
  const [text, setText] = useState('');
  const [reason, setReason] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);
  const typed = rateTyped(text);
  const inUse = view.perBase ?? view.daily?.perBase;
  const pct = typed === null ? undefined : moveOf(typed, inUse);
  const move = moveLine(pct, t);
  return (
    <Sheet open onClose={onClose} title={t('tower.fxrates.setTitle', { currency: view.currency })}>
      <p class="chint">{t('tower.fxrates.setLede')}</p>
      {view.perBase === undefined ? null : <p>{t('tower.fxrates.inUse', { rate: rateShown(view.perBase), currency: view.currency })}</p>}
      <label class="cfield">
        <span class="cfield__label">{t('tower.fxrates.f.rate', { currency: view.currency })}</span>
        <input class="cinput" inputMode="decimal" autoComplete="off" maxLength={16} value={text} onInput={(e) => setText(e.currentTarget.value)} />
      </label>
      {text.trim() && typed === null ? (
        <p class="cerr" role="alert">
          {t('tower.fxrates.f.notNumber')}
        </p>
      ) : move ? (
        <p class={Math.abs(pct!) >= FAR_PCT ? 'twr-fxwarn' : 'chint'} role="status">
          {move}
          {Math.abs(pct!) >= FAR_PCT ? `. ${t('tower.fxrates.f.far')}` : ''}
        </p>
      ) : null}
      <label class="cfield">
        <span class="cfield__label">{t('tower.fxrates.f.why')}</span>
        <input class="cinput" maxLength={500} value={reason} onInput={(e) => setReason(e.currentTarget.value)} />
      </label>
      {refusal ? (
        <p class="cerr" role="alert">
          {refusal}
        </p>
      ) : null}
      <button type="button" class="cbtn cbtn--primary" disabled={busy || typed === null || reason.trim().length < 5} onClick={async () => setRefusal(await onSend(typed!, reason.trim()))}>
        {t('tower.fxrates.ask')}
      </button>
    </Sheet>
  );
}
