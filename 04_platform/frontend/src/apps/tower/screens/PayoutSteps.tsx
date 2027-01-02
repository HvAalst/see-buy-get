import { useEffect, useRef, useState } from 'preact/hooks';
import type { Result } from '../../../lib/sbg';
import { useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { Icon, refusalSentence } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { BeforeItHappens, Choice, GuidedSteps, Lookup, type LookupKey } from '../GuidedSteps';
import { signsOf } from '../joinSteps';
import type { EntityRow } from '../money';
import { standsAt } from '../nameSteps';
import {
  asksPayee,
  becauseOf,
  canBeSaid,
  ENDS,
  keepPayout,
  KIND_WORDS,
  NOT_WORDS,
  notsOf,
  openBefore,
  openPayout,
  PAYOUT_STEPS,
  payoutSteps,
  readPayout,
  sameSum,
  toSay,
  TWO_WORDS,
  wantsIn,
  WHY_WORDS,
  WHYS,
  type PayoutAnswerRow,
  type PayoutBecame,
  type PayoutDraft,
  type PayoutNot,
  type PayoutSaid,
  type PayoutSheet,
  type PayoutStep,
  type PayoutWaitRow,
  type PayoutWant,
  type PayoutWhy,
} from '../payoutSteps';
import { amount } from '../queues';
import { stamp, stampDay } from '../stamp';
import type { TowerActions, TowerState } from '../useTowerApp';
import { Fact, NotYet, OnFoot } from './countryStepCtx';

/**
 * 2027-01-02 — WHAT BECAME OF A PAYMENT, STEP BY STEP, in place of three buttons of which one press closed it: which payment, what the statement
 * says, and the decision, by one of us or by two; and the second person's part. The rules are in payoutSteps.ts.
 */
const NAMES: Record<PayoutStep, MessageKey> = { which: 'tower.po.which', look: 'tower.po.look', decide: 'tower.po.decide' };
const LOOKS: Partial<Record<PayoutStep, LookupKey>> = { look: 'payoutLook', decide: 'payoutSecond' };
const BECAME: Record<PayoutBecame, MessageKey> = { paid: 'tower.po.paid', failed: 'tower.po.failed', back: 'tower.money.act.reverse' };
const YES: Record<PayoutBecame, MessageKey> = { paid: 'tower.po.yes.paid', failed: 'tower.po.yes.failed', back: 'tower.po.yes.back' };
const DONE: Record<PayoutBecame, MessageKey> = { paid: 'tower.po.done.paid', failed: 'tower.po.done.failed', back: 'tower.po.done.back' };
const WHY_IS: Record<'refused' | 'nothing' | 'recalled', MessageKey> = { refused: 'tower.po.why.refused.is', nothing: 'tower.po.why.nothing.is', recalled: 'tower.po.why.recalled.is' };
const NOT_IS: Record<Exclude<PayoutNot, 'mine'>, MessageKey> = { notThere: 'tower.po.not.notThere.is', otherSum: 'tower.po.not.otherSum.is', otherPayee: 'tower.po.not.otherPayee.is', there: 'tower.po.not.there.is' };

interface Ctx {
  s: PayoutSheet;
  d: PayoutDraft;
  set: (over: Partial<PayoutDraft>) => void;
  goTo: (step: PayoutStep) => void;
}

const payeeOf = (s: PayoutSheet, t: Translate): string => s.payee ?? t(KIND_WORDS[s.kind]);

export function PayoutSteps({ state, actions, id, onLeave }: { state: TowerState; actions: TowerActions; id: string; onLeave: (currency?: string) => void }) {
  const t = useT();
  const client = actions.client();
  const me = state.who?.name ?? '';
  const [s, setSheet] = useState<PayoutSheet | null>(null);
  const [at, setAt] = useState<PayoutStep>('which');
  const [, redraw] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const live = useRef(true);

  const read = async (first: boolean) => {
    const r = (await client?.api.payoutAnswer(id)) as unknown as Result<PayoutSheet> | undefined;
    if (!live.current || !r) return;
    if (r.error || !r.data) return first && r.error ? setError(refusalSentence(r.error)) : undefined;
    setSheet(r.data);
    // Asked already, or over: what is left is the decision.
    if (r.data.ask || !canBeSaid(r.data)) setAt('decide');
  };
  useEffect(() => {
    live.current = true;
    setSheet(null);
    setError(null);
    void read(true);
    return () => {
      live.current = false;
    };
  }, [id, Boolean(client)]);

  const d: PayoutDraft = s ? readPayout(me, s) : { ref: '', sum: '' };
  const set = (over: Partial<PayoutDraft>) => {
    if (!s) return;
    keepPayout(me, id, { ...readPayout(me, s), ...over });
    redraw((x) => x + 1);
  };
  const goTo = (to: PayoutStep) => {
    setError(null);
    setAt(to);
  };
  const act = async (write: () => Promise<unknown>) => {
    if (!client || !s) return;
    setBusy(true);
    setError(null);
    const r = (await write()) as Result<PayoutSaid>;
    if (!live.current) return;
    setBusy(false);
    if (r.error || !r.data) {
      if (r.error) setError(refusalSentence(r.error));
      // What stood in the way is often what a colleague, or M-Pesa, did meanwhile: what stands there is read again.
      void read(false);
      return;
    }
    keepPayout(me, id, null);
    const became = r.data.sheet.last?.became;
    setDone(r.data.state === 'done' && became ? t(DONE[became], { amount: amount(s.amount, s.currency), name: payeeOf(s, t) }) : t(r.data.state === 'waits' ? 'tower.po.done.waits' : 'tower.po.done.again'));
    void actions.refresh();
  };

  const over = done !== null;
  const list = s ? payoutSteps(s, d, at, over) : [{ key: 'which' as const, state: 'now' as const, open: false }];
  const ctx: Ctx | null = s ? { s, d, set, goTo } : null;
  const by = me ? { by: me } : {};
  const nameOf = (key: PayoutStep): MessageKey => (key !== 'decide' ? NAMES[key] : s?.ask ? 'tower.jn.second' : s && !canBeSaid(s) ? 'tower.nm.decided' : NAMES.decide);
  return (
    <GuidedSteps
      title={s ? t('tower.po.title', { amount: amount(s.amount, s.currency), name: payeeOf(s, t) }) : t('tower.po.open')}
      steps={list.map((x) => ({ ...x, name: t(nameOf(x.key)) }))}
      at={over ? 'decide' : at}
      onAt={goTo}
      onLeave={() => onLeave(s?.currency)}
      lookup={LOOKS[at] && !over ? <Lookup of={LOOKS[at]!} /> : undefined}
    >
      {done ? (
        <p class="twr-done" role="status">
          <Icon name="check" size={16} />
          {done}
        </p>
      ) : null}
      {error ? (
        <p class="cerr" role="alert">
          <Abbreviated text={error} />
        </p>
      ) : null}
      {over ? (
        <div>
          <button type="button" class="cbtn cbtn--primary" onClick={() => onLeave(s?.currency)}>
            {t('common.done')}
          </button>
        </div>
      ) : !ctx ? (
        error ? null : <p class="cons__empty">{t('tower.imports.loading')}</p>
      ) : at === 'which' ? (
        <WhichPart {...ctx} />
      ) : at === 'look' ? (
        <LookPart {...ctx} />
      ) : ctx.s.ask ? (
        <SecondPart
          {...ctx}
          row={ctx.s.ask}
          busy={busy}
          onYes={(said) => void act(() => client!.api.payoutSecond(id, { at: ctx.s.ask!.at, ...said, ...by }))}
          onNo={(why) => void act(() => client!.api.payoutNot(id, { at: ctx.s.ask!.at, why, ...by }))}
        />
      ) : !canBeSaid(ctx.s) ? (
        <dl class="cons__facts">
          <PaymentFacts s={ctx.s} />
          {ctx.s.last ? <RowFacts row={ctx.s.last} /> : null}
        </dl>
      ) : (
        <DecidePart {...ctx} busy={busy} onSay={() => void act(() => client!.api.sayPayout(id, toSay(d, me || undefined)))} />
      )}
    </GuidedSteps>
  );
}

/* --------------------------------------------------------------------------------------------- the same pieces -- */

/** What is still wanted here, and the way on. */
function Foot({ step, ...c }: Ctx & { step: PayoutStep }) {
  const t = useT();
  const i = PAYOUT_STEPS.indexOf(step);
  const want = wantsIn(step, c.d, c.s);
  const words: Record<PayoutWant, string> = {
    became: t('tower.po.wants.became'),
    wait: t('tower.po.wait', { at: c.s.waitsUntil ? stamp(c.s.waitsUntil) : '' }),
    looked: t('tower.po.wants.looked'),
    ref: t('tower.po.wants.ref'),
    sum: t('tower.po.wants.sum'),
    why: t('tower.po.wants.why'),
  };
  return (
    <>
      {want ? <p class="chint">{words[want]}</p> : null}
      <OnFoot onBack={i > 0 ? () => c.goTo(PAYOUT_STEPS[i - 1]) : undefined} onNext={() => c.goTo(PAYOUT_STEPS[i + 1])} primary disabled={want !== null} />
    </>
  );
}

/** The payment itself: who, how much, for which day, to which number. What a statement is read beside. */
function PaymentFacts({ s }: { s: PayoutSheet }) {
  const t = useT();
  const who = [s.raisedBy, s.approvedBy].filter(Boolean).join(' · ');
  return (
    <>
      <Fact k={t('tower.money.col.payee')}>
        <span dir="auto">{s.payee ? `${s.payee} · ${t(KIND_WORDS[s.kind])}` : t(KIND_WORDS[s.kind])}</span>
      </Fact>
      <Fact k={t('tower.money.col.amount')}>{amount(s.amount, s.currency)}</Fact>
      <Fact k={t('tower.po.f.from')}>
        <span dir="auto">{s.company}</span>
      </Fact>
      {s.to ? (
        <Fact k={t('tower.po.f.number')}>
          <bdi dir="ltr">{s.to}</bdi>
        </Fact>
      ) : null}
      <Fact k={t('tower.po.f.day')}>{stampDay(s.day)}</Fact>
      {s.sentAt ? <Fact k={t('tower.po.f.sent')}>{stamp(s.sentAt)}</Fact> : null}
      {s.paidAt ? <Fact k={t('tower.po.f.paid')}>{stamp(s.paidAt)}</Fact> : null}
      {s.ref ? (
        <Fact k={t('tower.po.ref')}>
          <bdi dir="ltr">{s.ref}</bdi>
        </Fact>
      ) : null}
      {who ? <Fact k={t('tower.po.f.who')}>{who}</Fact> : null}
      {s.note ? (
        <Fact k={t('tower.po.f.note')}>
          <span dir="auto">{s.note}</span>
        </Fact>
      ) : null}
    </>
  );
}

/** What one of us said of it, for whoever reads it next. Its number is not among it while it waits: the second person reads that themselves. */
function RowFacts({ row }: { row: PayoutAnswerRow }) {
  const t = useT();
  return (
    <>
      <Fact k={t('tower.po.f.became')}>{t(BECAME[row.became])}</Fact>
      {row.why ? <Fact k={t('tower.po.why')}>{t(WHY_WORDS[row.why])}</Fact> : null}
      {row.because.length ? <Fact k={t('tower.nm.f.two')}>{row.because.map((x) => t(TWO_WORDS[x])).join(' · ')}</Fact> : null}
      {row.state === 'done' && row.decidedAt ? (
        <Fact k={t('tower.jn.f.twoOf')}>{row.second ? t('tower.jn.f.twoOf.is', { first: row.by, second: row.second, day: stampDay(row.decidedAt) }) : `${row.by}, ${stampDay(row.decidedAt)}`}</Fact>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------------------- 1. which payment, and what became of it -- */

function WhichPart(c: Ctx) {
  const { s, d, set } = c;
  const t = useT();
  const was = s.last;
  return (
    <>
      <p>{t(s.status === 'settled' ? 'tower.po.which.paid' : 'tower.po.which.lede')}</p>
      <dl class="cons__facts">
        <PaymentFacts s={s} />
        {was?.state === 'not' && was.not && was.decidedAt ? <Fact k={t('tower.po.f.said')}>{`${t(BECAME[was.became])}. ${t(NOT_WORDS[was.not])} (${was.second ?? was.by}, ${stampDay(was.decidedAt)})`}</Fact> : null}
      </dl>
      <div class="twr-choices" role="radiogroup" aria-label={t('tower.po.f.became')}>
        {s.status === 'settled' ? (
          <Choice on name={t(BECAME.back)} is={t('tower.po.back.is')} onPick={() => set({ became: 'back' })} />
        ) : (
          <>
            <Choice on={d.became === 'paid'} name={t(BECAME.paid)} is={t('tower.po.paid.is')} onPick={() => set({ became: 'paid' })} />
            <Choice on={d.became === 'failed'} name={t(BECAME.failed)} is={t(s.takeOut ? 'tower.po.failed.isBalance' : 'tower.po.failed.is')} onPick={() => set({ became: 'failed' })} />
          </>
        )}
      </div>
      <Foot {...c} step="which" />
    </>
  );
}

/* ------------------------------------------------------------------------------------------- 2. what the statement says -- */

function Whys({ s, d, set }: Ctx) {
  const t = useT();
  const is = (w: PayoutWhy): string => t(w === 'number' || w === 'closed' ? (asksPayee(s, w) ? 'tower.po.why.asked' : 'tower.po.why.askThem') : WHY_IS[w]);
  return (
    <>
      <p class="twr-clear__t">{t('tower.po.why')}</p>
      <div class="twr-choices" role="radiogroup" aria-label={t('tower.po.why')}>
        {WHYS[d.became!].map((w) => (
          <Choice key={w} on={d.why === w} name={t(WHY_WORDS[w])} is={is(w)} onPick={() => set({ why: w })} />
        ))}
      </div>
    </>
  );
}

function LookPart(c: Ctx) {
  const { s, d, set, goTo } = c;
  const t = useT();
  if (!d.became) return <NotYet said={t('tower.sf.first', { step: t(NAMES.which) })} go={t(NAMES.which)} onGo={() => goTo('which')} />;
  const same = sameSum(d.sum, s.amount);
  return (
    <>
      <p>{t(s.way === 'mpesa' ? 'tower.po.look.mpesa' : 'tower.po.look.bank')}</p>
      <dl class="cons__facts">
        <PaymentFacts s={s} />
      </dl>
      {d.became === 'failed' ? (
        <>
          <div class="twr-choices" role="radiogroup" aria-label={t('tower.po.look')}>
            <Choice on={Boolean(d.nothingLeft)} name={t('tower.po.left.no')} is={t('tower.po.left.no.is')} onPick={() => set({ nothingLeft: true })} />
            <Choice on={false} name={t('tower.po.left.yes')} is={t('tower.po.left.yes.is')} onPick={() => set({ became: 'paid', nothingLeft: undefined, why: undefined })} />
          </div>
          {d.nothingLeft ? <Whys {...c} /> : null}
        </>
      ) : (
        <>
          <label class="cfield">
            <span class="cfield__label">{t(d.became === 'back' ? 'tower.po.refBack' : 'tower.po.ref')}</span>
            <input id="po-ref" class="cinput" dir="ltr" autoComplete="off" maxLength={60} value={d.ref} onInput={(x) => set({ ref: x.currentTarget.value })} />
            <span class="chint">{t(d.became === 'back' ? 'tower.po.refBack.hint' : 'tower.po.ref.hint')}</span>
          </label>
          <label class="cfield">
            <span class="cfield__label">{t('tower.po.sum')}</span>
            <input id="po-sum" class="cinput" dir="ltr" inputMode="decimal" autoComplete="off" maxLength={20} value={d.sum} onInput={(x) => set({ sum: x.currentTarget.value })} />
          </label>
          {same === undefined ? null : (
            <p class={same ? 'twr-done' : 'cerr'} role="status" data-sum={same ? 'same' : 'other'}>
              {same ? <Icon name="check" size={16} /> : null}
              {same ? t('tower.po.sum.same') : t(d.became === 'back' ? 'tower.po.sum.otherBack' : 'tower.po.sum.other', { amount: amount(s.amount, s.currency) })}
            </p>
          )}
          {d.became === 'back' ? <Whys {...c} /> : null}
        </>
      )}
      <Foot {...c} step="look" />
    </>
  );
}

/* --------------------------------------------------------------------------------------------- 3. the decision -- */

/** Who can be the second: the first few by name. */
const namesSaid = (names: string[], t: Translate): string => (names.length > 4 ? t('tower.jn.b.someOf', { names: names.slice(0, 4).join(', '), n: names.length - 4 }) : t('tower.jn.b.oneOf', { names: names.join(', ') }));

const WHAT: Record<PayoutBecame, readonly [MessageKey, MessageKey]> = {
  paid: ['tower.po.b.paid', 'tower.po.b.paid'],
  failed: ['tower.po.b.failed', 'tower.po.b.failedBalance'],
  back: ['tower.po.b.back', 'tower.po.b.backBalance'],
};
const whatOf = (s: PayoutSheet, became: PayoutBecame, t: Translate): string => t(WHAT[became][s.takeOut ? 1 : 0], { amount: amount(s.amount, s.currency), name: payeeOf(s, t) });
const toldOf = (s: PayoutSheet, became: PayoutBecame, why: PayoutWhy | undefined, t: Translate): string => t(became !== 'paid' && asksPayee(s, why) ? 'tower.po.b.toldNumber' : 'tower.po.b.told');
const undoOf = (became: PayoutBecame, t: Translate): string => t(became === 'paid' ? 'tower.po.b.undoPaid' : 'tower.po.b.undoNot');

function DecidePart({ busy, onSay, ...c }: Ctx & { busy: boolean; onSay: () => void }) {
  const { s, d, goTo } = c;
  const t = useT();
  const open = openBefore(d, s);
  const foot = <OnFoot onBack={() => goTo('look')} />;
  if (open || !d.became) {
    const step = open ?? 'which';
    return (
      <>
        <NotYet said={t('tower.sf.first', { step: t(NAMES[step]) })} go={t(NAMES[step])} onGo={() => goTo(step)} />
        {foot}
      </>
    );
  }
  const two = becauseOf(d, s);
  const above = amount(s.twoAbove, s.currency);
  const what = whatOf(s, d.became, t);
  const nobody = two.length > 0 && !s.seconds.length;
  return (
    <>
      <dl class="cons__facts">
        <PaymentFacts s={s} />
        <Fact k={t('tower.po.f.became')}>{t(BECAME[d.became])}</Fact>
        {d.became === 'failed' ? null : (
          <Fact k={t(d.became === 'back' ? 'tower.po.refBack' : 'tower.po.ref')}>
            <bdi dir="ltr">{d.ref.trim()}</bdi>
          </Fact>
        )}
        {d.why && d.became !== 'paid' ? <Fact k={t('tower.po.why')}>{t(WHY_WORDS[d.why])}</Fact> : null}
      </dl>
      {two.map((x) => (
        <p key={x}>{x === 'sum' ? t('tower.nm.decide.sum', { above }) : t('tower.po.decide.again')}</p>
      ))}
      {nobody ? (
        <p class="cerr" role="status">
          {t('tower.nm.noSecond')}
        </p>
      ) : (
        <BeforeItHappens
          said={
            two.length
              ? { what, who: namesSaid(s.seconds, t), when: t('tower.jn.b.when2'), told: t('tower.jn.b.told2'), undo: t('tower.nm.b.undo2') }
              : { what, who: t('tower.nm.b.one', { above }), when: `${t('tower.zp.now')}.`, told: toldOf(s, d.became, d.why, t), undo: undoOf(d.became, t) }
          }
        >
          <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={onSay}>
            {two.length ? null : <Icon name="check" size={16} />}
            {t(two.length ? 'tower.jn.do.second' : YES[d.became])}
          </button>
        </BeforeItHappens>
      )}
      {foot}
    </>
  );
}

/** It waits for a second person, who looks at the statement too: how its number ends there, or that nothing left. The first may take it back. */
function SecondPart({ s, row, busy, onYes, onNo }: Ctx & { row: PayoutAnswerRow; busy: boolean; onYes: (said: { ends?: string; nothingLeft?: boolean }) => void; onNo: (why: PayoutNot) => void }) {
  const t = useT();
  const [ends, setEnds] = useState('');
  const [looked, setLooked] = useState(false);
  const [saysNo, setSaysNo] = useState(false);
  const [no, setNo] = useState<PayoutNot | null>(null);
  const through = row.became === 'failed' ? looked : signsOf(ends).length >= ENDS;
  const yes = (
    <BeforeItHappens said={{ what: whatOf(s, row.became, t), who: t('tower.jn.b.two', { by: row.by }), when: `${t('tower.zp.now')}.`, told: toldOf(s, row.became, row.why, t), undo: undoOf(row.became, t) }}>
      <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => onYes(row.became === 'failed' ? { nothingLeft: true } : { ends: ends.trim() })}>
        <Icon name="check" size={16} />
        {t(YES[row.became])}
      </button>
    </BeforeItHappens>
  );
  return (
    <>
      <p>{!row.yours ? t('tower.nm.asked', { by: row.by, day: stampDay(row.at) }) : s.seconds.length ? t('tower.nm.yours', { names: s.seconds.slice(0, 4).join(', ') }) : t('tower.nm.noSecond')}</p>
      <dl class="cons__facts">
        <PaymentFacts s={s} />
        <RowFacts row={row} />
      </dl>
      {row.yours ? (
        <div>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => onNo('mine')}>
            {t('tower.nm.do.askNoMore')}
          </button>
        </div>
      ) : saysNo ? (
        <div class="twr-before twr-before--wide">
          <p class="twr-clear__t">{t('tower.po.not')}</p>
          <div class="twr-choices" role="radiogroup" aria-label={t('tower.po.not')}>
            {notsOf(row.became).map((x) => (
              <Choice key={x} on={no === x} name={t(NOT_WORDS[x])} is={t(NOT_IS[x])} onPick={() => setNo(x)} />
            ))}
          </div>
          <span class="twr-panelend">
            <button type="button" class="cbtn cbtn--primary" disabled={busy || !no} onClick={() => no && onNo(no)}>
              {t('tower.po.do.not', { by: row.by })}
            </button>
            <button type="button" class="cbtn cbtn--ghost" onClick={() => setSaysNo(false)}>
              {t('common.cancel')}
            </button>
          </span>
        </div>
      ) : (
        <>
          <p>{t(s.way === 'mpesa' ? 'tower.po.look.mpesa' : 'tower.po.look.bank')}</p>
          {row.became === 'failed' ? (
            <label class="checkline">
              <input id="po-looked" type="checkbox" checked={looked} onChange={(x) => setLooked(x.currentTarget.checked)} />
              <span>{t('tower.po.second.none')}</span>
            </label>
          ) : (
            <label class="cfield">
              <span class="cfield__label">{t(row.became === 'back' ? 'tower.po.endsBack' : 'tower.po.ends')}</span>
              <input id="po-ends" class="cinput" dir="ltr" autoComplete="off" maxLength={12} value={ends} onInput={(x) => setEnds(x.currentTarget.value)} />
              <span class="chint">{t('tower.po.ends.hint', { by: row.by })}</span>
            </label>
          )}
          {through ? yes : <p class="chint">{t(row.became === 'failed' ? 'tower.nm.wants.looked' : 'tower.po.wants.ends')}</p>}
          <div>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setSaysNo(true)}>
              {t('tower.nm.do.not')}
            </button>
          </div>
        </>
      )}
    </>
  );
}

/* ---------------------------------------------------------------------------------------------- on “Money” -- */

/** Those that wait for a second person: at a company, the ones in its own money. Each opens its steps. */
export function PayoutWaitsPanel({ state, actions, company }: { state: TowerState; actions: TowerActions; company?: EntityRow }) {
  const t = useT();
  const client = actions.client?.() ?? null;
  const [waits, setWaits] = useState<PayoutWaitRow[]>([]);
  useEffect(() => {
    if (!client?.api.payoutWaits) return;
    let live = true;
    void (client.api.payoutWaits() as unknown as Promise<Result<{ waits: PayoutWaitRow[] }>>).then((r) => live && !r.error && r.data && setWaits(r.data.waits));
    return () => {
      live = false;
    };
  }, [Boolean(client), state.readAt, state.payouts]);
  const here = waits.filter((w) => !company || standsAt(w.currency, company, state.entities ?? []));
  if (!here.length) return null;
  return (
    <section class="cons__panel" style="margin-top:18px" data-payout-waits>
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.po.waits')}</span>
        <span class="ctbl__sub">{here.length}</span>
      </div>
      <p class="cons__lede">{t('tower.po.waits.lede')}</p>
      <ul class="twr-oc__list" aria-label={t('tower.po.waits')}>
        {here.map((w) => (
          <li key={w.payoutId}>
            <button type="button" class="twr-oc__line" data-wait={w.payoutId} onClick={() => openPayout(w.payoutId)}>
              <span>
                <span dir="auto">{[amount(w.amount, w.currency), w.payee ?? t(KIND_WORDS[w.kind]), t(BECAME[w.became])].join(' · ')}</span>
                <span class="chint">{w.yours ? t('tower.jn.panel.yours') : t('tower.jn.panel.by', { by: w.by })}</span>
              </span>
              <Icon name="chevronRight" size={16} class="twr-oc__go" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
