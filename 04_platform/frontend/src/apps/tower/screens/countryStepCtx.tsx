import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Icon } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { useT, type MessageKey } from '../../../shared/i18n';
import { BeforeItHappens, StepFoot } from '../GuidedSteps';
import { LEVEL_LABEL, type CountryImpactView } from '../presence';
import { stamp, stampDay } from '../stamp';
import type { Screen, TowerActions, TowerState } from '../useTowerApp';
import type { CompanyRecordView } from '../company';
import type { ZoneSetup } from '../zones';
import type { PriceCardsView } from '../priceCards';
import { approversOf, askedByMe, doorBody, doorOf, needsOf, openToAll, type CountryFacts, type CountryStep, type CountryWay, type Door, type LeftOut, type Need } from '../countrySteps';

/** What every step of opening a country is given (OpenCountrySteps.tsx): what the server has of it, and the ways to act and to move on. */
export interface CountryCtx {
  f: CountryFacts;
  way: CountryWay | null;
  setWay: (way: CountryWay) => void;
  /** Another partner of the country is the one that stands in for us; '' for one that is not on record yet. */
  setCompany: (entityId: string) => void;
  leaveOut: (what: keyof LeftOut) => void;
  /** The country's name in the reader's language. */
  country: string;
  /** Who else of our staff can approve a change there; null where the list could not be had. */
  people: string[] | null;
  /** How many people asked to hear when it opens. */
  interest: number;
  /** Who signed up there. */
  registered: CountryImpactView['registered'] | null;
  /** What its prices are made with, once a company of ours is there. */
  pricing: { zones: ZoneSetup; view: PriceCardsView } | null;
  onCompany: (view: CompanyRecordView) => void;
  onPrices: () => void;
  /** The steps for the bank account and the payment key of a partner that stands in for us. */
  onMoney: () => void;
  busy: string | null;
  /** One act: refused, it is said above the step and false comes back; else everything is read again. */
  run: (key: string, write: () => Promise<{ error?: unknown }>, message?: string) => Promise<boolean>;
  reload: () => Promise<void>;
  goTo: (key: CountryStep, said?: string) => void;
  leaveTo: (screen?: Screen) => void;
  /** 2027-01-01 — the steps for the exchange rate of its money, and for its terms of use. */
  onRate: () => void;
  onTerms: () => void;
  api: NonNullable<ReturnType<TowerActions['client']>>['api'];
  state: TowerState;
  actions: TowerActions;
}

export const Fact = ({ k, children }: { k: string; children: ComponentChildren }) => (
  <div class="cons__fact">
    <dt class="cons__factk">{k}</dt>
    <dd class="cons__factv">{children}</dd>
  </div>
);

/** Something that is not in order, with the button that goes where it is put right. */
export function NotYet({ said, go, onGo }: { said: ComponentChildren; go: string; onGo: () => void }) {
  return (
    <div class="twr-notyet">
      <p>
        <Icon name="warning" size={16} /> {said}
      </p>
      <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={onGo}>
        {go}
      </button>
    </div>
  );
}

/** Why something is not used, is given back or is taken back: asked before it goes. */
export function WhyNot({ label, hint, go, busy, onGo, onClose }: { label: string; hint?: string; go: string; busy: boolean; onGo: (why: string) => void; onClose: () => void }) {
  const t = useT();
  const [why, setWhy] = useState('');
  return (
    <div class="twr-before twr-before--wide">
      <label class="cfield">
        <span class="cfield__label">{label}</span>
        <input id="whynot" class="cinput" maxLength={500} value={why} onInput={(e) => setWhy(e.currentTarget.value)} />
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

/** How many people signed up there, of every kind together. */
export const signedUp = (r: CountryImpactView['registered'] | null): number => (r ? Object.values(r).reduce((a, b) => a + b, 0) : 0);

const NEED_WORDS: Record<Need, { said: MessageKey; go: MessageKey }> = {
  rate: { said: 'tower.oc.need.rate', go: 'tower.nav.fxrates' },
  rules: { said: 'tower.oc.need.rules', go: 'tower.oc.rules' },
  company: { said: 'tower.oc.need.company', go: 'tower.oc.company' },
  testers: { said: 'tower.oc.need.testers', go: 'tower.oc.need.testersGo' },
};

const showTesters = () => {
  const list = document.getElementById('oc-testers');
  list?.scrollIntoView?.({ block: 'center' });
  list?.querySelector('input')?.focus({ preventScroll: true });
};

/** What an act changes, for the five questions; from when is the door's own to say. */
export interface DoorSaid {
  what: ComponentChildren;
  who: ComponentChildren;
  told: ComponentChildren;
  undo: ComponentChildren;
}

/**
 * ONE CHANGE OF A COUNTRY'S STANDING, asked for by one of us and approved by another, in the step it belongs to: what is not in order yet and
 * where that is put right; what it changes, before it is pressed; that it waits, and for whom; and, for the one it waits for, the same said
 * again above their button. Whoever wrote the terms that go out with it cannot approve it, which two colleagues found out from each other's
 * refusals: it is said before it is asked, and the one who finds out too late asks for it themselves in one press.
 */
export function DoorPart({ door, said, ask, ...p }: CountryCtx & { door: Door; said: DoorSaid; ask: string }) {
  const { f, way, country, people, busy, run, goTo, leaveTo, onRate, api } = p;
  const t = useT();
  const [note, setNote] = useState('');
  const [why, setWhy] = useState<string | null>(null);
  const by = f.me ? { by: f.me } : {};
  const { proposal } = f;
  const at = doorOf(proposal, f.row);

  if (proposal && at !== door) {
    return <NotYet said={t('tower.oc.d.other', { country, who: proposal.proposedBy })} go={t(at ? DOOR_NAME[at] : 'tower.nav.presence')} onGo={() => (at ? goTo(at) : leaveTo('presence'))} />;
  }

  if (proposal) {
    const facts = (
      <dl class="cons__facts">
        <Fact k={t('tower.presence.f.level')}>{t(LEVEL_LABEL[proposal.level])}</Fact>
        <Fact k={t('tower.oc.d.until')}>{stampDay(proposal.expiresAt)}</Fact>
        {proposal.note ? <Fact k={t('tower.presence.f.note')}>{proposal.note}</Fact> : null}
      </dl>
    );
    if (askedByMe(f)) {
      const can = approversOf(people, f, door, way);
      return (
        <>
          <p>
            <span class={ctag('info')}>{t('tower.steps.st.waits')}</span> {t('tower.oc.d.mine')}
          </p>
          {can?.length ? <p>{t('tower.zp.approve.names', { names: can.slice(0, 6).join(', ') })}</p> : null}
          {can && !can.length ? <p class="cerr">{f.terms && !f.terms.mine ? t('tower.oc.d.stuck', { who: f.terms.writtenBy }) : t('tower.oc.nobody', { country })}</p> : null}
          {facts}
          <div>
            <button type="button" class="cbtn cbtn--ghost" disabled={busy !== null} onClick={() => void run('back', () => api.declinePresence(proposal.proposalId, t('tower.oc.d.backWhy'), f.me), t('tower.oc.d.back.done'))}>
              {t('tower.oc.d.back')}
            </button>
          </div>
        </>
      );
    }
    // The one it waits for wrote the terms it publishes: they ask for it themselves, and whoever asked approves it.
    const wrote = Boolean(proposal.publishes?.mine);
    const swap = async () => {
      if (!(await run('swap', () => api.declinePresence(proposal.proposalId, t('tower.oc.d.swapWhy'), f.me)))) return;
      await run('ask', () => api.setPresence(f.code, { level: proposal.level, overrides: (proposal.overrides ?? {}) as Record<string, boolean>, ...(proposal.testersOnly === undefined ? {} : { testersOnly: proposal.testersOnly }), ...(proposal.note ? { note: proposal.note } : {}), ...by }), t('tower.oc.d.swapped', { who: proposal.proposedBy }));
    };
    const shut = door === 'test' && openToAll(f.row);
    // The last tester may have been taken off the list since: the server would refuse it, and a request of one's own in its place too.
    const empty = door === 'test' && !f.testers;
    const no =
      why === null ? (
        <button type="button" class="cbtn cbtn--ghost" onClick={() => setWhy('')}>
          {t('tower.oc.d.no')}
        </button>
      ) : null;
    const approve = () => void run('approve', () => api.approvePresence(proposal.proposalId, f.me), t('tower.oc.d.approved'));
    return (
      <>
        <p>{t('tower.oc.d.theirs', { who: proposal.proposedBy, date: stamp(proposal.proposedAt) })}</p>
        {facts}
        {shut ? (
          <p class="cerr">{t('tower.oc.d.shut', { country, n: signedUp(p.registered) })}</p>
        ) : null}
        {proposal.publishes ? <p class="chint">{t('tower.presence.publishes', { title: proposal.publishes.title, company: proposal.publishes.company, country })}</p> : null}
        {empty ? <NotYet said={t('tower.oc.need.testers')} go={t('tower.oc.need.testersGo')} onGo={showTesters} /> : null}
        {wrote ? (
          <div class="twr-before twr-before--wide">
            <p>{t('tower.oc.d.wrote', { who: proposal.proposedBy })}</p>
            <div class="twr-before__act">
              <button type="button" class="cbtn cbtn--primary" disabled={busy !== null || empty} onClick={() => void swap()}>
                {t('tower.oc.d.swap')}
              </button>
              {no}
            </div>
          </div>
        ) : (
          <BeforeItHappens said={{ ...said, when: t('tower.zp.now') }}>
            <button type="button" class="cbtn cbtn--primary" disabled={busy !== null || empty} onClick={approve}>
              {t('tower.presence.approve')}
            </button>
            {no}
          </BeforeItHappens>
        )}
        {why !== null ? (
          <div class="twr-before twr-before--wide">
            <label class="cfield">
              <span class="cfield__label">{t('tower.oc.d.why')}</span>
              <textarea id="oc-why" class="cinput" rows={3} maxLength={300} value={why} onInput={(e) => setWhy(e.currentTarget.value)} />
            </label>
            <p class="chint">{t('tower.oc.d.whyTell', { who: proposal.proposedBy })}</p>
            <span class="twr-panelend">
              <button type="button" class="cbtn cbtn--ghost" disabled={busy !== null || why.trim().length < 3} onClick={() => void run('no', () => api.declinePresence(proposal.proposalId, why.trim(), f.me), t('tower.oc.d.declined', { who: proposal.proposedBy })).then((ok) => ok && setWhy(null))}>
                {t('tower.oc.d.noGo')}
              </button>
              <button type="button" class="cbtn cbtn--ghost" onClick={() => setWhy(null)}>
                {t('common.cancel')}
              </button>
            </span>
          </div>
        ) : null}
      </>
    );
  }

  const needs = needsOf(door, f, way);
  if (needs.length || (!way && door !== 'signups')) {
    return (
      <>
        <p>{t('tower.oc.d.first')}</p>
        {!way && door !== 'signups' ? <NotYet said={t('tower.oc.way', { country })} go={t('tower.oc.country')} onGo={() => goTo('country')} /> : null}
        {needs.map((need) => (
          <NotYet
            key={need}
            said={need === 'company' && !f.company ? t('tower.oc.need.noCompany') : t(NEED_WORDS[need].said, { country, currency: f.entry?.currency ?? '', company: f.company?.entity.name ?? '' })}
            go={t(NEED_WORDS[need].go)}
            onGo={() => (need === 'rate' ? onRate() : need === 'testers' ? showTesters() : goTo(need))}
          />
        ))}
      </>
    );
  }

  const can = approversOf(people, f, door, way);
  if (can && !can.length) {
    const writer = people?.length && f.terms ? f.terms.writtenBy : null;
    return writer ? <p class="cerr">{t('tower.oc.d.stuck', { who: writer })}</p> : <NotYet said={t('tower.oc.nobody', { country })} go={t('tower.staff.title')} onGo={() => leaveTo('staff')} />;
  }
  const body = doorBody(door, f, way ?? 'match');
  return (
    <>
      {can && people && can.length < people.length ? <p class="chint">{t('tower.oc.d.writer', { who: f.terms?.writtenBy ?? '' })}</p> : null}
      <label class="cfield twr-oc__note">
        <span class="cfield__label">{t('tower.oc.d.note')}</span>
        <input id="oc-note" class="cinput" maxLength={300} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
      </label>
      <BeforeItHappens said={{ ...said, when: can?.length ? t('tower.oc.d.whenBy', { names: can.slice(0, 4).join(', ') }) : t('tower.oc.d.when') }}>
        <button
          type="button"
          class="cbtn cbtn--primary"
          disabled={busy !== null}
          onClick={() => void run('ask', () => api.setPresence(f.code, { ...body, overrides: body.overrides as Record<string, boolean>, ...(note.trim() ? { note: note.trim() } : {}), ...by }), t('tower.oc.d.asked')).then((ok) => ok && setNote(''))}
        >
          {ask}
        </button>
      </BeforeItHappens>
    </>
  );
}

export const DOOR_NAME: Record<Door, MessageKey> = { signups: 'tower.oc.signups', test: 'tower.oc.test', open: 'tower.oc.open' };

/** The foot of a step that is no act of its own: back, and on to the next. */
export function OnFoot({ onBack, onNext, primary, next, disabled }: { onBack?: () => void; onNext?: () => void; primary?: boolean; next?: string; disabled?: boolean }) {
  const t = useT();
  return (
    <StepFoot onBack={onBack}>
      {onNext ? (
        <button type="button" class={`cbtn ${primary ? 'cbtn--primary' : 'cbtn--ghost'}`} disabled={disabled} onClick={onNext}>
          {next ?? t('common.next')}
        </button>
      ) : null}
    </StepFoot>
  );
}
