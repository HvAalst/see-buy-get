import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Result } from '../../../lib/sbg';
import { telOf } from '../../../shared/hubReach';
import { useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { typedWords } from '../../../shared/typedWords';
import { platformOf } from '../../../shared/install';
import { Icon, refusalSentence } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ctag } from '../../../shared/ui/ctag';
import { countryNameOf, type CatalogueCountry } from '../presence';
import { stamp, stampDayUtc } from '../stamp';
import { aboardLine, doubtKey, doubtsInWords, KIND_WORDS, LOOK_DAYS, openStop, STANDING_TONE, standingOf, WORDS_LEAST, WORDS_MOST, type Doubt, type Standing, type StopKind, type StopRow } from '../stopSteps';
import type { Screen, TowerActions } from '../useTowerApp';
import { Fact } from './countryStepCtx';
import { DocumentStrip, throughDoor } from './DocumentStrip';

/**
 * 2027-01-01 — ONE STOP, READ AND DECIDED ON (stopSteps.ts): the last of the steps to stop somebody, and what a row of Stopped by us opens. What
 * they read, what it is about and where we know it from, whether they were heard, what became of things, what they answered; and under it what
 * can be done: let them work again, which anybody of us may; keep the stop, which only somebody else than whoever made it may; and let a driver
 * bring what is still on their vehicle.
 */
export const STANDING_WORDS: Record<Standing, MessageKey> = { answer: 'tower.st.is.answer', answerYours: 'tower.st.is.answerYours', due: 'tower.st.is.due', runs: 'tower.st.is.runs', over: 'tower.st.is.over' };

/** What a row says under its state: what it waits for, and until when. The days are the record's own, as the one who is stopped reads them. */
export function StopLine({ row }: { row: StopRow }) {
  const t = useT();
  const s = standingOf(row);
  if (s === 'over') return <>{t(row.ended!.why === 'closed' ? 'tower.st.line.closed' : 'tower.st.line.over', { day: stampDayUtc(row.ended!.at) })}</>;
  if (s === 'answer' || s === 'answerYours') return <>{t('tower.st.line.answer', { day: stampDayUtc(row.answer!.answerBy) })}</>;
  return <>{t(s === 'due' ? 'tower.st.line.due' : 'tower.st.line.runs', { day: stampDayUtc(row.lookAgainBy) })}</>;
}

/** What the stop did at once, one line each; nothing where nothing was moved. */
function Done({ row }: { row: StopRow }) {
  const t = useT();
  const d = row.done;
  if (!d) return null;
  const lines = [
    d.redirected ? t('tower.st.did.redirected', { n: d.redirected }) : '',
    d.waiting ? t('tower.st.did.waiting', { n: d.waiting }) : '',
    d.released ? t('tower.st.did.released', { n: d.released }) : '',
    d.officeLoads ? t('tower.st.did.office', { n: d.officeLoads }) : '',
    d.shiftEnded ? t('tower.st.did.shift') : '',
  ].filter(Boolean);
  if (!lines.length) return null;
  return (
    <Fact k={t('tower.st.f.did')}>
      {lines.map((l) => (
        <div key={l}>{l}</div>
      ))}
    </Fact>
  );
}

/** The photos they sent with an answer, through the stop's own door: each opens large in a tab of its own. Nothing where they sent none. */
function AnswerShots({ who, refs, actions }: { who: string; refs: string[] | undefined; actions: TowerActions }) {
  if (!refs?.length) return null;
  return <DocumentStrip refs={refs} state={{ busyId: null }} actions={actions} load={throughDoor(actions, (doors, id, v) => doors.stopPhotoBlob(who, id, v))} titleKey="tower.st.photos" emptyKey="tower.st.photos" />;
}

export function StopFacts({ row, catalogue, actions }: { row: StopRow; catalogue: CatalogueCountry[] | null; actions: TowerActions }) {
  const t = useT();
  const words = (x?: string) => (x ? <div dir="auto">{x}</div> : null);
  return (
    <dl class="cons__facts">
      <Fact k={t('tower.col.state')}>
        <span class={ctag(STANDING_TONE[standingOf(row)])}>{t(STANDING_WORDS[standingOf(row)])}</span>{' '}
        <StopLine row={row} />
      </Fact>
      <Fact k={t(KIND_WORDS[row.kind])}>{[row.name, row.line, row.country ? countryNameOf(row.country, catalogue) : ''].filter(Boolean).join(' · ')}</Fact>
      <Fact k={t('tower.st.f.stopped')}>{row.by ? t('tower.st.onBy', { when: stamp(row.at), by: row.by }) : stamp(row.at)}</Fact>
      <Fact k={t('tower.st.f.read')}>
        <span dir="auto">“{typedWords(row.reason)}”</span>
      </Fact>
      {row.cause ? <Fact k={t('tower.st.f.cause')}>{t(`tower.st.cause.${row.cause}`)}</Fact> : null}
      {row.source ? (
        <Fact k={t('tower.st.f.source')}>
          {t(`tower.st.source.${row.source}`)}
          {row.caseId ? <div class="ctbl__sub">{row.caseId}</div> : null}
          {words(row.sourceWords)}
        </Fact>
      ) : null}
      {row.heard ? (
        <Fact k={t('tower.st.f.heard')}>
          {t(`tower.st.heard.${row.heard}`)}
          {words(row.heardWords)}
        </Fact>
      ) : null}
      <Done row={row} />
      {row.aboard.length ? (
        <Fact k={t('tower.st.f.aboard')}>
          {row.aboard.map((a) => (
            <div key={`${a.what}:${a.code}:${a.to ?? ''}`}>{aboardLine(a, t)}</div>
          ))}
          <div>{t(row.bringsFirst ? 'tower.st.aboard.brings' : 'tower.st.aboard.stays')}</div>
        </Fact>
      ) : null}
      {row.bagsWaiting ? <Fact k={t('tower.st.f.waits')}>{t('tower.st.did.waiting', { n: row.bagsWaiting })}</Fact> : null}
      {row.kept.map((k) => (
        <Fact key={k.at} k={t('tower.st.f.kept')}>
          {k.answered ? <div dir="auto">{t('tower.st.theySaid', { words: typedWords(k.answered.words) })}</div> : null}
          <AnswerShots who={row.who} refs={k.answered?.photoRefs} actions={actions} />
          <div dir="auto">{t('tower.st.weSaid', { words: typedWords(k.reason) })}</div>
          <div class="ctbl__sub">{t('tower.st.onBy', { when: stamp(k.at), by: k.by })}</div>
        </Fact>
      ))}
      {row.answer ? (
        <Fact k={t('tower.st.f.answer')}>
          <span dir="auto">“{typedWords(row.answer.words)}”</span>
          <div class="ctbl__sub">{stamp(row.answer.at)}</div>
          <AnswerShots who={row.who} refs={row.answer.photoRefs} actions={actions} />
        </Fact>
      ) : null}
      {row.ended ? (
        <Fact k={t('tower.st.f.ended')}>
          {row.ended.reason ? <div dir="auto">{t('tower.st.weSaid', { words: typedWords(row.ended.reason) })}</div> : null}
          <div>{row.ended.by ? t('tower.st.onBy', { when: stamp(row.ended.at), by: row.ended.by }) : stamp(row.ended.at)}</div>
        </Fact>
      ) : null}
    </dl>
  );
}

/** When we look again: a few days, each with the date it comes to. */
export function LookDays({ days, onDays, now = Date.now() }: { days: number; onDays: (n: number) => void; now?: number }) {
  const t = useT();
  return (
    <div class="cfield">
      <span class="cfield__label" id="st-days">
        {t('tower.st.look')}
      </span>
      <span class="twr-clear__act" role="radiogroup" aria-labelledby="st-days">
        {LOOK_DAYS.map((n) => (
          <button key={n} type="button" role="radio" aria-checked={days === n} data-days={n} class={`cbtn cbtn--ghost${days === n ? ' cbtn--on' : ''}`} onClick={() => onDays(n)}>
            {t('tower.st.days', { n, day: stampDayUtc(new Date(now + n * 86_400_000).toISOString()) })}
          </button>
        ))}
      </span>
      <span class="chint">{t('tower.st.look.hint')}</span>
    </div>
  );
}

/** The button that calls them: the number is asked when it is pressed, dialled, and never printed. Who asked is kept, as everywhere. */
export function CallThem({ who, kind, callWho, held, actions }: { who: string; kind: StopKind; callWho: 'own' | 'office'; held: boolean; actions: Pick<TowerActions, 'client'> }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const [dial, setDial] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!held) return <p>{t('tower.st.call.none')}</p>;
  const ask = async () => {
    const client = actions.client();
    if (!client) return;
    setAsking(true);
    setError(null);
    const r = (await client.api.reachToStop(who)) as unknown as Result<{ phone?: string }>;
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
          {t(callWho === 'office' ? 'tower.st.call.office' : (`tower.st.call.${kind}` as const))}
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

const doubtSaid = (t: Translate, x: Doubt): string => {
  switch (x.kind) {
    case 'oneDriver':
      return t('tower.st.d.oneDriver', { n: x.drivers });
    case 'notHeard':
      return t('tower.st.d.notHeard');
    case 'onlyHub':
      return t('tower.st.d.onlyHub', { areas: x.areas.join(', ') });
    case 'atOnce':
      return t('tower.st.d.atOnce');
    case 'number':
      return t('tower.st.d.number', { said: x.said });
    case 'teller':
      return t('tower.st.d.teller', { name: x.name });
    case 'ours':
      return t('tower.st.d.ours', { name: x.name });
    default:
      return t('tower.st.d.blame', { word: x.word });
  }
};

/** What stands out, each with why it matters: put right, or looked at and ticked. What was ticked is exactly this: something else found asks again. */
export function Found({ name, found, looked, onLooked }: { name: string; found: Doubt[]; looked?: string; onLooked: (key: string | undefined) => void }) {
  const t = useT();
  if (!found.length) return null;
  return (
    <section class="twr-before" data-check={name}>
      <p class="twr-clear__t">{t('tower.sf.found')}</p>
      <ul class="twr-found">
        {found.map((x) => (
          <li key={x.kind} data-found={x.kind}>
            <Icon name="warning" size={16} />
            <div>
              <p>{doubtSaid(t, x)}</p>
            </div>
          </li>
        ))}
      </ul>
      <label class="checkline">
        <input id={`st-looked-${name}`} type="checkbox" checked={looked === doubtKey(found)} onChange={(x) => onLooked(x.currentTarget.checked ? doubtKey(found) : undefined)} />
        <span>{t('tower.sf.looked')}</span>
      </label>
    </section>
  );
}

/**
 * WHAT CAN BE DECIDED ON IT. The words typed stand under what they are about: their answer, or why they were stopped, is said once more right
 * above the field. Words written to keep a stop are never sent to lift it: each has a field of its own. `justMade`: under a stop made a moment
 * ago, what comes next is “Done”, and lifting it is the lesser button.
 */
export function StopActs({ row, actions, me, onRow, justMade }: { row: StopRow; actions: TowerActions; me?: string; onRow: (row: StopRow, said: string) => void; justMade?: boolean }) {
  const t = useT();
  const client = actions.client();
  const [act, setAct] = useState<'lift' | 'keep' | null>(null);
  const [why, setWhy] = useState<{ lift: string; keep: string }>({ lift: '', keep: '' });
  const [looked, setLooked] = useState<string | undefined>();
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const standing = standingOf(row);
  useEffect(() => {
    if (act) box.current?.focus();
  }, [act]);
  if (!client || standing === 'over') return null;
  const by = me ? { by: me } : {};
  const send = async (call: () => Promise<Result<StopRow>>, said: string) => {
    setBusy(true);
    setError(null);
    const r = await call();
    setBusy(false);
    if (r.error) {
      setError(refusalSentence(r.error));
      // Lifted, answered or stopped again in the meantime: what is so now is read again, and the words stay where they were typed.
      return void actions.refresh();
    }
    setAct(null);
    setWhy({ lift: '', keep: '' });
    onRow(r.data as unknown as StopRow, said);
    await actions.refresh();
  };
  const typed = act ? why[act].trim() : '';
  // They read these words too: the same is looked at as in the words they were stopped with. Whoever stopped them is one of us as well.
  const found = doubtsInWords({ source: row.source, sourceWords: row.sourceWords ?? '', reason: typed }, row.name, [me, row.by].filter(Boolean).join(' '));
  const enough = typed.length >= (act === 'keep' ? WORDS_LEAST : 3) && (!found.length || looked === doubtKey(found));
  const go = () =>
    void (act === 'lift'
      ? send(() => client.api.letThemWork(row.who, { stopId: row.stopId, reason: typed, ...by }) as unknown as Promise<Result<StopRow>>, t('tower.st.lifted', { name: row.name }))
      : send(() => client.api.keepStopped(row.who, { stopId: row.stopId, reason: typed, lookInDays: days, ...by }) as unknown as Promise<Result<StopRow>>, t('tower.st.keptDone', { name: row.name })));
  return (
    <>
      <p>{t(`tower.st.now.${standing === 'due' && row.yours ? 'dueYours' : standing}` as MessageKey)}</p>
      {justMade ? null : <CallThem who={row.who} kind={row.kind} callWho={row.callWho} held={row.callHeld} actions={actions} />}
      {act ? (
        <div class="twr-before twr-before--wide" data-act={act}>
          <p dir="auto">{row.answer ? t('tower.st.theySaid', { words: typedWords(row.answer.words) }) : t('tower.st.weSaid', { words: typedWords(row.reason) })}</p>
          <label class="cfield">
            <span class="cfield__label">{t(act === 'lift' ? 'tower.st.lift.why' : 'tower.st.keep.why')}</span>
            <textarea id="st-why" ref={box} class="cinput" dir="auto" rows={3} maxLength={WORDS_MOST} value={why[act]} onInput={(x) => setWhy({ ...why, [act]: x.currentTarget.value })} />
            <span class="chint">{t('tower.st.they.read')}</span>
          </label>
          <Found name="act" found={found} looked={looked} onLooked={setLooked} />
          {act === 'keep' ? <LookDays days={days} onDays={setDays} /> : null}
          <span class="twr-panelend">
            <button type="button" class="cbtn cbtn--primary" disabled={busy || !enough} onClick={go}>
              {t(act === 'lift' ? 'tower.st.lift' : 'tower.st.keep')}
            </button>
            <button type="button" class="cbtn cbtn--ghost" onClick={() => setAct(null)}>
              {t('common.cancel')}
            </button>
          </span>
        </div>
      ) : (
        <span class="twr-clear__act">
          <button type="button" class={`cbtn ${justMade ? 'cbtn--ghost' : 'cbtn--primary'}`} disabled={busy} onClick={() => setAct('lift')}>
            {t('tower.st.lift')}
          </button>
          {row.yours ? null : (
            <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setAct('keep')}>
              {t('tower.st.keep')}
            </button>
          )}
          {row.aboard.length && !row.bringsFirst ? (
            <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => void send(() => client.api.letThemBring(row.who, { stopId: row.stopId, ...by }) as unknown as Promise<Result<StopRow>>, t('tower.st.bringDone', { name: row.name }))}>
              {t('tower.st.bring')}
            </button>
          ) : null}
        </span>
      )}
      {error ? (
        <p class="cerr" role="alert">
          <Abbreviated text={error} />
        </p>
      ) : null}
    </>
  );
}

/** A panel of the console with a heading, for what stands in it. */
export const Part = ({ title, children, side }: { title: string; children: ComponentChildren; side?: ComponentChildren }) => (
  <section class="cons__panel">
    <div class="cons__panelhead">
      <span class="cons__panelt">{title}</span>
      {side}
    </div>
    {children}
  </section>
);

/**
 * THE WAY INTO THE STEPS FROM WHERE SOMEBODY STANDS: on a shop's row, a hub's card, a fleet, a driver. Stopped already, it opens that stop. Each
 * goes back to the page it was pressed on.
 */
export function StopLink({ kind, id, stopped, back, actions }: { kind: StopKind; id: string; stopped: boolean; back: Screen; actions: Pick<TowerActions, 'go'> }) {
  const t = useT();
  const who = `${kind}~${id}`;
  return (
    <span class="twr-clear__act">
      <button
        type="button"
        class="cbtn cbtn--ghost cbtn--sm"
        data-stop={who}
        onClick={() => {
          openStop(stopped ? { show: who, back } : { steps: { who }, back });
          actions.go('stopped');
        }}
      >
        <Icon name={stopped ? 'chevronRight' : 'pause'} size={14} />
        {t(stopped ? 'tower.st.see' : (`tower.st.do.${kind}` as const))}
      </button>
    </span>
  );
}
