import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createDriverApi, narrow, type SbgClient } from '../../../lib/sbg';
import { Button, Checklist, Note, Sheet } from '../../../shared/ui';
import { useT, type MessageKey } from '../../../shared/i18n';
import { afterShiftLine, odometerOf, type EndShiftAnswer } from '../logic';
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
 */
export function EndShiftSheet({ open, onClose, state, actions, sbg }: { open: boolean; onClose: () => void; state: DriverState; actions: DriverActions; sbg?: SbgClient | null }) {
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
  // Closed: what the server last said goes with it.
  useEffect(() => {
    if (!open) setServer(null);
  }, [open]);
  // Turned to the reasons by the server: brought into view, where the driver's thumb is not.
  useEffect(() => {
    if (server) asked.current?.scrollIntoView?.({ block: 'nearest' });
  }, [server]);
  const whyMissing = bags > 0 && (!why || (why === 'other' && words.trim().length < LEFT_ABOARD_WORDS_MIN));
  return (
    <Sheet open={open} onClose={onClose} title={t('driver.home.endSheetTitle')}>
      <div data-end-sheet>
        <p class="t-body">{t('driver.home.endBody', { plate })}</p>
        <Checklist items={[t('driver.home.end1'), afterShiftLine(state.session.hours, t)]} />
        {aboard.length ? <Note tone="warn" icon="box" title={t('driver.home.endBoxAboard', { count: aboard.length, hub: hubs })} /> : null}
        {bags > 0 ? (
          <div data-end-aboard ref={asked} aria-live="polite">
            <Note tone={server ? 'warn' : 'info'} icon="bag" title={t('driver.endAboard.title', { count: bags })} detail={server?.said || t('driver.endAboard.why', { count: bags })} />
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
            {whyMissing ? <p class="hint">{t('driver.endAboard.pickFirst')}</p> : null}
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
          disabled={aboard.length > 0 || whyMissing}
          onClick={async () => {
            const answer = bags > 0 && why ? await actions.endShift(odometerOf(odo), { reason: why, ...(why === 'other' ? { note: words.trim() } : {}) }) : await actions.endShift(odometerOf(odo));
            // Refused for bags aboard (or words missing): the sheet stays, on the reasons, with the server's count.
            if (answer) {
              setServer(answer);
              if (answer.needsWords) setWhy('other');
              return;
            }
            onClose();
            setOdo('');
            setWhy(null);
            setWords('');
            setServer(null);
          }}
        >
          {t('driver.home.endConfirm')}
        </Button>
        <Button variant="link" onClick={onClose}>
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
