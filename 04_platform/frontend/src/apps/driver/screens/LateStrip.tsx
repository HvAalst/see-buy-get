import { useState } from 'preact/hooks';
import { Button, Icon } from '../../../shared/ui';
import { useT, type MessageKey } from '../../../shared/i18n';
import { loadMoment } from '../../../shared/LoadContact';
import { STILL_COMING, type Claimable, type StillComing } from '../types';
import type { DriverActions, DriverState } from '../useDriverApp';

/*
 * 2026-12-23 — A LOAD THAT SHOULD HAVE ARRIVED, FROM THE CAB (backend load-overdue.ts; the owner: "the delivery is running 24 hours for a
 * trip of 25 minutes"). Most often it was delivered and not said, so that comes first and opens the hand-over; else when it comes, in one
 * tap: whoever sent it hears it at once. Each waits on the phone with no signal, dated when it was said.
 */
const WHEN: Record<StillComing, MessageKey> = { hour: 'driver.late.hour', today: 'driver.late.today', tomorrow: 'driver.late.tomorrow' };
const TOLD: Record<StillComing, MessageKey> = { hour: 'driver.late.you.hour', today: 'driver.late.you.today', tomorrow: 'driver.late.you.tomorrow' };

/**
 * What is asked, or was said, about a load that should have arrived: `asks`, the question waits for its driver. Null: there is nothing to say.
 * What this phone said stands before what the server last read out while it is the newer: it may still be waiting for a signal.
 */
export function lateOf(claim: Claimable, state: Pick<DriverState, 'coming'>): { word?: StillComing; asks: boolean } | null {
  const late = claim.late;
  const here = state.coming?.[claim.ref];
  const waiting = here && !(late?.said && Date.parse(late.said.at) >= Date.parse(here.at)) ? here : undefined;
  const word = waiting?.when ?? late?.said?.when;
  if (!late && !word) return null;
  // Said, and that time not gone: what was said, and a way to say another. Never the question again.
  const answered = Boolean(waiting) || Boolean(late && !late.late && word);
  return { ...(word ? { word } : {}), asks: !answered };
}

export function LateStrip({ claim, state, actions, onDeliver }: { claim: Claimable; state: DriverState; actions: DriverActions; onDeliver: () => void }) {
  const t = useT();
  const [again, setAgain] = useState(false);
  const late = claim.late;
  const now = lateOf(claim, state);
  if (!now) return null;
  const { word } = now;
  const busy = state.busy === `coming:${claim.ref}`;
  if (!now.asks && !again)
    return (
      <div class="passage-strip">
        <Icon name="clock" size={20} class="passage-strip__ic" />
        <span class="passage-strip__info">
          <b>{t(TOLD[word!])}</b>
        </span>
        <span class="passage-strip__acts">
          <Button variant="link" icon="edit" full={false} onClick={() => setAgain(true)}>
            {t('driver.late.another')}
          </Button>
        </span>
      </div>
    );
  const say = async (when: StillComing) => {
    if (await actions.sayStillComing(claim.ref, when)) setAgain(false);
  };
  return (
    <div class="passage-strip passage-strip--held">
      <Icon name="clock" size={20} class="passage-strip__ic" />
      <span class="passage-strip__info">
        <b>{t('driver.late.title', { code: claim.code ?? claim.ref })}</b>
        {late ? <span>{t('driver.late.detail', { when: loadMoment(late.expectedAt) })}</span> : null}
      </span>
      <span class="passage-strip__acts late-strip__acts">
        <Button variant="outline" full={false} chevron={false} disabled={busy} onClick={onDeliver}>
          {t('driver.late.deliver')}
        </Button>
        <span class="late-strip__ask" id={`late-${claim.ref}`}>
          {t('driver.late.ask')}
        </span>
        <span class="choice__chips" role="group" aria-labelledby={`late-${claim.ref}`}>
          {STILL_COMING.map((when) => (
            <button key={when} type="button" class="chip chip--tap" disabled={busy} onClick={() => void say(when)}>
              {t(WHEN[when])}
            </button>
          ))}
        </span>
      </span>
    </div>
  );
}
