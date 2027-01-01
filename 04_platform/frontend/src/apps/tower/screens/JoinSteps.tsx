import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Result } from '../../../lib/sbg';
import { useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { Icon, refusalSentence } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { PastLink } from '../../../shared/ui/PastLink';
import { BeforeItHappens, Choice, GuidedSteps, Lookup, type LookupKey } from '../GuidedSteps';
import {
  backWhys,
  differsIn,
  DIFFERS_WORDS,
  ID_VALID,
  idOf,
  joinSteps,
  joinStepsOf,
  keepJoin,
  licenceFar,
  licenceOver,
  NUMBER_SIGNS,
  openBefore,
  openJoining,
  readJoin,
  signsOf,
  toLetIn,
  wantsIn,
  WHY_LEAST,
  WHY_MOST,
  type BackWhy,
  type JoinDone,
  type JoinDraft,
  type JoinRow,
  type JoinSheet,
  type JoinStep,
  type JoinWant,
} from '../joinSteps';
import { countryNameOf } from '../presence';
import { twoPlacesOf } from '../queues';
import { stampDay, stampDayUtc } from '../stamp';
import { doubtKey, doubtsInWords, KIND_WORDS } from '../stopSteps';
import type { TowerActions, TowerState } from '../useTowerApp';
import { Fact, NotYet, OnFoot } from './countryStepCtx';
import { DocumentStrip, throughDoor } from './DocumentStrip';
import { classWord } from './PapersScreen';
import { PlacedFromAddressLine } from './PlacedFromAddress';
import { Found } from './StopDetail';
import { TwoPlacesMap } from './TwoPlacesMap';

/**
 * 2027-01-01 — LETTING A SHOP, A HUB OR A DRIVER IN, STEP BY STEP, in place of “Let them in” and “Refuse” under each of them: what they told us
 * beside each photo, one question at a time, the last signs of the number on the card held against the one on record, the licence's last day
 * from the photo, and the decision: in, back to them with why, or to a second person who reads what is not the same. The rules are in
 * joinSteps.ts.
 */
const NAMES: Record<JoinStep, MessageKey> = { card: 'tower.jn.card', licence: 'tower.jn.licence', place: 'tower.jn.place', record: 'tower.jn.record', decide: 'tower.jn.decide' };
const LOOKS: Partial<Record<JoinStep, LookupKey>> = { card: 'joinCard', licence: 'joinLicence', decide: 'joinSecond' };
/** A photo that is not there is said where it would stand. */
const WANTS: Record<Exclude<JoinWant, 'photo'>, MessageKey> = {
  name: 'tower.jn.wants.name',
  number: 'tower.jn.wants.number',
  valid: 'tower.jn.wants.valid',
  licence: 'tower.jn.wants.licence',
  until: 'tower.jn.wants.until',
  place: 'tower.jn.wants.place',
  pin: 'tower.jn.wants.pin',
  record: 'tower.jn.wants.record',
};

interface Ctx {
  s: JoinSheet;
  d: JoinDraft;
  me: string;
  state: TowerState;
  actions: TowerActions;
  set: (over: Partial<JoinDraft>) => void;
  goTo: (step: JoinStep) => void;
}

export function JoinSteps({ state, actions, who, onLeave }: { state: TowerState; actions: TowerActions; who: string; onLeave: () => void }) {
  const t = useT();
  const client = actions.client();
  const me = state.who?.name ?? '';
  const [s, setSheet] = useState<JoinSheet | null>(null);
  const [at, setAt] = useState<JoinStep>('card');
  const [, redraw] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    setSheet(null);
    setError(null);
    void client?.api.whoJoins(who).then((r) => {
      if (!live.current) return;
      if (r.error || !r.data) return setError(refusalSentence(r.error ?? null));
      const sheet = r.data as unknown as JoinSheet;
      setSheet(sheet);
      setAt(sheet.waits ? 'decide' : (openBefore(readJoin(me, who), sheet) ?? 'decide'));
    });
    return () => {
      live.current = false;
    };
  }, [who, Boolean(client)]);

  const d = readJoin(me, who);
  const set = (over: Partial<JoinDraft>) => {
    keepJoin(me, who, { ...readJoin(me, who), ...over });
    redraw((x) => x + 1);
  };
  const goTo = (to: JoinStep) => {
    setError(null);
    setAt(to);
  };
  const act = async (write: () => Promise<unknown>, said: (r: JoinDone) => string) => {
    if (!client) return;
    setBusy(true);
    setError(null);
    const r = (await write()) as Result<JoinDone>;
    if (!live.current) return;
    setBusy(false);
    if (r.error || !r.data) {
      setError(refusalSentence(r.error ?? null));
      // What stood in the way is often what a colleague did meanwhile: what stands there is read again.
      void client.api.whoJoins(who).then((again) => live.current && !again.error && again.data && setSheet(again.data as unknown as JoinSheet));
      return;
    }
    keepJoin(me, who, null);
    setDone(said(r.data as JoinDone));
    void actions.refresh();
  };

  const over = done !== null;
  const list = s ? joinSteps(s, d, at, over) : [{ key: 'card' as const, state: 'now' as const, open: false }];
  const ctx: Ctx | null = s ? { s, d, me, state, actions, set, goTo } : null;
  const isIn = (x: JoinSheet) => t('tower.jn.done.in', { name: x.name });
  return (
    <GuidedSteps
      title={s ? t('tower.jn.titleOf', { name: s.name }) : t('tower.jn.title')}
      steps={list.map((x) => ({ ...x, name: t(x.key === 'decide' && s?.waits ? 'tower.jn.second' : NAMES[x.key]) }))}
      at={over ? 'decide' : at}
      onAt={goTo}
      onLeave={onLeave}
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
          <button type="button" class="cbtn cbtn--primary" onClick={onLeave}>
            {t('common.done')}
          </button>
        </div>
      ) : !ctx ? (
        error ? null : <p class="cons__empty">{t('tower.imports.loading')}</p>
      ) : at === 'card' ? (
        <CardPart {...ctx} />
      ) : at === 'licence' ? (
        <LicencePart {...ctx} />
      ) : at === 'place' ? (
        <PlacePart {...ctx} />
      ) : at === 'record' ? (
        <RecordPart {...ctx} />
      ) : (
        <DecidePart
          {...ctx}
          busy={busy}
          onLetIn={() => void act(() => client!.api.letIn(who, toLetIn(d, ctx.s, me || undefined)), (r) => (r.state === 'waits' ? t('tower.jn.done.waits', { name: ctx.s.name }) : isIn(ctx.s)))}
          onSecond={(when) => void act(() => client!.api.letInSecond(who, { at: when, ...(me ? { by: me } : {}) }), () => isIn(ctx.s))}
          onBack={(reason) => void act(() => client!.api.sendPapersBack(who, { reason, ...(me ? { by: me } : {}) }), () => t('tower.jn.done.back', { name: ctx.s.name }))}
        />
      )}
    </GuidedSteps>
  );
}

/* --------------------------------------------------------------------------------------------- the same pieces -- */

/** Their photos of one sort, each through the door of its own record, every look noted. */
function Photos({ s, state, actions, refs, titleKey, large }: Ctx & { refs: string[]; titleKey: MessageKey; large?: boolean }) {
  const id = idOf(s.who);
  return (
    <DocumentStrip
      refs={refs}
      state={state}
      actions={actions}
      large={large}
      load={throughDoor(actions, (api, ref, v) => (s.kind === 'shop' ? api.shopPaperBlob(id, ref, v) : s.kind === 'hub' ? api.hubPaperBlob(id, ref, v) : api.driverPaperBlob(id, ref, v)))}
      titleKey={titleKey}
      emptyKey="tower.jn.noPhoto"
      goneKey="tower.jn.gone"
    />
  );
}

/** One question with two answers, each with what it means. */
function YesNo({ id, q, yes, no, on, onPick }: { id: string; q: string; yes: string; no: string; on: boolean | undefined; onPick: (v: boolean) => void }) {
  const t = useT();
  return (
    <>
      <p class="cfield__label" id={`jn-${id}`}>
        {q}
      </p>
      <div class="twr-choices" role="radiogroup" aria-labelledby={`jn-${id}`}>
        <Choice on={on === true} name={t('common.yes')} is={yes} onPick={() => onPick(true)} />
        <Choice on={on === false} name={t('common.no')} is={no} onPick={() => onPick(false)} />
      </div>
    </>
  );
}

/** Something that stands in the way, or is to be looked at once more. */
const Warn = ({ children }: { children: ComponentChildren }) => (
  <p class="cerr" role="status">
    <Icon name="warning" size={16} /> {children}
  </p>
);

/** What is still wanted here, and the way on. */
function Foot({ step, ...c }: Ctx & { step: JoinStep }) {
  const t = useT();
  const order = joinStepsOf(c.s);
  const at = order.indexOf(step);
  const want = wantsIn(step, c.d, c.s);
  return (
    <>
      {want && want !== 'photo' ? <p class="chint">{t(WANTS[want])}</p> : null}
      <OnFoot onBack={at > 0 ? () => c.goTo(order[at - 1]) : undefined} onNext={() => c.goTo(order[at + 1])} primary disabled={want !== null} />
    </>
  );
}

/** A photo nobody can read, or none at all: nothing more is looked at, and the words that ask for another stand ready at the decision. */
function CannotRead({ of, missing, ...c }: Ctx & { of: 'card' | 'licence'; missing?: boolean }) {
  const t = useT();
  return (
    <div>
      <button
        type="button"
        class={`cbtn cbtn--sm ${missing ? 'cbtn--primary' : 'cbtn--ghost'}`}
        onClick={() => {
          c.set({ unreadable: of, way: 'back', reason: undefined, looked: undefined });
          c.goTo('decide');
        }}
      >
        {missing ? null : <Icon name="camera" size={14} />}
        {t(missing ? 'tower.jn.rather' : 'tower.jn.cannotRead')}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------- 1. the card -- */

/** The last signs of the number on the card, held against the one on record: the same or not, and never what it is. */
function NumberCheck({ s, actions, end, same, onSaid }: Pick<Ctx, 's' | 'actions'> & { end: string; same?: boolean; onSaid: (end: string, same: boolean | undefined) => void }) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);
  const ask = async (typed: string) => {
    const mine = ++turn.current;
    setError(null);
    onSaid(typed, undefined);
    const client = actions.client();
    if (!client || signsOf(typed).length < NUMBER_SIGNS) return;
    const r = (await client.api.sameNumberAs(s.who, typed)) as unknown as Result<{ same: boolean }>;
    if (mine !== turn.current) return;
    if (r.error || !r.data) return setError(refusalSentence(r.error ?? null));
    onSaid(typed, r.data.same);
  };
  return (
    <>
      <label class="cfield">
        <span class="cfield__label">{t('tower.jn.number')}</span>
        <input id="jn-number" class="cinput" dir="ltr" autoComplete="off" maxLength={20} value={end} onInput={(x) => void ask(x.currentTarget.value)} />
        <span class="chint">{t('tower.jn.number.hint')}</span>
      </label>
      {same === undefined ? null : (
        <p class={same ? 'twr-done' : 'cerr'} role="status" data-number={same ? 'same' : 'other'}>
          <Icon name={same ? 'check' : 'warning'} size={16} /> {t(same ? 'tower.jn.number.same' : 'tower.jn.number.other')}
        </p>
      )}
      {error ? <p class="cerr">{error}</p> : null}
    </>
  );
}

function CardPart(c: Ctx) {
  const { s, d, set, state } = c;
  const t = useT();
  // A hub told us no person's name: what can be seen is whether it is a card of a person at all.
  const named = Boolean(s.person);
  return (
    <>
      <p>{t('tower.jn.card.lede')}</p>
      <dl class="cons__facts">
        {s.person ? <Fact k={t('tower.jn.f.person')}>{s.person}</Fact> : null}
        <Fact k={t(KIND_WORDS[s.kind])}>{[s.name, s.country ? countryNameOf(s.country, state.catalogue) : ''].filter(Boolean).join(' · ')}</Fact>
        {s.sentAt ? <Fact k={t('tower.jn.f.sent')}>{stampDay(s.sentAt)}</Fact> : null}
        {s.ask ? <Fact k={t('tower.jn.f.ask')}>{t('tower.jn.f.ask.is', { vehicle: classWord(s.ask.vehicleClass, t), plate: s.ask.plate, country: countryNameOf(s.ask.country, state.catalogue) })}</Fact> : null}
        {s.back ? (
          <Fact k={t('tower.jn.f.back')}>
            <span dir="auto">{t('tower.st.beforeLine', { day: stampDay(s.back.at), words: s.back.reason })}</span>
          </Fact>
        ) : null}
      </dl>
      <Photos {...c} refs={s.idPhoto ? [s.idPhoto] : []} titleKey="tower.jn.card.photo" large />
      <CannotRead {...c} of="card" missing={!s.idPhoto} />
      {s.idPhoto ? (
        <>
          <YesNo
            id="name"
            q={named ? t('tower.jn.name.q', { person: s.person! }) : t('tower.jn.name.qHub')}
            yes={t(named ? 'tower.jn.name.yes' : 'tower.jn.name.yesHub')}
            no={t(named ? 'tower.jn.name.no' : 'tower.jn.name.noHub')}
            on={d.sameName}
            onPick={(sameName) => set({ sameName, unreadable: undefined })}
          />
          {s.numberHeld ? <NumberCheck s={s} actions={c.actions} end={d.numberEnd} same={d.numberSame} onSaid={(numberEnd, numberSame) => set({ numberEnd, numberSame })} /> : null}
          <p class="cfield__label" id="jn-valid">
            {t('tower.jn.valid.q')}
          </p>
          <div class="twr-choices" role="radiogroup" aria-labelledby="jn-valid">
            {ID_VALID.map((x) => (
              <Choice key={x} on={d.idValid === x} name={t(`tower.jn.valid.${x}`)} is={t(`tower.jn.valid.${x}.is`)} onPick={() => set({ idValid: x })} />
            ))}
          </div>
        </>
      ) : null}
      <Foot {...c} step="card" />
    </>
  );
}

/* ---------------------------------------------------------------------------------------------- 2. the licence -- */

function LicencePart(c: Ctx) {
  const { s, d, set } = c;
  const t = useT();
  const drives = s.kind === 'driver';
  const typed = s.licence?.until;
  return (
    <>
      <p>{t(drives ? 'tower.jn.licence.ledeDriver' : 'tower.jn.licence.lede')}</p>
      <dl class="cons__facts">
        {drives ? (
          <>
            {s.person ? <Fact k={t('tower.jn.f.person')}>{s.person}</Fact> : null}
            <Fact k={t('tower.jn.f.licenceNumber')}>{s.licence?.number || t('tower.jn.f.none')}</Fact>
            <Fact k={t('tower.jn.f.classes')}>{s.licence?.classes?.map((x) => classWord(x, t)).join(', ') || t('tower.jn.f.none')}</Fact>
          </>
        ) : (
          <>
            <Fact k={t(KIND_WORDS[s.kind])}>{s.name}</Fact>
            {s.person ? <Fact k={t('tower.jn.f.person')}>{s.person}</Fact> : null}
            {s.company ? <Fact k={t('tower.jn.f.company')}>{s.company}</Fact> : null}
            {s.registration ? <Fact k={t('tower.jn.f.registration')}>{s.registration}</Fact> : null}
          </>
        )}
      </dl>
      <Photos {...c} refs={s.licencePhoto ? [s.licencePhoto] : []} titleKey={drives ? 'tower.jn.licence.photoDriver' : 'tower.jn.licence.photo'} large />
      <CannotRead {...c} of="licence" missing={!s.licencePhoto} />
      {s.licencePhoto ? (
        <>
          <YesNo
            id="licence"
            q={t(`tower.jn.licence.q.${s.kind}`)}
            yes={t(`tower.jn.licence.yes.${s.kind}`)}
            no={t(`tower.jn.licence.no.${s.kind}`)}
            on={d.licenceSame}
            onPick={(licenceSame) => set({ licenceSame, unreadable: undefined })}
          />
          {s.kind === 'hub' ? null : (
            <>
              <label class="cfield">
                <span class="cfield__label">{t('tower.jn.until')}</span>
                <input id="jn-until" class="cinput" type="date" value={d.licenceUntil} onInput={(x) => set({ licenceUntil: x.currentTarget.value })} />
                <span class="chint">{t(drives ? 'tower.jn.until.hintDriver' : 'tower.jn.until.hint')}</span>
              </label>
              {licenceOver(d) ? (
                <Warn>{t('tower.jn.until.over')}</Warn>
              ) : licenceFar(d) ? (
                <Warn>{t('tower.jn.until.far')}</Warn>
              ) : drives && typed && d.licenceUntil && typed !== d.licenceUntil ? (
                <p class="chint" role="status">
                  {t('tower.jn.until.typed', { day: stampDayUtc(typed) })}
                </p>
              ) : null}
            </>
          )}
        </>
      ) : null}
      <Foot {...c} step="licence" />
    </>
  );
}

/* -------------------------------------------------------------------------------- 3. the place, or the record -- */

function PlacePart(c: Ctx) {
  const { s, d, set } = c;
  const t = useT();
  const p = s.place;
  const row = { locatedBy: p?.by, location: p?.at, addressPlace: p?.addressPlace, addressFoundTo: p?.foundTo, pinFromAddressKm: p?.farKm };
  const places = twoPlacesOf(row);
  const kind = s.kind === 'hub' ? 'hub' : 'shop';
  return (
    <>
      <p>{t(`tower.jn.place.lede.${kind}`)}</p>
      <dl class="cons__facts">
        <Fact k={t('tower.jn.f.address')}>{p?.address || t('tower.jn.f.none')}</Fact>
      </dl>
      <PlacedFromAddressLine row={row} kind={kind} />
      {places ? <TwoPlacesMap pin={places.pin} address={places.address} townOnly={places.townOnly} /> : null}
      <Photos {...c} refs={s.placePhotos} titleKey="tower.jn.place.photo" large={s.placePhotos.length < 3} />
      {p?.by === 'address' ? <Warn>{t(kind === 'hub' ? 'tower.hubs.needsPin' : 'tower.approvals.needsPin')}</Warn> : null}
      <YesNo
        id="place"
        q={t(`tower.jn.place.q.${kind}`)}
        yes={t('tower.jn.place.yesIs')}
        no={t('tower.jn.place.noIs')}
        on={d.placeSame}
        onPick={(placeSame) => set({ placeSame })}
      />
      <Foot {...c} step="place" />
    </>
  );
}

function RecordPart(c: Ctx) {
  const t = useT();
  return (
    <>
      <p>{t('tower.jn.record.lede', { country: c.s.country ? countryNameOf(c.s.country, c.state.catalogue) : '' })}</p>
      <label class="checkline">
        <input id="jn-record" type="checkbox" checked={c.d.recordClear} onChange={(x) => c.set({ recordClear: x.currentTarget.checked })} />
        <span>{t('tower.drivers.recordCleared')}</span>
      </label>
      <Foot {...c} step="record" />
    </>
  );
}

/* --------------------------------------------------------------------------------------------- 4. the decision -- */

/** What was found not the same, one line each. */
function Differs({ differs, named }: { differs: JoinRow['differs']; named: boolean }) {
  const t = useT();
  return (
    <ul class="twr-found">
      {differs.map((x) => (
        <li key={x} data-differs={x}>
          <Icon name="warning" size={16} />
          <div>
            <p>{t(x === 'name' && !named ? 'tower.jn.x.card' : DIFFERS_WORDS[x])}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Why the papers go back, as sentences they can act on: what stands ready in the field, and is changed where it says too little. */
const readyWords = (whys: BackWhy[], s: JoinSheet, t: Translate): string =>
  whys
    .map((x) => (x === 'licence' || x === 'licenceOver' || x === 'unreadableLicence' ? t(`tower.jn.r.${x}.${s.kind === 'driver' ? 'driver' : 'place'}`) : t(x === 'name' && !s.person ? 'tower.jn.r.card' : `tower.jn.r.${x}`)))
    .join(' ');

/** Back to them: words that stand ready, changed where they say too little, looked through before they go. */
function SendBack({ busy, onBack, onNot, ...c }: Ctx & { busy: boolean; onBack: (reason: string) => void; onNot?: () => void }) {
  const { s, d, me, set } = c;
  const t = useT();
  const reason = d.reason ?? readyWords(s.waits ? s.waits.differs : backWhys(d, s), s, t);
  const found = doubtsInWords({ sourceWords: '', reason }, [s.name, s.person].filter(Boolean).join(' '), me);
  const short = reason.trim().length < WHY_LEAST;
  const ready = !short && (!found.length || d.looked === doubtKey(found));
  return (
    <>
      <label class="cfield">
        <span class="cfield__label">{t('tower.jn.reason')}</span>
        <textarea id="jn-reason" class="cinput" dir="auto" rows={5} maxLength={WHY_MOST} value={reason} onInput={(x) => set({ reason: x.currentTarget.value })} />
        <span class="chint">{t('tower.jn.reason.hint')}</span>
      </label>
      <Found name="join" found={found} looked={d.looked} onLooked={(looked) => set({ looked })} />
      {short ? <p class="chint">{t('tower.jn.wants.reason')}</p> : ready ? null : <p class="chint">{t('tower.st.wants.looked')}</p>}
      {ready ? (
        <BeforeItHappens
          said={{ what: t(s.ask ? 'tower.jn.b.backAsk' : 'tower.jn.b.back', { name: s.name }), who: t('tower.jn.b.one'), when: `${t('tower.zp.now')}.`, told: t('tower.jn.b.toldBack'), undo: t('tower.jn.b.undoBack') }}
        >
          <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => onBack(reason.trim())}>
            {t('tower.jn.do.back')}
          </button>
        </BeforeItHappens>
      ) : null}
      {onNot ? (
        <div>
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={onNot}>
            {t('tower.jn.notBack')}
          </button>
        </div>
      ) : null}
    </>
  );
}

/** The way back that is always there, whatever was found: some things no question asks about. */
function Rather({ set }: Pick<Ctx, 'set'>) {
  const t = useT();
  return (
    <div>
      <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => set({ way: 'back', reason: undefined })}>
        {t('tower.jn.rather')}
      </button>
    </div>
  );
}

/** One of them let in: the same five answers, whoever presses. */
function LetThemIn({ s, who, label, busy, onPress }: { s: JoinSheet; who: string; label: string; busy: boolean; onPress: () => void }) {
  const t = useT();
  return (
    <BeforeItHappens said={{ what: t(s.ask ? 'tower.jn.b.ask' : `tower.jn.b.${s.kind}`, { name: s.name }), who, when: `${t('tower.zp.now')}.`, told: t('tower.jn.b.told'), undo: t('tower.jn.b.undo') }}>
      <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={onPress}>
        <Icon name="check" size={16} />
        {label}
      </button>
    </BeforeItHappens>
  );
}

type Ends = { busy: boolean; onLetIn: () => void; onSecond: (at: string) => void; onBack: (reason: string) => void };

function DecidePart({ busy, onLetIn, onSecond, onBack, ...c }: Ctx & Ends) {
  const { s, d, set, goTo } = c;
  const t = useT();
  if (s.waits) return <SecondPart {...c} waits={s.waits} busy={busy} onSecond={onSecond} onBack={onBack} />;
  const open = openBefore(d, s);
  const order = joinStepsOf(s);
  const foot = <OnFoot onBack={() => goTo(order[order.length - 2])} />;
  const differs = differsIn(d, s);
  const not = () => set({ way: undefined, reason: undefined, unreadable: undefined });
  // A photo nobody can read, or a licence that ran out: there is one way, and nothing else has to be looked at for it.
  if (d.unreadable || licenceOver(d)) {
    return (
      <>
        <p>{t(d.unreadable ? 'tower.jn.only.unreadable' : 'tower.jn.only.over')}</p>
        <SendBack
          {...c}
          busy={busy}
          onBack={onBack}
          onNot={
            d.unreadable
              ? () => {
                  const back: JoinStep = d.unreadable === 'card' ? 'card' : 'licence';
                  not();
                  goTo(back);
                }
              : undefined
          }
        />
        {foot}
      </>
    );
  }
  if (d.way === 'back' && (open || !differs.length)) {
    return (
      <>
        <SendBack {...c} busy={busy} onBack={onBack} onNot={not} />
        {foot}
      </>
    );
  }
  if (open) {
    return (
      <>
        <NotYet said={t('tower.sf.first', { step: t(NAMES[open]) })} go={t(NAMES[open])} onGo={() => goTo(open)} />
        <Rather set={set} />
        {foot}
      </>
    );
  }
  if (!differs.length) {
    return (
      <>
        <p>{t('tower.jn.allSame')}</p>
        <LetThemIn s={s} who={t('tower.jn.b.one')} label={t('tower.approvals.approve')} busy={busy} onPress={onLetIn} />
        <Rather set={set} />
        {foot}
      </>
    );
  }
  const seconds = s.seconds ?? [];
  const enough = d.why.trim().length >= WHY_LEAST;
  return (
    <>
      <p>{t('tower.jn.differs')}</p>
      <Differs differs={differs} named={Boolean(s.person)} />
      <p class="cfield__label" id="jn-way">
        {t('tower.jn.way')}
      </p>
      <div class="twr-choices" role="radiogroup" aria-labelledby="jn-way">
        <Choice on={d.way === 'back'} name={t('tower.jn.way.back')} is={t('tower.jn.way.back.is')} onPick={() => set({ way: 'back', reason: undefined })} />
        <Choice on={d.way === 'second'} name={t('tower.jn.way.second')} is={t('tower.jn.way.second.is')} onPick={() => set({ way: 'second' })} />
      </div>
      {d.way === 'back' ? <SendBack {...c} busy={busy} onBack={onBack} /> : null}
      {d.way === 'second' ? (
        <>
          <label class="cfield">
            <span class="cfield__label">{t('tower.jn.why')}</span>
            <textarea id="jn-why" class="cinput" dir="auto" rows={4} maxLength={WHY_MOST} value={d.why} onInput={(x) => set({ why: x.currentTarget.value })} />
            <span class="chint">{t('tower.jn.why.hint')}</span>
          </label>
          {enough ? null : <p class="chint">{t('tower.jn.wants.why')}</p>}
          {seconds.length ? null : <Warn>{t('tower.jn.noSecond')}</Warn>}
          {enough && seconds.length ? (
            <BeforeItHappens said={{ what: t('tower.jn.b.ask2', { name: s.name }), who: namesSaid(seconds, t), when: t('tower.jn.b.when2'), told: t('tower.jn.b.told2'), undo: t('tower.jn.b.undo2') }}>
              <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={onLetIn}>
                {t('tower.jn.do.second')}
              </button>
            </BeforeItHappens>
          ) : null}
        </>
      ) : null}
      {foot}
    </>
  );
}

/** Who can be the second: the first few by name. */
const namesSaid = (names: string[], t: Translate): string => (names.length > 4 ? t('tower.jn.b.someOf', { names: names.slice(0, 4).join(', '), n: names.length - 4 }) : t('tower.jn.b.oneOf', { names: names.join(', ') }));

/** It waits for a second person: what the first found, the photo it is about once more, and the two ways. The first may send it back alone. */
function SecondPart({ waits, busy, onSecond, onBack, ...c }: Ctx & { waits: JoinRow } & Omit<Ends, 'onLetIn'>) {
  const { s, d, set } = c;
  const t = useT();
  const [typed, setTyped] = useState<{ end: string; same?: boolean }>({ end: '' });
  const about = (...of: Array<JoinRow['differs'][number]>) => waits.differs.some((x) => of.includes(x));
  const seconds = s.seconds ?? [];
  return (
    <>
      <p>{!waits.yours ? t('tower.jn.asked', { by: waits.by, day: stampDay(waits.at) }) : seconds.length ? t('tower.jn.yours', { names: seconds.slice(0, 4).join(', ') }) : t('tower.jn.noSecond')}</p>
      <Differs differs={waits.differs} named={Boolean(s.person)} />
      <dl class="cons__facts">
        <Fact k={t('tower.jn.f.why')}>
          <span dir="auto">{waits.why}</span>
        </Fact>
        {s.person ? <Fact k={t('tower.jn.f.person')}>{s.person}</Fact> : null}
        {about('licence') && s.licence?.number ? <Fact k={t('tower.jn.f.licenceNumber')}>{s.licence.number}</Fact> : null}
        {about('place') && s.place?.address ? <Fact k={t('tower.jn.f.address')}>{s.place.address}</Fact> : null}
      </dl>
      {about('name', 'number', 'over') ? <Photos {...c} refs={s.idPhoto ? [s.idPhoto] : []} titleKey="tower.jn.card.photo" large /> : null}
      {about('number') && s.numberHeld ? <NumberCheck s={s} actions={c.actions} end={typed.end} same={typed.same} onSaid={(end, same) => setTyped({ end, same })} /> : null}
      {about('licence') ? <Photos {...c} refs={s.licencePhoto ? [s.licencePhoto] : []} titleKey={s.kind === 'driver' ? 'tower.jn.licence.photoDriver' : 'tower.jn.licence.photo'} large /> : null}
      {about('place') ? <Photos {...c} refs={s.placePhotos} titleKey="tower.jn.place.photo" large={s.placePhotos.length < 3} /> : null}
      {d.way === 'back' ? (
        <SendBack {...c} busy={busy} onBack={onBack} onNot={() => set({ way: undefined, reason: undefined })} />
      ) : (
        <>
          {waits.yours ? null : <LetThemIn s={s} who={t('tower.jn.b.two', { by: waits.by })} label={t('tower.jn.do.allTheSame')} busy={busy} onPress={() => onSecond(waits.at)} />}
          <Rather set={set} />
        </>
      )}
    </>
  );
}

/* --------------------------------------------------------------------------------- on “Joining the network” -- */

/** Who waits for a second person, one tap from their steps; and who came in though something was not the same, behind a link. */
export function JoinSecondPanel({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const client = actions.client?.() ?? null;
  const [rows, setRows] = useState<JoinRow[] | null>(null);
  useEffect(() => {
    if (!client?.api.joining) return;
    let live = true;
    void (client.api.joining() as unknown as Promise<Result<{ items: JoinRow[] }>>).then((r) => live && !r.error && setRows(r.data?.items ?? []));
    return () => {
      live = false;
    };
  }, [Boolean(client), state.readAt]);
  const waiting = rows?.filter((r) => r.state === 'waits') ?? [];
  const inNow = rows?.filter((r) => r.state === 'in') ?? [];
  if (!waiting.length && !inNow.length) return null;
  return (
    <section class="cons__panel" data-join-second>
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.jn.panel')}</span>
        <span class="ctbl__sub">{t('tower.drivers.count', { n: waiting.length })}</span>
      </div>
      <p class="cons__lede">{t(waiting.length ? 'tower.jn.panel.lede' : 'tower.jn.panel.none')}</p>
      {waiting.length ? (
        <ul class="twr-oc__list" aria-label={t('tower.jn.panel')}>
          {waiting.map((r) => (
            <li key={r.who}>
              <button type="button" class="twr-oc__line" data-who={r.who} onClick={() => openJoining(r.who)}>
                <span>
                  {r.name}
                  <span class="chint">{[t(KIND_WORDS[r.kind]), r.country ? countryNameOf(r.country, state.catalogue) : '', r.yours ? t('tower.jn.panel.yours') : t('tower.jn.panel.by', { by: r.by })].filter(Boolean).join(' · ')}</span>
                </span>
                <Icon name="chevronRight" size={16} class="twr-oc__go" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <PastLink look="console" title={t('tower.jn.past')} count={inNow.length}>
        <p class="chint">{t('tower.jn.past.lede')}</p>
        {inNow.map((r) => (
          <section key={r.who} class="twr-before">
            <p class="twr-clear__t">{r.name}</p>
            <Differs differs={r.differs} named={r.kind !== 'hub'} />
            <dl class="cons__facts">
              <Fact k={t('tower.jn.f.why')}>
                <span dir="auto">{r.why}</span>
              </Fact>
              <Fact k={t('tower.jn.f.twoOf')}>{t('tower.jn.f.twoOf.is', { first: r.by, second: r.second ?? '', day: stampDay(r.secondAt ?? r.at) })}</Fact>
            </dl>
          </section>
        ))}
      </PastLink>
    </section>
  );
}
