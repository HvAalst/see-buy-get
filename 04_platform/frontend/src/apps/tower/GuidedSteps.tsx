import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Icon } from '../../shared/ui';
import { Info } from '../../shared/ui/Info';
import { useT, type MessageKey } from '../../shared/i18n';

/**
 * 2026-12-31 — WORK DONE STEP BY STEP, IN THE CONSOLE (the owner: "The training explains some things but it is not a guarantee that steps are
 * taken right. What we did for connecting a tv screen in a couple of steps is very helpful"). For work that is done seldom, takes several
 * acts in one order and costs money when one is forgotten: each step IS the act, not a text about it. Three pieces, the same for every task:
 * the steps themselves (this frame), what an act changes before it is pressed (BeforeItHappens), and a quick look where a word or a choice
 * may be in doubt (Lookup). Daily work gets the quick look alone.
 */
export type StepState = 'done' | 'now' | 'todo' | 'waits' | 'skip';

export interface GuidedStep<K extends string> {
  key: K;
  name: string;
  state: StepState;
  /** Whether it can be opened: a step whose own needs are not there yet cannot. */
  open: boolean;
  /** Its state in words of its own, where the usual ones are not true: it waits for a day, and for nobody. */
  said?: string;
}

/** Each state in words, for whoever hears the page or does not go by its look: a tick, a filled mark, an outline, a clock; `skip`: not needed. */
export const STATE_WORDS: Record<StepState, MessageKey> = { done: 'tower.steps.st.done', now: 'tower.steps.st.now', todo: 'tower.steps.st.todo', waits: 'tower.steps.st.waits', skip: 'tower.steps.st.skip' };

export function GuidedSteps<K extends string>({ title, steps, at, onAt, onLeave, lookup, children }: { title: string; steps: ReadonlyArray<GuidedStep<K>>; at: K; onAt: (key: K) => void; onLeave: () => void; lookup?: ComponentChildren; children: ComponentChildren }) {
  const t = useT();
  const place = steps.findIndex((s) => s.key === at);
  const head = useRef<HTMLHeadingElement>(null);
  // A step opened is read from its top: its name is brought into sight and is what a screen reader goes to. Not on arriving.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    head.current?.focus?.({ preventScroll: true });
    head.current?.scrollIntoView?.({ block: 'center' });
  }, [at]);
  return (
    <div class="twr-steps">
      <header class="cons__head">
        <h1 class="cons__title">{title}</h1>
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={onLeave}>
          <Icon name="arrowLeft" size={16} />
          {t('tower.steps.leave')}
        </button>
      </header>
      <ol class="twr-steps__list">
        {steps.map((s, i) => (
          <li key={s.key}>
            <button type="button" class={`twr-steps__item twr-steps__item--${s.state}${s.key === at ? ' twr-steps__item--here' : ''}`} aria-current={s.key === at ? 'step' : undefined} disabled={!s.open && s.key !== at} onClick={() => onAt(s.key)}>
              <span class="twr-steps__mark" aria-hidden="true">
                {s.state === 'done' ? <Icon name="check" size={16} /> : s.state === 'waits' ? <Icon name="clock" size={16} /> : i + 1}
              </span>
              <span class="twr-steps__words">
                <span class="twr-steps__name">{s.name}</span>
                <span class="twr-steps__state">{s.said ?? t(STATE_WORDS[s.state])}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <section class="twr-steps__body">
        <p class="twr-steps__of">{t('tower.steps.of', { at: place + 1, total: steps.length })}</p>
        <div class="twr-steps__head">
          <h2 class="cons__panelt" ref={head} tabIndex={-1}>
            {steps[place]?.name}
          </h2>
          {lookup}
        </div>
        {children}
      </section>
    </div>
  );
}

/** The foot of a step: back at its start, and the one thing to press at its end. */
export function StepFoot({ onBack, children }: { onBack?: () => void; children?: ComponentChildren }) {
  const t = useT();
  return (
    <div class="twr-steps__foot">
      {onBack ? (
        <button type="button" class="cbtn cbtn--ghost" onClick={onBack}>
          {t('common.back')}
        </button>
      ) : (
        <span />
      )}
      <span class="twr-steps__go">{children}</span>
    </div>
  );
}

/** One of a few ways, each with what it is under its name; in a `twr-choices` with the role of a radio group. */
export function Choice({ on, name, is, onPick }: { on: boolean; name: ComponentChildren; is: string; onPick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={on} class={`twr-choice${on ? ' twr-choice--on' : ''}`} onClick={onPick}>
      <span class="twr-choice__t">
        {on ? <Icon name="check" size={18} /> : null}
        {name}
      </span>
      <span>{is}</span>
    </button>
  );
}

/** What an act changes, said before it is pressed: always the same five questions, in the same order. */
export type BeforeKey = 'what' | 'who' | 'when' | 'told' | 'undo';
const BEFORE_WORDS: Record<BeforeKey, MessageKey> = { what: 'tower.steps.b.what', who: 'tower.steps.b.who', when: 'tower.steps.b.when', told: 'tower.steps.b.told', undo: 'tower.steps.b.undo' };

export function BeforeItHappens({ said, children }: { said: Record<BeforeKey, ComponentChildren>; children: ComponentChildren }) {
  const t = useT();
  return (
    <div class="twr-before">
      <p class="twr-clear__t">{t('tower.steps.before')}</p>
      <dl class="cons__facts">
        {(Object.keys(BEFORE_WORDS) as BeforeKey[]).map((key) => (
          <div key={key} class="cons__fact">
            <dt class="cons__factk">{t(BEFORE_WORDS[key])}</dt>
            <dd class="cons__factv">{said[key]}</dd>
          </div>
        ))}
      </dl>
      <div class="twr-before__act">{children}</div>
    </div>
  );
}

/**
 * A QUICK LOOK (the owner: "there are instances that need a quick lookup to be sure"): the little (i), always right behind the word it is
 * about, that says it in two or three sentences and closes again. One set of texts for the steps and the full pages, so a word is explained
 * the same wherever it stands.
 */
export const LOOKUPS = {
  zones: ['tower.look.zones', 'tower.look.zones.1', 'tower.look.zones.2'],
  groups: ['tower.look.groups', 'tower.look.groups.1', 'tower.look.groups.2'],
  publish: ['tower.look.publish', 'tower.look.publish.1', 'tower.look.publish.2'],
  way: ['tower.look.way', 'tower.look.way.1', 'tower.look.way.2', 'tower.look.way.3'],
  cost: ['tower.look.cost', 'tower.look.cost.1', 'tower.look.cost.2', 'tower.look.cost.3'],
  perKm: ['tower.look.perKm', 'tower.look.perKm.1', 'tower.look.perKm.2'],
  weigh: ['tower.look.weigh', 'tower.look.weigh.1', 'tower.look.weigh.2'],
  notice: ['tower.look.notice', 'tower.look.notice.1', 'tower.look.notice.2'],
  regulator: ['tower.look.regulator', 'tower.look.regulator.1', 'tower.look.regulator.2'],
  second: ['tower.look.second', 'tower.look.second.1', 'tower.look.second.2'],
  ways: ['tower.look.ways', 'tower.look.ways.1', 'tower.look.ways.2', 'tower.look.ways.3'],
  unclaimed: ['tower.look.unclaimed', 'tower.look.unclaimed.1', 'tower.look.unclaimed.2'],
  testers: ['tower.look.testers', 'tower.look.testers.1', 'tower.look.testers.2'],
  secondCountry: ['tower.look.secondCountry', 'tower.look.secondCountry.1', 'tower.look.secondCountry.2'],
  account: ['tower.look.account', 'tower.look.account.1', 'tower.look.account.2'],
  letter: ['tower.look.letter', 'tower.look.letter.1', 'tower.look.letter.2'],
  secondMoney: ['tower.look.secondMoney', 'tower.look.secondMoney.1', 'tower.look.secondMoney.2'],
  key: ['tower.look.key', 'tower.look.key.1', 'tower.look.key.2', 'tower.look.key.3'],
  testKey: ['tower.look.testKey', 'tower.look.testKey.1', 'tower.look.testKey.2'],
  rate: ['tower.look.rate', 'tower.look.rate.1', 'tower.look.rate.2', 'tower.look.rate.3'],
  rateLine: ['tower.look.rateLine', 'tower.look.rateLine.1', 'tower.look.rateLine.2'],
  rateDay: ['tower.look.rateDay', 'tower.look.rateDay.1', 'tower.look.rateDay.2'],
  rateSecond: ['tower.look.rateSecond', 'tower.look.rateSecond.1', 'tower.look.rateSecond.2'],
  sysText: ['tower.look.sysText', 'tower.look.sysText.1', 'tower.look.sysText.2'],
  textFrom: ['tower.look.textFrom', 'tower.look.textFrom.1', 'tower.look.textFrom.2'],
  askAgain: ['tower.look.askAgain', 'tower.look.askAgain.1', 'tower.look.askAgain.2', 'tower.look.askAgain.3'],
  ahead: ['tower.look.ahead', 'tower.look.ahead.1', 'tower.look.ahead.2'],
  textSecond: ['tower.look.textSecond', 'tower.look.textSecond.1', 'tower.look.textSecond.2'],
  oneEach: ['tower.look.oneEach', 'tower.look.oneEach.1', 'tower.look.oneEach.2'],
  roles: ['tower.look.roles', 'tower.look.roles.1', 'tower.look.roles.2'],
  places: ['tower.look.places', 'tower.look.places.1', 'tower.look.places.2'],
  secondStaff: ['tower.look.secondStaff', 'tower.look.secondStaff.1', 'tower.look.secondStaff.2'],
  joinCode: ['tower.look.joinCode', 'tower.look.joinCode.1', 'tower.look.joinCode.2'],
  stopRight: ['tower.look.stopRight', 'tower.look.stopRight.1', 'tower.look.stopRight.2'],
  heardFirst: ['tower.look.heardFirst', 'tower.look.heardFirst.1', 'tower.look.heardFirst.2'],
  stopWords: ['tower.look.stopWords', 'tower.look.stopWords.1', 'tower.look.stopWords.2'],
  joinCard: ['tower.look.joinCard', 'tower.look.joinCard.1', 'tower.look.joinCard.2'],
  joinLicence: ['tower.look.joinLicence', 'tower.look.joinLicence.1', 'tower.look.joinLicence.2'],
  joinSecond: ['tower.look.joinSecond', 'tower.look.joinSecond.1', 'tower.look.joinSecond.2'],
  nameHow: ['tower.look.nameHow', 'tower.look.nameHow.1', 'tower.look.nameHow.2'],
  nameSecond: ['tower.look.nameSecond', 'tower.look.nameSecond.1', 'tower.look.nameSecond.2'],
  moveOld: ['tower.look.moveOld', 'tower.look.moveOld.1', 'tower.look.moveOld.2'],
  moveKnows: ['tower.look.moveKnows', 'tower.look.moveKnows.1', 'tower.look.moveKnows.2'],
  moveSecond: ['tower.look.moveSecond', 'tower.look.moveSecond.1', 'tower.look.moveSecond.2'],
  codeWho: ['tower.look.codeWho', 'tower.look.codeWho.1', 'tower.look.codeWho.2'],
  codeCall: ['tower.look.codeCall', 'tower.look.codeCall.1', 'tower.look.codeCall.2'],
  payoutLook: ['tower.look.payoutLook', 'tower.look.payoutLook.1', 'tower.look.payoutLook.2'],
  payoutSecond: ['tower.look.payoutSecond', 'tower.look.payoutSecond.1', 'tower.look.payoutSecond.2'],
} as const satisfies Record<string, readonly MessageKey[]>;
export type LookupKey = keyof typeof LOOKUPS;

export function Lookup({ of }: { of: LookupKey }) {
  const t = useT();
  const [title, ...lines] = LOOKUPS[of];
  return (
    <Info title={t(title)} aloud={lines.map((l) => t(l)).join(' ')}>
      {lines.map((l) => (
        <p key={l}>{t(l)}</p>
      ))}
    </Info>
  );
}

/** The way into the steps, at the top of the page they are about: where the work stands, and the button that goes on there. */
export function StepsPanel({ title, said, go, primary, onGo }: { title: string; said: string; go: string; primary: boolean; onGo: () => void }) {
  return (
    <section class="cons__panel twr-stepspanel">
      <div>
        <p class="cons__panelt">{title}</p>
        <p class="chint">{said}</p>
      </div>
      <button type="button" class={`cbtn ${primary ? 'cbtn--primary' : 'cbtn--ghost'}`} onClick={onGo}>
        {go}
        <Icon name="chevronRight" size={16} />
      </button>
    </section>
  );
}
