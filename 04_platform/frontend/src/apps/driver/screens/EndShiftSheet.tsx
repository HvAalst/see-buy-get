import { useEffect, useMemo, useState } from 'preact/hooks';
import { createDriverApi, narrow, type SbgClient } from '../../../lib/sbg';
import { Button, Checklist, Note, Sheet } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { afterShiftLine, odometerOf } from '../logic';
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
 */
export function EndShiftSheet({ open, onClose, state, actions, sbg }: { open: boolean; onClose: () => void; state: DriverState; actions: DriverActions; sbg?: SbgClient | null }) {
  const t = useT();
  const [odo, setOdo] = useState('');
  const plate = state.vehicle?.plate ?? '';
  const aboard = useClosedBoxesAboard(open ? (sbg ?? null) : null);
  const hubs = [...new Set(aboard.map((b) => b.hubName))].join(', ');
  return (
    <Sheet open={open} onClose={onClose} title={t('driver.home.endSheetTitle')}>
      <div data-end-sheet>
        <p class="t-body">{t('driver.home.endBody', { plate })}</p>
        <Checklist items={[t('driver.home.end1'), afterShiftLine(state.session.hours, t)]} />
        {aboard.length ? <Note tone="warn" icon="box" title={t('driver.home.endBoxAboard', { count: aboard.length, hub: hubs })} /> : null}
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
          disabled={aboard.length > 0}
          onClick={() => {
            onClose();
            void actions.endShift(odometerOf(odo));
            setOdo('');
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
