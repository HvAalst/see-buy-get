import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Result } from '../../../lib/sbg';
import { telOf } from '../../../shared/hubReach';
import { useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { platformOf } from '../../../shared/install';
import { Icon, Listing, refusalSentence } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { PastLink } from '../../../shared/ui/PastLink';
import { BeforeItHappens, Choice, GuidedSteps, Lookup, type LookupKey } from '../GuidedSteps';
import { signsOf, WHY_LEAST, WHY_MOST } from '../joinSteps';
import type { EntityRow } from '../money';
import {
  becauseOf,
  chosen,
  FIND_LEAST,
  keepName,
  KIND_WORDS,
  nameSteps,
  nameStepsOf,
  openBefore,
  openNaming,
  PROOF_WORDS,
  readName,
  RECEIPT_LEAST,
  sameOne,
  saysItself,
  standsAt,
  toCredit,
  TWO_WORDS,
  wantsIn,
  whoOf,
  WHY_WORDS,
  type HandDone,
  type HandList,
  type HandPayee,
  type HandRow,
  type HandSheet,
  type NameDraft,
  type NameStep,
  type NameWant,
  type NotFoundWhy,
  type TypedRow,
} from '../nameSteps';
import { countryNameOf } from '../presence';
import { amount } from '../queues';
import { stamp, stampDay } from '../stamp';
import type { TowerActions, TowerState } from '../useTowerApp';
import { Fact, NotYet, OnFoot } from './countryStepCtx';
import { DocumentStrip, throughDoor } from './DocumentStrip';

/**
 * 2027-01-01 — A PAYMENT THAT CAME WITHOUT A NAME, STEP BY STEP, in place of a list of shops of which one press credited one: what came in, whose
 * it is, how we know, and the decision, by one of us or by two; the second person's part; and the way back, both for a name that was wrong and
 * for money that is nobody's of ours. The rules are in nameSteps.ts.
 */
const NAMES: Record<NameStep, MessageKey> = { came: 'tower.nm.came', whose: 'tower.nm.whose', how: 'tower.nm.how', decide: 'tower.nm.decide' };
const LOOKS: Partial<Record<NameStep, LookupKey>> = { how: 'nameHow', decide: 'nameSecond' };
const WANTS: Record<NameWant, MessageKey> = { to: 'tower.nm.wants.to', proof: 'tower.nm.wants.proof', receipt: 'tower.nm.wants.receipt', why: 'tower.jn.wants.why', sent: 'tower.nm.wants.sent' };

interface Ctx {
  s: HandSheet;
  d: NameDraft;
  state: TowerState;
  actions: TowerActions;
  set: (over: Partial<NameDraft>) => void;
  put: (d: NameDraft) => void;
  goTo: (step: NameStep) => void;
}

export function NameSteps({ state, actions, id, onLeave }: { state: TowerState; actions: TowerActions; id: string; onLeave: (currency?: string) => void }) {
  const t = useT();
  const client = actions.client();
  const me = state.who?.name ?? '';
  const [s, setSheet] = useState<HandSheet | null>(null);
  const [at, setAt] = useState<NameStep>('came');
  const [, redraw] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const live = useRef(true);

  const read = async (first: boolean) => {
    const r = (await client?.api.handCredit(id)) as unknown as Result<HandSheet> | undefined;
    if (!live.current || !r) return;
    if (r.error || !r.data) return first ? setError(refusalSentence(r.error ?? null)) : undefined;
    setSheet(r.data);
    if (first && (r.data.ask || r.data.decided)) setAt('decide');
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

  const d = readName(me, id);
  const put = (next: NameDraft) => {
    keepName(me, id, next);
    redraw((x) => x + 1);
  };
  const set = (over: Partial<NameDraft>) => put({ ...readName(me, id), ...over });
  const goTo = (to: NameStep) => {
    setError(null);
    setAt(to);
  };
  const act = async (write: () => Promise<unknown>) => {
    if (!client || !s) return;
    setBusy(true);
    setError(null);
    const r = (await write()) as Result<HandDone>;
    if (!live.current) return;
    setBusy(false);
    if (r.error || !r.data) {
      setError(refusalSentence(r.error ?? null));
      // What stood in the way is often what a colleague, or the provider, did meanwhile: what stands there is read again.
      void read(false);
      return;
    }
    const sum = amount(s.amount, s.currency);
    const to = r.data.row?.to?.name;
    keepName(me, id, null);
    setDone(r.data.state === 'credited' ? (to ? t('tower.nm.done.credited', { amount: sum, name: to }) : t('tower.nm.done.unnamed')) : t(`tower.nm.done.${r.data.state}`));
    void actions.refresh();
  };

  const over = done !== null;
  const list = s ? nameSteps(s, d, at, over) : [{ key: 'came' as const, state: 'now' as const, open: false }];
  const ctx: Ctx | null = s ? { s, d, state, actions, set, put, goTo } : null;
  const by = me ? { by: me } : {};
  const nameOf = (key: NameStep): MessageKey => (key === 'how' && d.nobody ? 'tower.nm.howBack' : key !== 'decide' ? NAMES[key] : s?.ask ? 'tower.jn.second' : s?.decided ? 'tower.nm.decided' : d.nobody ? 'tower.nm.decideBack' : NAMES.decide);
  return (
    <GuidedSteps
      title={s ? t(s.kind === 'unnamed' ? 'tower.nm.titleOf' : 'tower.nm.titleWord', { amount: amount(s.amount, s.currency) }) : t('tower.nm.open')}
      steps={list.map((x) => ({ ...x, name: t(nameOf(x.key)) }))}
      at={over ? 'decide' : at}
      onAt={goTo}
      onLeave={() => onLeave(s?.currency)}
      lookup={LOOKS[at] && !over && !(at === 'how' && d.nobody) ? <Lookup of={LOOKS[at]!} /> : undefined}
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
      ) : at === 'came' ? (
        <CamePart {...ctx} />
      ) : at === 'whose' ? (
        <WhosePart {...ctx} />
      ) : at === 'how' ? (
        d.nobody ? <SentBackPart {...ctx} /> : <HowPart {...ctx} />
      ) : ctx.s.decided ? (
        <DecidedPart {...ctx} row={ctx.s.decided} busy={busy} onTakeBack={(reason) => void act(() => client!.api.takeNameBack(id, { reason, ...by }))} />
      ) : ctx.s.ask ? (
        <SecondPart
          {...ctx}
          row={ctx.s.ask}
          busy={busy}
          onYes={(when) => void act(() => client!.api.nameSecond(id, { at: when, ...by }))}
          onNo={(when, reason) => void act(() => client!.api.nameNot(id, { at: when, reason, ...by }))}
        />
      ) : (
        <DecidePart
          {...ctx}
          busy={busy}
          onCredit={() => void act(() => client!.api.nameIt(id, toCredit(d, me || undefined)))}
          onBack={() => void act(() => client!.api.paymentWentBack(id, { receipt: d.sent.trim(), why: d.why.trim(), ...by }))}
        />
      )}
    </GuidedSteps>
  );
}

/* --------------------------------------------------------------------------------------------- the same pieces -- */

const Warn = ({ children }: { children: ComponentChildren }) => (
  <p class="cerr" role="status">
    {children}
  </p>
);

/** What is still wanted here, and the way on. */
function Foot({ step, ...c }: Ctx & { step: NameStep }) {
  const t = useT();
  const order = nameStepsOf(c.s);
  const at = order.indexOf(step);
  const want = wantsIn(step, c.d);
  return (
    <>
      {want ? <p class="chint">{t(WANTS[want])}</p> : null}
      <OnFoot onBack={at > 0 ? () => c.goTo(order[at - 1]) : undefined} onNext={() => c.goTo(order[at + 1])} primary disabled={want !== null} />
    </>
  );
}

/** What the payment says of itself: how much, when, from where, and what they typed as a reference. */
function CameFacts({ s }: { s: HandSheet }) {
  const t = useT();
  if (s.kind !== 'unnamed') return <Fact k={t('tower.nm.f.amount')}>{amount(s.amount, s.currency)}</Fact>;
  return (
    <>
      <Fact k={t('tower.nm.f.amount')}>{amount(s.amount, s.currency)}</Fact>
      <Fact k={t('tower.nm.f.at')}>{stamp(s.at)}</Fact>
      <Fact k={t('tower.money.in.unmatchedCol.from')}>
        <span dir="auto">{s.from || t('tower.jn.f.none')}</span>
      </Fact>
      <Fact k={t('tower.nm.f.reference')}>
        <bdi dir="ltr">{s.reference || t('tower.nm.f.noReference')}</bdi>
      </Fact>
    </>
  );
}

/** Who it is, with what tells two of one name apart, and the name it was found by where it has another one now. */
const whoLine = (p: HandPayee, state: TowerState, t: Translate): string => [p.formerly ? t('shop.formerly', { name: p.formerly }) : '', t(KIND_WORDS[p.kind]), p.line, p.country ? countryNameOf(p.country, state.catalogue) : ''].filter(Boolean).join(' · ');

/** A box for a reason, said in full. */
function Words({ id, label, hint, value, onInput }: { id: string; label: string; hint: string; value: string; onInput: (v: string) => void }) {
  return (
    <label class="cfield">
      <span class="cfield__label">{label}</span>
      <textarea id={id} class="cinput" dir="auto" rows={4} maxLength={WHY_MOST} value={value} onInput={(x) => onInput(x.currentTarget.value)} />
      <span class="chint">{hint}</span>
    </label>
  );
}

/** 2027-01-02 — what they showed of it, through their own door, and what it is worth: a help to whoever looks, never the proof. */
function TheirPicture({ who, picture, state, actions }: { who: string; picture: string | undefined; state: Pick<TowerState, 'busyId'>; actions: TowerActions }) {
  const t = useT();
  if (!picture) return null;
  return (
    <>
      <DocumentStrip refs={[picture]} state={state} actions={actions} titleKey="tower.nm.pic" emptyKey="tower.nm.pic.gone" goneKey="tower.nm.pic.gone" load={throughDoor(actions, (api, id, v) => api.typedPictureBlob(who, id, v))} />
      <p class="chint">{t('tower.nm.pic.note')}</p>
    </>
  );
}

/** Call the shop or the store: its number is asked when this is pressed, and noted. */
function CallTheShop({ s, to, actions }: Pick<Ctx, 's' | 'actions'> & { to: HandPayee }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const [dial, setDial] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (to.kind !== 'agent' && to.kind !== 'vendor') return null;
  if (!to.callHeld) return <p class="chint">{t('tower.st.call.none')}</p>;
  const ask = async () => {
    const client = actions.client();
    if (!client) return;
    setAsking(true);
    setError(null);
    const r = (await client.api.reachWhoPaid(s.id, to.id)) as unknown as Result<{ phone?: string }>;
    setAsking(false);
    if (r.error) return setError(refusalSentence(r.error));
    if (!r.data?.phone) return setError(t('tower.st.call.none'));
    setDial(telOf(r.data.phone));
  };
  return (
    <div>
      {dial ? (
        <a class="cbtn cbtn--primary" href={dial}>
          <Icon name="phone" size={16} />
          {t('tower.badgePhotos.callNow')}
        </a>
      ) : (
        <button type="button" class="cbtn cbtn--ghost" disabled={asking} onClick={() => void ask()}>
          <Icon name="phone" size={16} />
          {t(to.kind === 'vendor' ? 'tower.nm.call.store' : 'tower.st.call.shop')}
        </button>
      )}
      <p class="chint">{t('tower.badgePhotos.callNowNote')}</p>
      {dial && platformOf() === 'other' ? <p class="chint">{t('tower.badgePhotos.callNowDesk')}</p> : null}
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------- 1. what came in -- */

function CamePart(c: Ctx) {
  const { s } = c;
  const t = useT();
  return (
    <>
      <p>{t(s.kind === 'unnamed' ? 'tower.nm.came.lede' : 'tower.nm.came.ledeWord')}</p>
      <dl class="cons__facts">
        <CameFacts s={s} />
        {s.kind === 'unnamed' ? <Fact k={t('tower.nm.f.because')}>{t(WHY_WORDS[s.because])}</Fact> : null}
        {s.receiptStarts ? (
          <Fact k={t('tower.nm.f.starts')}>
            <bdi dir="ltr">{s.receiptStarts}…</bdi>
          </Fact>
        ) : null}
        {s.before ? (
          <Fact k={t('tower.nm.f.before')}>
            <span dir="auto">{s.before}</span>
          </Fact>
        ) : null}
      </dl>
      {s.receiptStarts ? <p class="chint">{t('tower.nm.came.hidden')}</p> : null}
      <Foot {...c} step="came" />
    </>
  );
}

/* --------------------------------------------------------------------------------------------- 2. whose it is -- */

/** What speaks for them, in words: how near their reference is, the sum, when they asked. */
function forThem(p: HandPayee, currency: string, state: TowerState, t: Translate): string {
  const near = p.signsApart ? t('tower.nm.p.apart', { n: p.signsApart }) : '';
  const same = p.sameSum ? t('tower.nm.p.same') : '';
  const asked = p.askedAt ? t('tower.nm.p.asked', { amount: amount(p.askedAmount, currency), day: stampDay(p.askedAt) }) : '';
  const typed = p.typedAt ? t('tower.nm.p.typed', { day: stampDay(p.typedAt) }) : '';
  return [typed, whoLine(p, state, t), near, same, asked, p.askedOver ? t('tower.nm.p.over') : '', p.stopped ? t('tower.nm.p.stopped') : ''].filter(Boolean).join(' · ');
}

function WhosePart(c: Ctx) {
  const { s, d, set, put, state, actions } = c;
  const t = useT();
  const [found, setFound] = useState<HandPayee[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);
  const look = async (q: string) => {
    const mine = ++turn.current;
    setError(null);
    const client = actions.client();
    if (!client || q.trim().length < FIND_LEAST) return setFound(null);
    const r = (await client.api.findWhoPaid(s.id, q.trim())) as unknown as Result<{ items: HandPayee[] }>;
    if (mine !== turn.current) return;
    if (r.error || !r.data) return setError(refusalSentence(r.error ?? null));
    setFound(r.data.items);
  };
  useEffect(() => void look(d.q), []);
  const pick = (to: HandPayee | null) => put(chosen(d, to));
  // One chosen by name stays in sight when something else is looked for.
  const shown = [...(found ?? []), ...(d.to && !found?.some((p) => sameOne(d.to, p)) && !s.likely.some((p) => sameOne(d.to, p)) ? [d.to] : [])];
  return (
    <>
      <p>{t(s.likely.length ? 'tower.nm.whose.lede' : 'tower.nm.whose.none')}</p>
      <div class="twr-choices" role="radiogroup" aria-label={t('tower.nm.whose')}>
        {s.likely.map((p) => (
          <Choice key={p.fundingId} on={sameOne(d.to, p)} name={<span dir="auto">{p.name}</span>} is={forThem(p, s.currency, state, t)} onPick={() => pick(p)} />
        ))}
        {shown.map((p) => (
          <Choice key={p.id} on={sameOne(d.to, p)} name={<span dir="auto">{p.name}</span>} is={forThem(p, s.currency, state, t)} onPick={() => pick(p)} />
        ))}
        <Choice on={Boolean(d.nobody)} name={t('tower.nm.nobody')} is={t('tower.nm.nobody.is')} onPick={() => pick(null)} />
      </div>
      <label class="cfield">
        <span class="cfield__label">{t('tower.nm.find')}</span>
        <input
          id="nm-find"
          class="cinput"
          dir="auto"
          autoComplete="off"
          maxLength={80}
          value={d.q}
          onInput={(x) => {
            set({ q: x.currentTarget.value });
            void look(x.currentTarget.value);
          }}
        />
        <span class="chint">{t('tower.nm.find.hint')}</span>
      </label>
      {found && !found.length ? (
        <p class="chint" role="status">
          {t('tower.nm.find.none')}
        </p>
      ) : null}
      {error ? <p class="cerr">{error}</p> : null}
      <Foot {...c} step="whose" />
    </>
  );
}

/* --------------------------------------------------------------------------------------------- 3. how we know -- */

/** The number they read from their receipt, held against the payment's: the same or not, and never what it is. */
function ReceiptCheck({ s, d, set, actions }: Ctx) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);
  const ask = async (typed: string) => {
    const mine = ++turn.current;
    setError(null);
    set({ receipt: typed, receiptSame: undefined });
    const client = actions.client();
    if (!client || signsOf(typed).length < RECEIPT_LEAST) return;
    const r = (await client.api.sameReceipt(s.id, typed)) as unknown as Result<{ same: boolean }>;
    if (mine !== turn.current) return;
    if (r.error || !r.data) return setError(refusalSentence(r.error ?? null));
    set({ receiptSame: r.data.same });
  };
  return (
    <>
      <label class="cfield">
        <span class="cfield__label">{t('tower.nm.receipt')}</span>
        <input id="nm-receipt" class="cinput" dir="ltr" autoComplete="off" maxLength={40} value={d.receipt} onInput={(x) => void ask(x.currentTarget.value)} />
        <span class="chint">{t('tower.nm.receipt.hint')}</span>
      </label>
      {d.receiptSame === undefined ? null : (
        <p class={d.receiptSame ? 'twr-done' : 'cerr'} role="status" data-receipt={d.receiptSame ? 'same' : 'other'}>
          {d.receiptSame ? <Icon name="check" size={16} /> : null}
          {t(d.receiptSame ? 'tower.nm.receipt.same' : 'tower.nm.receipt.other')}
        </p>
      )}
      {error ? <p class="cerr">{error}</p> : null}
    </>
  );
}

function HowPart(c: Ctx) {
  const { s, d, set, goTo } = c;
  const t = useT();
  if (!d.to) return <NotYet said={t('tower.sf.first', { step: t(NAMES.whose) })} go={t(NAMES.whose)} onGo={() => goTo('whose')} />;
  return (
    <>
      <p>{t('tower.nm.how.lede', { name: d.to.name })}</p>
      <TheirPicture who={whoOf(d.to)} picture={d.to.picture} state={c.state} actions={c.actions} />
      <div class="twr-choices" role="radiogroup" aria-label={t('tower.nm.how')}>
        {saysItself(d.to) ? <Choice on={d.proof === 'near'} name={t('tower.nm.how.near')} is={t('tower.nm.how.near.is', { n: d.to.signsApart! })} onPick={() => set({ proof: 'near' })} /> : null}
        {d.to.typedAt ? <Choice on={d.proof === 'own'} name={t('tower.nm.how.own')} is={t('tower.nm.how.own.is', { day: stampDay(d.to.typedAt) })} onPick={() => set({ proof: 'own' })} /> : null}
        <Choice on={d.proof === 'receipt'} name={t('tower.nm.how.receipt')} is={t('tower.nm.how.receipt.is')} onPick={() => set({ proof: 'receipt' })} />
        <Choice on={d.proof === 'word'} name={t('tower.nm.how.word')} is={t('tower.nm.how.word.is')} onPick={() => set({ proof: 'word' })} />
      </div>
      {d.proof === 'receipt' || d.proof === 'word' ? <CallTheShop s={s} to={d.to} actions={c.actions} /> : null}
      {d.proof === 'receipt' ? <ReceiptCheck {...c} /> : null}
      {d.proof === 'word' ? <Words id="nm-why" label={t('tower.nm.how.why')} hint={t('tower.nm.how.why.hint')} value={d.why} onInput={(why) => set({ why })} /> : null}
      <Foot {...c} step="how" />
    </>
  );
}

/** Nobody's of ours: it goes back where it came from first, and is written down here. */
function SentBackPart(c: Ctx) {
  const { d, set } = c;
  const t = useT();
  return (
    <>
      <p>{t('tower.nm.back.lede')}</p>
      <label class="cfield">
        <span class="cfield__label">{t('tower.nm.back.receipt')}</span>
        <input id="nm-sent" class="cinput" dir="ltr" autoComplete="off" maxLength={80} value={d.sent} onInput={(x) => set({ sent: x.currentTarget.value })} />
      </label>
      <Words id="nm-why" label={t('tower.nm.back.why')} hint={t('tower.nm.how.why.hint')} value={d.why} onInput={(why) => set({ why })} />
      <Foot {...c} step="how" />
    </>
  );
}

/* --------------------------------------------------------------------------------------------- 4. the decision -- */

/** Who can be the second: the first few by name. */
const namesSaid = (names: string[], t: Translate): string => (names.length > 4 ? t('tower.jn.b.someOf', { names: names.slice(0, 4).join(', '), n: names.length - 4 }) : t('tower.jn.b.oneOf', { names: names.join(', ') }));

function DecidePart({ busy, onCredit, onBack, ...c }: Ctx & { busy: boolean; onCredit: () => void; onBack: () => void }) {
  const { s, d, state, goTo } = c;
  const t = useT();
  const open = openBefore(d, s);
  const foot = <OnFoot onBack={() => goTo('how')} />;
  if (open || (!d.to && !d.nobody)) {
    const step = open ?? 'whose';
    return (
      <>
        <NotYet said={t('tower.sf.first', { step: t(NAMES[step]) })} go={t(NAMES[step])} onGo={() => goTo(step)} />
        {foot}
      </>
    );
  }
  const two = becauseOf(d, s);
  const seconds = s.seconds ?? [];
  const sum = amount(s.amount, s.currency);
  const above = d.to ? amount(d.to.twoAbove ?? 0, s.currency) : '';
  const what = d.nobody ? t('tower.nm.b.back', { amount: sum }) : t(d.to!.fundingId ? 'tower.nm.b.asked' : 'tower.nm.b.credit', { amount: sum, name: d.to!.name });
  return (
    <>
      <dl class="cons__facts">
        <CameFacts s={s} />
        {d.to ? <Fact k={t('tower.nm.f.to')}>{[d.to.name, whoLine(d.to, state, t)].join(' · ')}</Fact> : <Fact k={t('tower.nm.f.sent')}><bdi dir="ltr">{d.sent.trim()}</bdi></Fact>}
        {d.proof && !d.nobody ? <Fact k={t('tower.nm.f.proof')}>{t(PROOF_WORDS[d.proof])}</Fact> : null}
        {d.nobody || d.proof === 'word' ? (
          <Fact k={t('tower.nm.f.words')}>
            <span dir="auto">{d.why.trim()}</span>
          </Fact>
        ) : null}
      </dl>
      {two.map((x) => (
        <p key={x}>{x === 'sum' ? t('tower.nm.decide.sum', { above }) : t(x === 'word' ? 'tower.nm.decide.word' : 'tower.nm.decide.back')}</p>
      ))}
      {two.length && !seconds.length ? <Warn>{t('tower.nm.noSecond')}</Warn> : null}
      {two.length && !seconds.length ? null : (
        <BeforeItHappens
          said={
            two.length
              ? { what, who: namesSaid(seconds, t), when: t('tower.jn.b.when2'), told: t('tower.jn.b.told2'), undo: t('tower.nm.b.undo2') }
              : { what, who: t('tower.nm.b.one', { above }), when: `${t('tower.zp.now')}.`, told: t('tower.nm.b.told'), undo: t('tower.nm.b.undo') }
          }
        >
          <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={d.nobody ? onBack : onCredit}>
            {two.length ? null : <Icon name="check" size={16} />}
            {t(two.length ? 'tower.jn.do.second' : 'tower.nm.do.credit')}
          </button>
        </BeforeItHappens>
      )}
      {foot}
    </>
  );
}

/** What one of us found out, for whoever reads it next. */
function RowFacts({ row, state }: { row: HandRow; state: TowerState }) {
  const t = useT();
  return (
    <>
      {row.to ? <Fact k={t('tower.nm.f.to')}>{[row.to.name, whoLine(row.to, state, t)].join(' · ')}</Fact> : null}
      <Fact k={t('tower.nm.f.proof')}>{t(row.kind === 'statement' ? 'tower.nm.proof.statement' : row.kind === 'held' ? 'tower.nm.proof.held' : row.to ? PROOF_WORDS[row.proof] : 'tower.nm.proof.back')}</Fact>
      {row.why ? (
        <Fact k={t('tower.nm.f.words')}>
          <span dir="auto">{row.why}</span>
        </Fact>
      ) : null}
      {row.receipt ? (
        <Fact k={t('tower.nm.f.receipt')}>
          <bdi dir="ltr">{row.receipt}</bdi>
        </Fact>
      ) : null}
    </>
  );
}

/** It waits for a second person: what the first found, a look of their own, and the two answers. The first may take the question back. */
function SecondPart({ row, busy, onYes, onNo, ...c }: Ctx & { row: HandRow; busy: boolean; onYes: (at: string) => void; onNo: (at: string, reason: string) => void }) {
  const { s, state } = c;
  const t = useT();
  const [looked, setLooked] = useState(false);
  const [no, setNo] = useState<string | null>(null);
  const seconds = s.seconds ?? [];
  const sum = amount(row.amount, row.currency);
  const enough = (no ?? '').trim().length >= WHY_LEAST;
  return (
    <>
      <p>{!row.yours ? t('tower.nm.asked', { by: row.by, day: stampDay(row.at) }) : seconds.length ? t('tower.nm.yours', { names: seconds.slice(0, 4).join(', ') }) : t('tower.nm.noSecond')}</p>
      <dl class="cons__facts">
        <CameFacts s={s} />
        <RowFacts row={row} state={state} />
        <Fact k={t('tower.nm.f.two')}>{row.because.map((x) => t(TWO_WORDS[x])).join(' · ')}</Fact>
      </dl>
      {row.to ? <TheirPicture who={whoOf(row.to)} picture={row.picture} state={state} actions={c.actions} /> : null}
      {row.yours || no !== null ? null : (
        <>
          {row.to ? <CallTheShop s={s} to={row.kind === 'unnamed' ? row.to : { ...row.to, kind: 'counter' }} actions={c.actions} /> : null}
          <label class="checkline">
            <input id="nm-looked" type="checkbox" checked={looked} onChange={(x) => setLooked(x.currentTarget.checked)} />
            <span>{row.receipt ? t(row.to ? 'tower.nm.looked.in' : 'tower.nm.looked.out', { receipt: row.receipt, amount: sum }) : t('tower.nm.looked.them')}</span>
          </label>
          {looked ? (
            <BeforeItHappens
              said={{
                what: row.to ? t(row.to.fundingId ? 'tower.nm.b.asked' : 'tower.nm.b.credit', { amount: sum, name: row.to.name }) : t('tower.nm.b.back', { amount: sum }),
                who: t('tower.jn.b.two', { by: row.by }),
                when: `${t('tower.zp.now')}.`,
                told: row.to ? t('tower.nm.b.told') : t('tower.nm.b.toldBack', { by: row.by }),
                undo: row.to ? t(row.kind === 'unnamed' ? 'tower.nm.b.undo' : 'tower.nm.b.undoWord') : t('tower.nm.b.undoBack'),
              }}
            >
              <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => onYes(row.at)}>
                <Icon name="check" size={16} />
                {t(row.to ? 'tower.nm.do.credit' : 'tower.nm.do.close')}
              </button>
            </BeforeItHappens>
          ) : (
            <p class="chint">{t('tower.nm.wants.looked')}</p>
          )}
        </>
      )}
      {no === null ? (
        <div>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setNo('')}>
            {t(row.yours ? 'tower.nm.do.askNoMore' : 'tower.nm.do.not')}
          </button>
        </div>
      ) : (
        <div class="twr-before twr-before--wide">
          <Words id="nm-no" label={t('tower.nm.not.why')} hint={t('tower.nm.not.hint')} value={no} onInput={setNo} />
          {enough ? null : <p class="chint">{t('tower.jn.wants.why')}</p>}
          <span class="twr-panelend">
            <button type="button" class="cbtn cbtn--primary" disabled={busy || !enough} onClick={() => onNo(row.at, no.trim())}>
              {t('tower.nm.do.again')}
            </button>
            <button type="button" class="cbtn cbtn--ghost" onClick={() => setNo(null)}>
              {t('common.cancel')}
            </button>
          </span>
        </div>
      )}
    </>
  );
}

/** It is decided: what was done, by whom, and the way back where it was credited. */
function DecidedPart({ row, busy, onTakeBack, ...c }: Ctx & { row: HandRow; busy: boolean; onTakeBack: (reason: string) => void }) {
  const t = useT();
  const [why, setWhy] = useState<string | null>(null);
  const enough = (why ?? '').trim().length >= WHY_LEAST;
  const sum = amount(row.amount, row.currency);
  return (
    <>
      <p>{row.to ? t('tower.nm.done.credited', { amount: sum, name: row.to.name }) : t('tower.nm.done.returned')}</p>
      <dl class="cons__facts">
        <CameFacts s={c.s} />
        <RowFacts row={row} state={c.state} />
        <Fact k={t('tower.jn.f.twoOf')}>{decidedBy(row, t)}</Fact>
        {c.s.alsoTyped?.length ? <Fact k={t('tower.nm.alsoTyped')}>{c.s.alsoTyped.map((p) => [p.name, p.line, stampDay(p.typedAt!)].filter(Boolean).join(' · ')).join(', ')}</Fact> : null}
      </dl>
      {row.to ? <TheirPicture who={whoOf(row.to)} picture={row.picture} state={c.state} actions={c.actions} /> : null}
      {row.state !== 'credited' || row.kind !== 'unnamed' ? null : why === null ? (
        <div>
          <button type="button" class="cbtn cbtn--ghost" onClick={() => setWhy('')}>
            {t('tower.nm.do.takeBack')}
          </button>
        </div>
      ) : (
        <>
          <Words id="nm-back" label={t('tower.nm.tb.why')} hint={t('tower.nm.tb.hint')} value={why} onInput={setWhy} />
          {enough ? (
            <BeforeItHappens said={{ what: t('tower.nm.tb.what', { amount: sum, name: row.to?.name ?? '' }), who: t('tower.jn.b.one'), when: `${t('tower.zp.now')}.`, told: t('tower.nm.tb.told'), undo: t('tower.nm.tb.undo') }}>
              <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => onTakeBack(why.trim())}>
                {t('tower.nm.do.takeBack')}
              </button>
            </BeforeItHappens>
          ) : (
            <p class="chint">{t('tower.jn.wants.why')}</p>
          )}
        </>
      )}
    </>
  );
}

/**
 * 2027-01-02 — A NUMBER SOMEBODY TYPED, AND NOTHING CAME: their picture, the way to confirm it at what they asked to pay, and the answer that it is
 * not there. Before it, whoever paid heard nothing for as long as we looked, and so asked again in a chat.
 */
function TypedOne({ x, state, actions, onStatement, onTold }: { x: TypedRow; state: TowerState; actions: TowerActions; onStatement?: (fundingId: string) => void; onTold: () => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState<NotFoundWhy | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tell = async () => {
    const client = actions.client();
    if (!client || !why) return;
    setBusy(true);
    setError(null);
    const me = state.who?.name;
    const r = (await client.api.notOnStatement(x.who, { receipt: x.receipt, why, ...(me ? { by: me } : {}) })) as unknown as Result<{ told: boolean }>;
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error));
    onTold();
  };
  const fill = { name: x.name, receipt: x.receipt };
  return (
    <section class="twr-before" data-typed-one={x.receipt}>
      <p class="twr-clear__t" dir="auto">
        {x.name}
      </p>
      <p class="chint">{t(KIND_WORDS[x.kind])}</p>
      <dl class="cons__facts">
        <Fact k={t('tower.nm.f.receipt')}>
          <bdi dir="ltr">{x.receipt}</bdi>
        </Fact>
        <Fact k={t('tower.nm.typed.at')}>{stamp(x.at)}</Fact>
        {x.askedAmount === undefined ? null : <Fact k={t('tower.nm.typed.asked')}>{amount(x.askedAmount, x.currency)}</Fact>}
      </dl>
      <TheirPicture who={x.who} picture={x.picture} state={state} actions={actions} />
      {x.fundingId ? null : <p class="chint">{t('tower.nm.typed.noRequest')}</p>}
      <span class="twr-panelend">
        {x.fundingId && onStatement && state.funding?.some((f) => f.fundingId === x.fundingId) ? (
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" data-statement={x.fundingId} onClick={() => onStatement(x.fundingId!)}>
            {t('tower.money.in.act.confirm')}
          </button>
        ) : null}
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          {t('tower.nm.nf.open')}
        </button>
      </span>
      {open ? (
        <>
          <div class="twr-choices" role="radiogroup" aria-label={t('tower.nm.nf.which')}>
            <Choice on={why === 'notThere'} name={t('tower.nm.nf.notThere')} is={t('tower.nm.nf.notThere.is')} onPick={() => setWhy('notThere')} />
            <Choice on={why === 'elsewhere'} name={t('tower.nm.nf.elsewhere')} is={t('tower.nm.nf.elsewhere.is')} onPick={() => setWhy('elsewhere')} />
          </div>
          {why ? (
            <BeforeItHappens said={{ what: t(why === 'elsewhere' ? 'tower.nm.nf.whatElse' : 'tower.nm.nf.what', fill), who: t('tower.jn.b.one'), when: `${t('tower.zp.now')}.`, told: t('tower.nm.nf.told'), undo: t(why === 'elsewhere' ? 'tower.nm.nf.undoElse' : 'tower.nm.nf.undo') }}>
              <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => void tell()}>
                {t('tower.nm.nf.do')}
              </button>
            </BeforeItHappens>
          ) : null}
        </>
      ) : null}
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}

const decidedBy = (row: HandRow, t: Translate): string => {
  const day = stampDay(row.decidedAt ?? row.at);
  if (row.proof === 'own' && !row.second && row.by === row.to?.name) return t('tower.nm.by.own', { name: row.by, day });
  return row.second ? t('tower.jn.f.twoOf.is', { first: row.by, second: row.second, day }) : `${row.by}, ${day}`;
};

/* ---------------------------------------------------------------------------------------------- on “Money” -- */

/** Payments without a name, each with the way into its steps; those that wait for a second person; and what was named, behind a link. */
export function UnnamedPanel({ state, actions, company, onStatement }: { state: TowerState; actions: TowerActions; company?: EntityRow; onStatement?: (fundingId: string) => void }) {
  const t = useT();
  const client = actions.client?.() ?? null;
  const [list, setList] = useState<HandList | null>(null);
  const [told, setTold] = useState<string | null>(null);
  useEffect(() => {
    if (!client?.api.handCredits) return;
    let live = true;
    void (client.api.handCredits() as unknown as Promise<Result<HandList>>).then((r) => live && !r.error && r.data && setList(r.data));
    return () => {
      live = false;
    };
  }, [Boolean(client), state.readAt, state.funding]);
  if (!list) return null;
  // At a company: what came in its own money, and money no company of ours holds, which would stand nowhere else.
  const here = (r: { currency: string }) => !company || standsAt(r.currency, company, state.entities ?? []);
  const open = list.items.filter((u) => !u.waits && here(u));
  const waits = list.waits.filter(here);
  const past = list.past.filter(here);
  const typed = list.typed.filter(here);
  return (
    <>
      {open.length ? (
        <section class="cons__panel" style="margin-top:18px" data-unnamed>
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.money.in.unmatchedTitle')}</span>
            <span class="ctbl__sub">{open.length}</span>
          </div>
          <p class="cons__caveat">
            <Icon name="warning" size={18} />
            <span>{t('tower.nm.list.lede')}</span>
          </p>
          <Listing rows={open} words={(u) => [u.from, u.reference, u.amount, t(WHY_WORDS[u.because])]}>
            {(shown) => (
              <table class="ctbl ctbl--stack">
                <thead>
                  <tr>
                    <th>{t('tower.money.in.unmatchedCol.from')}</th>
                    <th class="ctbl__num">{t('tower.money.col.amount')}</th>
                    <th>{t('tower.nm.f.at')}</th>
                    <th>{t('tower.nm.f.because')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((u) => (
                    <tr key={u.id}>
                      <td dir="auto">{u.from || '—'}</td>
                      <td class="ctbl__num ctbl__strong">
                        <span class="ctbl__lbl">{t('tower.money.col.amount')}</span>
                        {amount(u.amount, u.currency)}
                      </td>
                      <td class="ctbl__sub">
                        <span class="ctbl__lbl">{t('tower.nm.f.at')}</span>
                        {stamp(u.at)}
                      </td>
                      <td class="ctbl__sub">
                        <span class="ctbl__lbl">{t('tower.nm.f.because')}</span>
                        {t(WHY_WORDS[u.because])}
                        {u.reference ? <bdi dir="ltr">{` (${u.reference})`}</bdi> : null}
                        {u.typedBy?.length ? <span class="chint">{t('tower.nm.typedBy', { names: u.typedBy.join(', ') })}</span> : null}
                      </td>
                      <td class="ctbl__num">
                        <button type="button" class="cbtn cbtn--sm cbtn--primary" data-open={u.id} onClick={() => openNaming(u.id)}>
                          {t('tower.nm.open')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Listing>
        </section>
      ) : null}

      {waits.length ? (
        <section class="cons__panel" style="margin-top:18px" data-named-waits>
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.jn.panel')}</span>
            <span class="ctbl__sub">{waits.length}</span>
          </div>
          <p class="cons__lede">{t('tower.nm.waits.lede')}</p>
          <ul class="twr-oc__list" aria-label={t('tower.jn.panel')}>
            {waits.map((r) => (
              <li key={r.id}>
                <button type="button" class="twr-oc__line" data-wait={r.id} onClick={() => openNaming(r.id)}>
                  <span>
                    {[amount(r.amount, r.currency), r.to?.name ?? t('tower.nm.nobody')].join(' · ')}
                    <span class="chint">{r.yours ? t('tower.jn.panel.yours') : t('tower.jn.panel.by', { by: r.by })}</span>
                  </span>
                  <Icon name="chevronRight" size={16} class="twr-oc__go" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* They say they paid, and nothing came: looked for on the statement, and confirmed at what they asked to pay, or said not to be there. */}
      {told ? (
        <p class="twr-done" role="status">
          <Icon name="check" size={16} />
          {t('tower.nm.nf.done', { name: told })}
        </p>
      ) : null}
      {typed.length ? (
        <section class="cons__panel" style="margin-top:18px" data-typed>
          <div class="cons__panelhead">
            <span class="cons__panelt">{t('tower.nm.typed')}</span>
            <span class="ctbl__sub">{typed.length}</span>
          </div>
          <p class="cons__lede">{t('tower.nm.typed.lede')}</p>
          {typed.map((x) => (
            <TypedOne
              key={`${x.who}:${x.receipt}`}
              x={x}
              state={state}
              actions={actions}
              onStatement={onStatement}
              onTold={() => {
                setTold(x.name);
                setList((was) => (was ? { ...was, typed: was.typed.filter((y) => y !== x) } : was));
                void actions.refresh();
              }}
            />
          ))}
        </section>
      ) : null}

      {past.length ? (
        <div style="margin:14px 0">
          <PastLink look="console" title={t('tower.nm.past')} count={past.length}>
            <p class="chint">{t('tower.nm.past.lede')}</p>
            {past.map((r) => (
              <section key={`${r.id}:${r.at}`} class="twr-before">
                <p class="twr-clear__t">{amount(r.amount, r.currency)}</p>
                <dl class="cons__facts">
                  <RowFacts row={r} state={state} />
                  <Fact k={t('tower.jn.f.twoOf')}>{decidedBy(r, t)}</Fact>
                  {r.backAt ? <Fact k={t('tower.nm.f.backed')}>{[`${r.backBy}, ${stampDay(r.backAt)}`, r.backWhy].filter(Boolean).join(': ')}</Fact> : null}
                </dl>
                {r.state === 'credited' && r.kind === 'unnamed' ? (
                  <div>
                    <button type="button" class="cbtn cbtn--ghost cbtn--sm" data-back={r.id} onClick={() => openNaming(r.id)}>
                      {t('tower.nm.do.takeBack')}
                    </button>
                  </div>
                ) : null}
              </section>
            ))}
          </PastLink>
        </div>
      ) : null}
    </>
  );
}
