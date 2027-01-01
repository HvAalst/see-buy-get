import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useState } from 'preact/hooks';
import type { Result } from '../../../lib/sbg';
import { currencyNameIn } from '../../../shared/currencies';
import { countryNameIn } from '../../../shared/documents/documents';
import { useLocale, useT, type MessageKey } from '../../../shared/i18n';
import { cash } from '../../../shared/money';
import { Icon, refusalSentence } from '../../../shared/ui';
import { BeforeItHappens, Choice, GuidedSteps, Lookup, type LookupKey } from '../GuidedSteps';
import {
  askReady,
  daysThatFit,
  draftOf,
  figureReady,
  handWants,
  knownRate,
  lastDayOf,
  linesFor,
  linkFits,
  perBaseOf,
  rateStepToOpen,
  rateSteps,
  rateWants,
  sameLine,
  slipOf,
  worthOf,
  HOW_LONG,
  type HowLong,
  type RateDraft,
  type RateLine,
  type RateStep,
} from '../exchangeRateSteps';
import { BANKS_CREDIT, FROM_TAG, MARKET_CREDIT, changeLine, feedLines, moveLine, moveOf, rateShown, rateTyped, sourceLine, troubleLine, type DailySource, type RateList, type RateProposal, type RateView } from '../exchangeRates';
import { stamp, stampDay } from '../stamp';
import type { TowerActions, TowerState } from '../useTowerApp';
import { Done, Seconds, someOf } from './PartnerMoneyAccount';
import { Fact, NotYet, OnFoot } from './countryStepCtx';

/**
 * 2027-01-01 — ONE CURRENCY'S RATE SET BY HAND, STEP BY STEP (the owner: "Build the exchange rates first"). Five steps that do the work, in
 * place of a form and two buttons in a row of a table: how it stands, and whether a rate by hand is needed at all; the figure, copied the way
 * its source writes it; why and until when; the second person, who reads the figure where it stands; and back to the daily rate.
 *
 * What walking it as the one who asks, as the second and as whoever is priced by it found is held here and in exchangeRateSteps.ts: a figure
 * turned the wrong way round; the euro's line taken for the dollar's; nobody asked where a figure stood, so the second person approved a number
 * they could check nowhere; what it does to a price was not said; a rate set for one bad morning stayed for months; who can be the second
 * person was not said; and whoever asked was never told what became of it.
 */
const NAMES: Record<RateStep, MessageKey> = { look: 'tower.fx.look', figure: 'tower.fx.figure', ask: 'tower.fx.ask', second: 'tower.fx.second', back: 'tower.fx.back' };
const LOOKS: Partial<Record<RateStep, LookupKey>> = { look: 'rate', figure: 'rateLine', ask: 'rateDay', second: 'rateSecond', back: 'rateDay' };
const SOURCES: Record<DailySource, { name: MessageKey; href: string }> = { central_banks: { name: 'tower.fx.src.banks', href: BANKS_CREDIT.href }, market: { name: 'tower.fx.src.market', href: MARKET_CREDIT.href } };

/** A rate somebody began to ask for stays as it was typed while they look elsewhere in the console, and is theirs alone; asked for, it is gone. */
const begun = new Map<string, RateDraft>();
const begunKey = (currency: string, who: string | undefined): string => `${currency}:${who ?? ''}`;
export const forgetBegunRates = (): void => begun.clear();
export const begunRate = (currency: string, who: string | undefined): boolean => begun.has(begunKey(currency, who));

interface RateCtx {
  v: RateView;
  list: RateList;
  draft: RateDraft | null;
  setDraft: (d: RateDraft | null) => void;
  nameOf: (currency: string) => string;
  /** The countries that pay with it, by name: ours first, and how many more. */
  countries: string;
  busy: boolean;
  /** One act: refused, it is said above the step and false comes back; else the row stands as the server answers, and the steps are at `to`. */
  act: (call: Promise<Result<unknown>>, message: string, to?: RateStep) => Promise<boolean>;
  goTo: (step: RateStep) => void;
  api: NonNullable<ReturnType<TowerActions['client']>>['api'];
  by: { by?: string };
}

export function ExchangeRateSteps({ v, list, openAt, api, by, onRow, reload, onLeave }: { v: RateView; list: RateList; openAt?: RateStep; api: RateCtx['api']; by: RateCtx['by']; onRow: (next: RateView) => void; reload: () => Promise<void>; onLeave: () => void }) {
  const t = useT();
  const locale = useLocale();
  const countryOf = (code: string) => countryNameIn(code, locale);
  const [draft, keep] = useState<RateDraft | null>(() => (v.proposal ? null : (begun.get(begunKey(v.currency, by.by)) ?? null)));
  const [at, setAt] = useState<RateStep>(() => openAt ?? rateStepToOpen(v, draft));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const setDraft = (d: RateDraft | null) => {
    if (d) begun.set(begunKey(v.currency, by.by), d);
    else begun.delete(begunKey(v.currency, by.by));
    keep(d);
  };
  const goTo = (step: RateStep) => {
    setError(null);
    setDone(null);
    setAt(step);
  };
  const act: RateCtx['act'] = async (call, message, to) => {
    setBusy(true);
    setError(null);
    setDone(null);
    const r = await call;
    // A refusal is often what somebody else did meanwhile: everything is read again.
    if (r.error) await reload();
    setBusy(false);
    if (r.error) {
      setError(refusalSentence(r.error));
      return false;
    }
    onRow(r.data as RateView);
    if (to) setAt(to);
    setDone(message);
    return true;
  };
  const ours = v.countries.map(countryOf);
  const rest = v.paysIn.length - ours.length;
  const shown = (ours.length ? ours : v.paysIn.map(countryOf)).slice(0, 5);
  const more = ours.length ? rest + ours.length - shown.length : v.paysIn.length - shown.length;
  const ctx: RateCtx = { v, list, draft, setDraft, nameOf: (currency) => currencyNameIn(currency, locale), countries: more > 0 ? t('tower.fx.paysMore', { names: shown.join(', '), n: more }) : shown.join(', '), busy, act, goTo, api, by };
  return (
    <GuidedSteps title={t('tower.fx.title', { currency: v.currency })} steps={rateSteps(v, draft).map((s) => ({ ...s, open: true, name: t(NAMES[s.key]) }))} at={at} onAt={goTo} onLeave={onLeave} lookup={LOOKS[at] ? <Lookup of={LOOKS[at]!} /> : undefined}>
      {done ? (
        <p class="twr-done" role="status">
          <Icon name="check" size={16} />
          {done}
        </p>
      ) : null}
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
      {at === 'look' ? <LookPart {...ctx} /> : at === 'figure' ? <FigurePart {...ctx} /> : at === 'ask' ? <AskPart {...ctx} /> : at === 'second' ? <SecondPart key={v.proposal?.at} {...ctx} /> : <BackPart {...ctx} />}
    </GuidedSteps>
  );
}

/** The same steps from a country being opened that has no rate yet: read by themselves, and left again to that country. */
export function CountryRateSteps({ state, actions, currency, onLeave }: { state: TowerState; actions: TowerActions; currency: string; onLeave: () => void }) {
  const t = useT();
  const client = actions.client();
  const [list, setList] = useState<RateList | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await client?.api.exchangeRates();
    if (!r) return;
    if (r.error) setFailed(refusalSentence(r.error));
    else setList(r.data as unknown as RateList);
  }, [client]);
  useEffect(() => void load(), [load]);
  const v = list?.items.find((i) => i.currency === currency);
  if (!client || !list || !v) {
    return (
      <>
        <header class="cons__head">
          <h1 class="cons__title">{t('tower.fx.title', { currency })}</h1>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={onLeave}>
            <Icon name="arrowLeft" size={16} />
            {t('tower.steps.leave')}
          </button>
        </header>
        {failed ? <p class="cerr">{failed}</p> : <p class="cons__empty">{t(list ? 'tower.fx.notYours' : 'tower.queues.loading')}</p>}
      </>
    );
  }
  return (
    <ExchangeRateSteps
      v={v}
      list={list}
      api={client.api}
      by={state.who?.name ? { by: state.who.name } : {}}
      onRow={(next) => setList({ ...list, items: list.items.map((i) => (i.currency === next.currency ? next : i)) })}
      reload={load}
      onLeave={onLeave}
    />
  );
}

/** A hundred of one money in another, now and at the rate asked for. */
function Worth({ v, list, next }: Pick<RateCtx, 'v' | 'list'> & { next?: number }) {
  const t = useT();
  const rows = worthOf(v, next, list.euro, list.items.filter((i) => i.countries.length > 0));
  return (
    <Fact k={t('tower.fx.f.worth')}>
      <ul class="twr-fxworth">
        {rows.map((w) => {
          const amount = cash(100, w.of);
          const [now, then] = [w.now, w.then].map((a) => (a === undefined ? undefined : cash(a, w.in)));
          return <li key={w.of + w.in}>{now && then ? t('tower.fx.worth.both', { amount, now, then }) : t('tower.fx.worth.one', { amount, worth: (then ?? now)! })}</li>;
        })}
      </ul>
    </Fact>
  );
}

/** The line as a bank writes it. It is the same in every language, and never turned round where the words run from right to left. */
const Line = ({ of, is }: { of: RateLine; is: number | string }) => <bdi dir="ltr">{`1 ${of.one} = ${typeof is === 'number' ? rateShown(is) : is} ${of.in}`}</bdi>;

/* ------------------------------------------------------------------------------------------ 1. how it stands -- */

function LookPart(p: RateCtx) {
  const { v, list, setDraft, goTo } = p;
  const t = useT();
  const from = sourceLine(v, t);
  const trouble = troubleLine(v, t);
  const feed = feedLines(list.feed, t);
  const dollar: RateLine = { one: 'USD', in: v.currency };
  const use = (source: DailySource, perBase: number) => {
    setDraft(draftOf(dollar, { text: String(perBase), source: t(SOURCES[source].name), link: SOURCES[source].href }));
    goTo('figure');
  };
  const other: DailySource = v.held?.from === 'market' ? 'central_banks' : 'market';
  const read: Array<[DailySource, number]> = v.held ? [[v.held.from, v.held.perBase], ...(v.held.other !== undefined ? ([[other, v.held.other]] as Array<[DailySource, number]>) : [])] : [];
  const fine = !rateWants(v) && !handWants(v) && !v.proposal;
  return (
    <>
      <dl class="cons__facts">
        <Fact k={t('tower.fx.f.use')}>
          {v.perBase === undefined ? t('tower.fxrates.noRate') : t('tower.fxrates.line', { rate: rateShown(v.perBase), currency: v.currency })} {v.from ? <span class="ctag ctag--quiet">{t(FROM_TAG[v.from])}</span> : null}
        </Fact>
        {from ? <Fact k={t('tower.fx.f.from')}>{from}</Fact> : null}
        <Fact k={t('tower.fx.f.pays')}>{p.countries}</Fact>
        {v.perBase === undefined ? null : <Worth v={v} list={list} />}
      </dl>
      {v.perBase === undefined ? <p>{t('tower.fx.none', { currency: v.currency })}</p> : null}
      {trouble ? <p class="twr-fxwarn">{trouble}</p> : null}
      {read.length && !v.proposal ? (
        <>
          <p>{t('tower.fx.held.pick')}</p>
          <div class="twr-choices">
            {read.map(([source, perBase]) => (
              <div key={source} class="twr-before">
                <p class="twr-clear__t">{t(SOURCES[source].name)}</p>
                <p>
                  {t('tower.fxrates.line', { rate: rateShown(perBase), currency: v.currency })}
                  {moveLine(moveOf(perBase, v.perBase), t) ? ` · ${moveLine(moveOf(perBase, v.perBase), t)}` : ''}
                </p>
                <button type="button" class="cbtn cbtn--ghost" onClick={() => use(source, perBase)}>
                  {t('tower.fx.use')}
                </button>
              </div>
            ))}
          </div>
        </>
      ) : null}
      {fine && v.from !== 'hand' ? <Done>{t('tower.fx.fine')}</Done> : null}
      <p class="chint">{feed.silent ?? feed.line}</p>
      <OnFoot onNext={() => goTo(v.proposal ? 'second' : v.from === 'hand' ? 'back' : 'figure')} next={v.proposal ? t('tower.fx.second') : v.from === 'hand' ? t('tower.fx.back') : t('tower.fxrates.set')} primary={!fine} />
    </>
  );
}

/* --------------------------------------------------------------------------------------------- 2. the figure -- */

/** What may be wrong with a figure, in words; where it is most likely another line of the same list, one press puts that right. */
function SlipSaid({ line, is, v, list, onLine }: { line: RateLine; is: number; v: RateView; list: RateList; onLine?: (line: RateLine) => void }) {
  const t = useT();
  const slip = slipOf(line, is, v.currency, knownRate(v), list.euro);
  if (!slip) return null;
  if (slip.kind === 'line') return onLine ? <NotYet said={t('tower.fx.slip.line', { one: slip.line.one, in: slip.line.in })} go={t('tower.fx.slip.yes')} onGo={() => onLine(slip.line)} /> : <p class="twr-fxwarn">{t('tower.fx.slip.lineSecond', { one: slip.line.one, in: slip.line.in })}</p>;
  return <p class="twr-fxwarn">{slip.kind === 'comma' ? t(slip.above ? 'tower.fx.slip.more' : 'tower.fx.slip.less', { n: slip.times }) : t('tower.fxrates.f.far')}</p>;
}

/** Nothing is asked for while one waits, or begun: said, with the way to where it goes on. */
function Elsewhere({ v, goTo }: Pick<RateCtx, 'v' | 'goTo'>) {
  const t = useT();
  return <NotYet said={t(v.proposal!.mine ? 'tower.fxrates.mineWaits' : 'tower.fx.waitsAlready')} go={t('tower.fx.second')} onGo={() => goTo('second')} />;
}

function FigurePart(p: RateCtx) {
  const { v, list, setDraft, nameOf, goTo } = p;
  const t = useT();
  const lines = linesFor(v.currency, v.perBase ?? v.daily?.perBase ?? v.held?.perBase, list.euro);
  const d = p.draft ?? draftOf(lines[0]);
  if (v.proposal) return <Elsewhere v={v} goTo={goTo} />;
  const set = (over: Partial<RateDraft>) => setDraft({ ...d, ...over });
  const typed = rateTyped(d.text);
  const comes = typed === null ? undefined : perBaseOf(d.line, typed, v.currency, list.euro);
  const inUse = v.perBase ?? v.daily?.perBase;
  const move = comes === undefined ? null : moveLine(moveOf(comes, inUse), t);
  return (
    <>
      <p>{t('tower.fx.figure.lede')}</p>
      <div class="twr-choices" role="radiogroup" aria-label={t('tower.fx.figure.lede')}>
        {lines.map((l) => (
          <Choice key={l.one + l.in} on={sameLine(l, d.line)} name={<Line of={l} is="…" />} is={t('tower.fx.line.is', { one: nameOf(l.one), in: nameOf(l.in) })} onPick={() => set({ line: l })} />
        ))}
      </div>
      <label class="cfield">
        <span class="cfield__label">
          <Line of={d.line} is="?" />
        </span>
        <input id="fx-figure" class="cinput cinput--sm" inputMode="decimal" autoComplete="off" maxLength={16} value={d.text} onInput={(e) => set({ text: e.currentTarget.value })} />
      </label>
      {d.text.trim() && typed === null ? (
        <p class="cerr" role="alert">
          {t('tower.fxrates.f.notNumber')}
        </p>
      ) : null}
      {comes === undefined ? null : (
        <p role="status">
          {t('tower.fx.comes', { rate: rateShown(comes), currency: v.currency })}
          {inUse === undefined ? '' : ` · ${move ?? t('tower.fx.same')}`}
        </p>
      )}
      {typed === null ? null : <SlipSaid line={d.line} is={typed} v={v} list={list} onLine={(line) => set({ line })} />}
      <label class="cfield">
        <span class="cfield__label">{t('tower.fx.source')}</span>
        <input id="fx-source" class="cinput" maxLength={200} value={d.source} onInput={(e) => set({ source: e.currentTarget.value })} />
      </label>
      <p class="chint">{t('tower.fx.source.hint')}</p>
      <label class="cfield">
        <span class="cfield__label">{t('tower.fx.link')}</span>
        <input id="fx-link" class="cinput" type="url" inputMode="url" autoComplete="off" maxLength={500} placeholder="https://" value={d.link} onInput={(e) => set({ link: e.currentTarget.value })} />
      </label>
      {linkFits(d.link) ? null : <p class="cerr">{t('tower.fx.link.bad')}</p>}
      <OnFoot onBack={() => goTo('look')} onNext={() => goTo('ask')} primary disabled={!figureReady(d)} />
    </>
  );
}

/* --------------------------------------------------------------------------------- 3. why, and until when -- */

const LONG: Record<HowLong, MessageKey> = { week: 'tower.fx.long.week', month: 'tower.fx.long.month', day: 'tower.fx.long.day', open: 'tower.fx.long.open' };
const LONG_IS: Record<HowLong, MessageKey> = { week: 'tower.fx.long.until', month: 'tower.fx.long.until', day: 'tower.fx.long.day.is', open: 'tower.fx.long.open.is' };

/** Until when, as the five questions say it: with a last day, or without one. */
const untilSaid = (t: ReturnType<typeof useT>, until: string | undefined): string => (until ? t('tower.fx.b.until', { day: stampDay(until) }) : t('tower.fx.b.open'));
const whatSaid = (t: ReturnType<typeof useT>, perBase: number, currency: string): string => t('tower.fx.b.what', { rate: rateShown(perBase), currency });

function AskPart(p: RateCtx) {
  const { v, list, draft: d, setDraft, busy, act, goTo, api, by } = p;
  const t = useT();
  if (v.proposal) return <Elsewhere v={v} goTo={goTo} />;
  const typed = d ? rateTyped(d.text) : null;
  const comes = d && typed !== null ? perBaseOf(d.line, typed, v.currency, list.euro) : undefined;
  if (!d || !figureReady(d) || comes === undefined || typed === null) return <NotYet said={t('tower.fx.figure.first')} go={t('tower.fx.figure')} onGo={() => goTo('figure')} />;
  const until = lastDayOf(d);
  const { first, last } = daysThatFit();
  const nobody = v.seconds !== undefined && !v.seconds.length;
  const send = () =>
    act(
      api.askExchangeRate(v.currency, { quoted: { one: d.line.one, is: typed, in: d.line.in }, source: d.source.trim(), ...(d.link.trim() ? { link: d.link.trim() } : {}), ...(until ? { until } : {}), reason: d.reason.trim(), ...by }),
      t('tower.fx.asked'),
      'second',
    ).then((ok) => ok && setDraft(null));
  return (
    <>
      <dl class="cons__facts">
        <Fact k={t('tower.fx.f.asked')}>
          <Line of={d.line} is={typed} />, {d.source.trim()}
        </Fact>
        <Worth v={v} list={list} next={comes} />
      </dl>
      <label class="cfield">
        <span class="cfield__label">{t(v.perBase === undefined ? 'tower.fx.why.none' : 'tower.fxrates.f.why')}</span>
        <input id="fx-why" class="cinput" maxLength={500} value={d.reason} onInput={(e) => setDraft({ ...d, reason: e.currentTarget.value })} />
      </label>
      <p>{t('tower.fx.long')}</p>
      <div class="twr-choices" role="radiogroup" aria-label={t('tower.fx.long')}>
        {HOW_LONG.map((k) => (
          <Choice key={k} on={d.howLong === k} name={t(LONG[k])} is={t(LONG_IS[k], { day: stampDay(lastDayOf({ howLong: k, day: '' }) ?? '') })} onPick={() => setDraft({ ...d, howLong: k })} />
        ))}
      </div>
      {d.howLong === 'day' ? (
        <label class="cfield">
          <span class="cfield__label">{t('tower.fx.long.date')}</span>
          <input id="fx-day" class="cinput cinput--sm" type="date" min={first} max={last} value={d.day} onInput={(e) => setDraft({ ...d, day: e.currentTarget.value })} />
        </label>
      ) : null}
      {nobody ? <Seconds names={[]} /> : null}
      <BeforeItHappens
        said={{
          what: whatSaid(t, comes, v.currency),
          who: t('tower.fx.b.who', { currency: v.currency, countries: p.countries }),
          when: `${t('tower.fx.b.notYet')}${until === null ? '' : ` ${untilSaid(t, until)}`}`,
          told: v.seconds?.length ? t('tower.fx.b.told', { names: someOf(t, v.seconds) }) : t('tower.fx.b.toldAny'),
          undo: t('tower.fx.b.undoAsk'),
        }}
      >
        <button type="button" class="cbtn cbtn--primary" disabled={busy || !askReady(d)} onClick={() => void send()}>
          {t('tower.fxrates.ask')}
        </button>
      </BeforeItHappens>
      <OnFoot onBack={() => goTo('figure')} />
    </>
  );
}

/* ---------------------------------------------------------------------------------- 4. the second person -- */

/** What was asked for, whole: the figure as its source writes it, where that stands, why, and until when. */
function AskedFacts({ v, list, q }: Pick<RateCtx, 'v' | 'list'> & { q: RateProposal }) {
  const t = useT();
  const line: RateLine = q.quoted ?? { one: 'USD', in: v.currency };
  const is = q.quoted?.is ?? q.perBase;
  const move = moveLine(q.movePct, t);
  return (
    <>
      <dl class="cons__facts">
        <Fact k={t('tower.fx.f.asked')}>
          <Line of={line} is={is} />
          {q.quoted && line.one !== 'USD' ? ` (${t('tower.fxrates.line', { rate: rateShown(q.perBase), currency: v.currency })})` : ''}
          {move ? ` · ${move}` : ''}
        </Fact>
        {q.source ? (
          <Fact k={t('tower.fx.f.where')}>
            {q.source}
            {q.link ? (
              <>
                {' '}
                <a class="twr-link" href={q.link} target="_blank" rel="noopener noreferrer">
                  <Icon name="globe" size={16} />
                  <span>{t('tower.fx.open')}</span>
                </a>
              </>
            ) : null}
          </Fact>
        ) : null}
        <Fact k={t('tower.fx.f.why')}>{q.reason}</Fact>
        <Fact k={t('tower.fx.f.until')}>{q.until ? stampDay(q.until) : t('tower.fx.until.open')}</Fact>
        {v.daily ? <Fact k={t('tower.fx.f.daily')}>{t('tower.fxrates.line', { rate: rateShown(v.daily.perBase), currency: v.currency })}</Fact> : null}
        <Worth v={v} list={list} next={q.perBase} />
      </dl>
      <SlipSaid line={line} is={is} v={v} list={list} />
    </>
  );
}

/** Why it is not used, or is taken back: asked before it goes. */
function WhyNot({ label, hint, go, busy, onGo, onClose }: { label: string; hint?: string; go: string; busy: boolean; onGo: (why: string) => void; onClose: () => void }) {
  const t = useT();
  const [why, setWhy] = useState('');
  return (
    <div class="twr-before twr-before--wide">
      <label class="cfield">
        <span class="cfield__label">{label}</span>
        <input id="fx-whynot" class="cinput" maxLength={500} value={why} onInput={(e) => setWhy(e.currentTarget.value)} />
      </label>
      {hint ? <p class="chint">{hint}</p> : null}
      <span class="twr-panelend">
        <button type="button" class="cbtn cbtn--primary" disabled={busy || why.trim().length < 5} onClick={() => onGo(why.trim())}>
          {go}
        </button>
        <button type="button" class="cbtn cbtn--ghost" onClick={onClose}>
          {t('common.cancel')}
        </button>
      </span>
    </div>
  );
}

function SecondPart(p: RateCtx) {
  const { v, list, busy, act, goTo, api, by } = p;
  const t = useT();
  const [read, setRead] = useState(false);
  const [no, setNo] = useState(false);
  const q = v.proposal;
  if (!q) {
    return (
      <>
        {v.from === 'hand' && v.hand ? <Done>{t('tower.fx.hand', { by: v.hand.askedBy, second: v.hand.approvedBy, date: stamp(v.hand.at) })}</Done> : <NotYet said={t('tower.fx.second.none')} go={t('tower.fx.figure')} onGo={() => goTo('figure')} />}
        <OnFoot onBack={() => goTo('ask')} onNext={() => goTo('back')} primary={v.from === 'hand'} />
      </>
    );
  }
  const decline = (why: string) => void act(api.declineExchangeRate(v.currency, { reason: why, ...by }), q.mine ? t('tower.fx.tookBack') : t('tower.fx.declined', { by: q.by }));
  if (q.mine) {
    return (
      <>
        <p>{t('tower.fx.second.mine')}</p>
        <Seconds names={v.seconds ?? null} />
        <AskedFacts v={v} list={list} q={q} />
        {no ? (
          <WhyNot label={t('tower.fx.why.takeBack')} go={t('tower.fxrates.takeBack')} busy={busy} onGo={decline} onClose={() => setNo(false)} />
        ) : (
          <div>
            <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setNo(true)}>
              {t('tower.fxrates.takeBack')}
            </button>
          </div>
        )}
      </>
    );
  }
  return (
    <>
      <p>{t('tower.fx.second.lede', { by: q.by, date: stamp(q.at) })}</p>
      <AskedFacts v={v} list={list} q={q} />
      <label class="checkline">
        <input id="fx-read" type="checkbox" checked={read} onChange={(e) => setRead(e.currentTarget.checked)} />
        <span>{q.source ? t('tower.fx.tick', { source: q.source }) : t('tower.fx.tick.none')}</span>
      </label>
      <BeforeItHappens
        said={{
          what: whatSaid(t, q.perBase, v.currency),
          who: t('tower.fx.b.who', { currency: v.currency, countries: p.countries }),
          when: `${t('tower.zp.now')}. ${untilSaid(t, q.until)}`,
          told: t('tower.fx.b.toldAsker', { by: q.by }),
          undo: t('tower.fx.b.undo'),
        }}
      >
        <button type="button" class="cbtn cbtn--primary" disabled={busy || !read || no} onClick={() => void act(api.approveExchangeRate(v.currency, { askedAt: q.at, ...by }), t('tower.fx.approved'))}>
          {t('tower.fxrates.approve')}
        </button>
        {no ? null : (
          <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setNo(true)}>
            {t('tower.fxrates.decline')}
          </button>
        )}
      </BeforeItHappens>
      {no ? <WhyNot label={t('tower.fx.why.decline')} hint={t('tower.fx.why.reads', { by: q.by })} go={t('tower.fxrates.decline')} busy={busy} onGo={decline} onClose={() => setNo(false)} /> : null}
    </>
  );
}

/* ---------------------------------------------------------------------------- 5. back to the daily rate -- */

function BackPart(p: RateCtx) {
  const { v, list, setDraft, busy, act, goTo, api, by } = p;
  const t = useT();
  const { hand, daily } = v;
  const inHand = v.from === 'hand' && hand;
  const trouble = troubleLine(v, t);
  let body: ComponentChildren;
  if (!inHand) {
    body = <Done>{t(v.perBase === undefined ? 'tower.fx.back.noRate' : 'tower.fx.back.notHand')}</Done>;
  } else {
    body = (
      <>
        <dl class="cons__facts">
          <Fact k={t('tower.fx.f.use')}>{t('tower.fxrates.line', { rate: rateShown(v.perBase!), currency: v.currency })}</Fact>
          <Fact k={t('tower.fx.f.from')}>{sourceLine(v, t)}</Fact>
          <Fact k={t('tower.fx.f.until')}>{hand.until ? stampDay(hand.until) : t('tower.fx.until.open')}</Fact>
          {daily ? (
            <Fact k={t('tower.fx.f.daily')}>
              {t('tower.fxrates.line', { rate: rateShown(daily.perBase), currency: v.currency })}
              {moveLine(moveOf(daily.perBase, v.perBase), t) ? ` · ${moveLine(moveOf(daily.perBase, v.perBase), t)}` : ''}
            </Fact>
          ) : null}
          {daily ? <Worth v={v} list={list} next={daily.perBase} /> : null}
        </dl>
        {trouble ? <p class="twr-fxwarn">{trouble}</p> : null}
        {daily ? (
          <BeforeItHappens
            said={{
              what: t('tower.fx.b.whatBack', { rate: rateShown(daily.perBase), currency: v.currency }),
              who: t('tower.fx.b.who', { currency: v.currency, countries: p.countries }),
              when: t('tower.zp.now'),
              told: t('tower.fx.b.toldNobody'),
              undo: t('tower.fx.b.undoBack'),
            }}
          >
            <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => void act(api.dailyExchangeRate(v.currency, by), t('tower.fx.backed'))}>
              {t('tower.fxrates.daily')}
            </button>
          </BeforeItHappens>
        ) : (
          <p>{t('tower.fx.back.none')}</p>
        )}
        {v.proposal ? null : (
          <div>
            <button
              type="button"
              class="cbtn cbtn--ghost"
              onClick={() => {
                setDraft(draftOf(linesFor(v.currency, v.perBase, list.euro)[0]));
                goTo('figure');
              }}
            >
              {t('tower.fx.another')}
            </button>
          </div>
        )}
      </>
    );
  }
  return (
    <>
      {body}
      {v.changes.length ? (
        <details>
          <summary class="chint">{t('tower.fxrates.changes', { n: v.changes.length })}</summary>
          <ul class="twr-checklist">
            {v.changes.map((c) => (
              <li key={`${c.at}:${c.kind}`}>{changeLine(c, t)}</li>
            ))}
          </ul>
        </details>
      ) : null}
      <OnFoot onBack={() => goTo('second')} />
    </>
  );
}
