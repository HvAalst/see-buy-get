import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createDriverApi, narrow, type SbgClient } from '../../../lib/sbg';
import { Button, Checklist, Note, Sheet } from '../../../shared/ui';
import { formatDate, useT, type MessageKey } from '../../../shared/i18n';
import { afterShiftLine, odometerOf, type EndShiftAnswer, type KeptEnd } from '../logic';
import type { DriverActions, DriverState } from '../useDriverApp';
import type { DriverClosedBox } from './ClosedBoxes';

/**
 * 2026-12-02 — "END YOUR SHIFT?", OPENED FROM ANY SCREEN (the owner: "in the header I have a status; in green 'On shift'.
 * I suggest, click it and it opens the 'End your shift?' slide up sheet. this besides the 'End my shift' link").
 *
 * The sheet used to live on the vehicle's screen alone, behind a link at the bottom of a list. The status in the bar is
 * what a driver looks at to know they are on shift, so it is where ending it is looked for — on every screen. It is the
 * frame's, and the link on the vehicle's sheet opens the same one. Still a question answered by a button: nothing ends
 * on the tap that opens it.
 *
 * 2026-12-16 — NOT WITH A CLOSED BOX ABOARD (E8): the box goes to its hub and is scanned in there first. Read as the sheet opens; said
 * in words, and the button waits. The server refuses it too, in the same words, whatever this screen last knew.
 *
 * 2026-12-17 — WITH BAGS STILL ABOARD, WHY (E13, the owner's answer b: "allowed with a reason"): one tap of four — a run over several
 * days, a breakdown, the hub or shop was closed, another reason (that one with a few words, read by SeeBuyGet staff alone). The
 * button waits for it; with no bag aboard nothing is asked. The server refuses an end without it, in words, before anything ends.
 *
 * 2026-12-17 (round 5) — WHEN THE SERVER FINDS BAGS THIS PHONE DID NOT LIST, the sheet stays open and turns to the reasons, with the
 * server's count and its words naming the bags (the practice: a refusal the user can fix is answered in the same form, not a toast).
 * Any other refusal closes it and is said by the app, as before.
 *
 * 2026-12-17 (round 6) — A SHIFT ENDED WITH NO SIGNAL AND REFUSED WHEN IT WAS SENT (`kept`): opened from the outbox's line in one tap, on
 * the reasons, with the server's count and words, the reading typed then, and when it was ended. The button sends that same step again
 * with the reason (actions.endKept), so the shift ends when the driver ended it, not when they answered.
 *
 * 2026-12-18 (L97; the owner: "let the rules be turned on or off by country staff") — THE COUNTRY'S RULE, read with the session
 * (`bagsOvernight`) or from the server's refusal: where bags may not stay aboard overnight, the sheet says so with what to do — hand them
 * in at a hub or a shop — and the button waits, so no end is kept on a phone with no signal either; where the country asks it, where the
 * bags are kept overnight is one more tap of four (read by SeeBuyGet staff and the fleet office, never on a parcel's tracking).
 */
export function EndShiftSheet({ open, onClose, state, actions, sbg, kept }: { open: boolean; onClose: () => void; state: DriverState; actions: DriverActions; sbg?: SbgClient | null; kept?: KeptEnd | null }) {
  const t = useT();
  const [odo, setOdo] = useState('');
  const plate = state.vehicle?.plate ?? '';
  const aboard = useClosedBoxesAboard(open ? (sbg ?? null) : null);
  const hubs = [...new Set(aboard.map((b) => b.hubName))].join(', ');
  // The server's answer when it would not end the shift for a reason this sheet can take: its count wins over what this phone listed.
  const [server, setServer] = useState<EndShiftAnswer | null>(null);
  const bags = server?.aboard ?? bagsAboard(state);
  const [why, setWhy] = useState<LeftAboardReason | null>(null);
  const [words, setWords] = useState('');
  const asked = useRef<HTMLDivElement>(null);
  // 2026-12-17 (round 6) — the kept end refused because the shift went on after it: this sheet then ends the shift now instead.
  const [endNow, setEndNow] = useState(false);
  const keptLive = kept && !endNow ? kept : null;
  // Closed: what the server last said goes with it. Opened on a kept end the server refused: its answer and the reading typed then.
  useEffect(() => {
    setEndNow(false);
    if (!open) return setServer(null);
    if (kept) {
      setServer(kept.answer);
      if (kept.answer.needsWords) setWhy('other');
      setOdo(kept.odometerKm !== undefined ? String(kept.odometerKm) : '');
    }
  }, [open, kept?.id]);
  // Turned to the reasons by the server: brought into view, where the driver's thumb is not.
  useEffect(() => {
    if (server) asked.current?.scrollIntoView?.({ block: 'nearest' });
  }, [server]);
  // 2026-12-18 (L97) — the country's rule: as the session said it, or as the server answered.
  const [where, setWhere] = useState<KeptWhere | null>(null);
  const notAllowed = bags > 0 && (server?.notAllowed || state.session.bagsOvernight?.allowed === false);
  const askWhere = bags > 0 && !notAllowed && (server?.needsWhere || state.session.bagsOvernight?.askWhereKept === true);
  const whyMissing = bags > 0 && !notAllowed && (!why || (why === 'other' && words.trim().length < LEFT_ABOARD_WORDS_MIN) || (askWhere && !where));
  return (
    <Sheet open={open} onClose={onClose} title={t('driver.home.endSheetTitle')}>
      <div class="parts" data-end-sheet>
        <p class="t-body">{t('driver.home.endBody', { plate })}</p>
        {server?.endNow ? <Note tone="warn" icon="warning" title={server.said} /> : null}
        {keptLive ? (
          <p class="hint" data-end-kept>
            {t('driver.endKept.when', { time: formatDate(keptLive.at, { timeStyle: 'short' }) })}
          </p>
        ) : null}
        <Checklist items={[t('driver.home.end1'), afterShiftLine(state.session.hours, t)]} />
        {aboard.length ? <Note tone="warn" icon="box" title={t('driver.home.endBoxAboard', { count: aboard.length, hub: hubs })} /> : null}
        {notAllowed ? (
          <div data-end-not-allowed ref={asked} aria-live="polite">
            <Note tone="warn" icon="bag" title={t('driver.endAboard.title', { count: bags })} detail={server?.notAllowed ? server.said : t('driver.endAboard.notAllowed', { count: bags })} />
          </div>
        ) : bags > 0 ? (
          <div class="parts" data-end-aboard ref={asked} aria-live="polite">
            <Note tone={server ? 'warn' : 'info'} icon="bag" title={t('driver.endAboard.title', { count: bags })} detail={(!server?.endNow && server?.said) || t('driver.endAboard.why', { count: bags })} />
            <div class="chips">
              {LEFT_ABOARD_REASONS.map((r) => (
                <button key={r} type="button" class={'chip chip--tap' + (why === r ? ' chip--on' : '')} aria-pressed={why === r} onClick={() => setWhy(r)}>
                  {t(REASON_WORD[r])}
                </button>
              ))}
            </div>
            {why === 'other' ? (
              <div class="field" style="margin-top:12px">
                <label class="field__label" for="end-aboard-note">
                  {t('driver.endAboard.noteLabel')}
                </label>
                <input id="end-aboard-note" class="input" maxLength={200} autoComplete="off" value={words} placeholder={t('driver.endAboard.notePh')} onInput={(e) => setWords(e.currentTarget.value)} />
                <span class="hint">{t('driver.endAboard.noteHint')}</span>
              </div>
            ) : null}
            {askWhere ? (
              <div data-end-where style="margin-top:12px">
                <p class="field__label">{t('driver.endAboard.whereTitle', { count: bags })}</p>
                <div class="chips">
                  {KEPT_WHERE.map((w) => (
                    <button key={w} type="button" class={'chip chip--tap' + (where === w ? ' chip--on' : '')} aria-pressed={where === w} onClick={() => setWhere(w)}>
                      {t(WHERE_WORD[w])}
                    </button>
                  ))}
                </div>
                <span class="hint">{t('driver.endAboard.whereHint')}</span>
              </div>
            ) : null}
            {whyMissing ? <p class="hint">{t(askWhere && why && !where ? 'driver.endAboard.whereFirst' : 'driver.endAboard.pickFirst')}</p> : null}
          </div>
        ) : null}
        <div class="field">
          <label class="field__label" for="end-odo">
            {t('driver.home.odoEndLabel')}
          </label>
          <input id="end-odo" class="input input--mono" inputMode="numeric" autoComplete="off" value={odo} placeholder={t('driver.home.odoPh')} onInput={(e) => setOdo(e.currentTarget.value)} />
          <span class="hint">{t('driver.home.odoEndHint')}</span>
        </div>
        <Button
          chevron={false}
          busy={state.busy === 'end'}
          disabled={aboard.length > 0 || whyMissing || notAllowed}
          onClick={async () => {
            const given = bags > 0 && why ? { reason: why, ...(why === 'other' ? { note: words.trim() } : {}), ...(askWhere && where ? { keptWhere: where } : {}) } : undefined;
            // A kept end the server refused goes again as it was made, with the reason; else the shift ends now.
            const answer = keptLive && given ? await actions.endKept(keptLive.id, given, odometerOf(odo)) : given ? await actions.endShift(odometerOf(odo), given) : await actions.endShift(odometerOf(odo));
            // Refused for bags aboard (or words missing): the sheet stays, on the reasons, with the server's count.
            if (answer) {
              // The shift went on after the kept end: the next tap ends it now, with the count of bags the server found before.
              if (answer.endNow) {
                setEndNow(true);
                setServer((was) => ({ ...(was?.aboard ? { aboard: was.aboard, bags: was.bags } : {}), endNow: true, said: answer.said }));
                return;
              }
              setServer(answer);
              if (answer.needsWords) setWhy('other');
              return;
            }
            onClose();
            setOdo('');
            setWhy(null);
            setWhere(null);
            setWords('');
            setServer(null);
          }}
        >
          {t('driver.home.endConfirm')}
        </Button>
        <Button variant="link" icon="truck" onClick={onClose}>
          {t('driver.home.keepDriving')}
        </Button>
      </div>
    </Sheet>
  );
}

/** 2026-12-17 — why bags stay aboard, as the server takes it (LEFT_ABOARD_REASONS), in the order the driver reads them. */
export const LEFT_ABOARD_REASONS = ['several_days', 'breakdown', 'closed', 'other'] as const;
export type LeftAboardReason = (typeof LEFT_ABOARD_REASONS)[number];
/** The fewest letters "another reason" takes (the server's LEFT_ABOARD_WORDS_MIN). */
export const LEFT_ABOARD_WORDS_MIN = 3;
const REASON_WORD: Record<LeftAboardReason, MessageKey> = {
  several_days: 'driver.endAboard.reason.several_days',
  breakdown: 'driver.endAboard.reason.breakdown',
  closed: 'driver.endAboard.reason.closed',
  other: 'driver.endAboard.reason.other',
};

/** 2026-12-18 (L97) — where the bags are kept overnight, as the server takes it (country-checklist.ts KEPT_WHERE), in the order read. */
export const KEPT_WHERE = ['vehicle_guarded', 'vehicle_home', 'indoors', 'other'] as const;
export type KeptWhere = (typeof KEPT_WHERE)[number];
const WHERE_WORD: Record<KeptWhere, MessageKey> = {
  vehicle_guarded: 'driver.endAboard.where.vehicle_guarded',
  vehicle_home: 'driver.endAboard.where.vehicle_home',
  indoors: 'driver.endAboard.where.indoors',
  other: 'driver.endAboard.where.other',
};

/** The bags of parcels aboard this driver's vehicle now, as the app last read them: taken on (in transit) and not empty. */
export function bagsAboard(state: Pick<DriverState, 'claims'>): number {
  return (state.claims ?? []).filter((c) => c.kind === 'tote' && c.status === 'in_transit' && (c as { parcels?: number }).parcels !== 0).length;
}

/** The closed boxes with this driver now, read each time the sheet opens; none where it cannot be read (the server still asks). */
function useClosedBoxesAboard(sbg: SbgClient | null): DriverClosedBox[] {
  const api = useMemo(() => (sbg ? createDriverApi(sbg) : null), [sbg]);
  const [withMe, setWithMe] = useState<DriverClosedBox[]>([]);
  useEffect(() => {
    if (!api) return setWithMe([]);
    let live = true;
    void api.closedBoxes().then((r) => {
      if (live && !r.error) setWithMe(narrow<{ withMe?: DriverClosedBox[] }>(r.data)?.withMe ?? []);
    });
    return () => {
      live = false;
    };
  }, [api]);
  return withMe;
}
