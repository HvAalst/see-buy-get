import { useState } from 'preact/hooks';
import { Button, Checklist, Sheet } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { afterShiftLine, odometerOf } from '../logic';
import type { DriverActions, DriverState } from '../useDriverApp';

/**
 * 2026-12-02 — "END YOUR SHIFT?", OPENED FROM ANY SCREEN (the owner: "in the header I have a status; in green 'On shift'.
 * I suggest, click it and it opens the 'End your shift?' slide up sheet. this besides the 'End my shift' link").
 *
 * The sheet used to live on the vehicle's screen alone, behind a link at the bottom of a list. The status in the bar is
 * what a driver looks at to know they are on shift, so it is where ending it is looked for — on every screen. It is the
 * frame's, and the link on the vehicle's sheet opens the same one. Still a question answered by a button: nothing ends
 * on the tap that opens it.
 */
export function EndShiftSheet({ open, onClose, state, actions }: { open: boolean; onClose: () => void; state: DriverState; actions: DriverActions }) {
  const t = useT();
  const [odo, setOdo] = useState('');
  const plate = state.vehicle?.plate ?? '';
  return (
    <Sheet open={open} onClose={onClose} title={t('driver.home.endSheetTitle')}>
      <div data-end-sheet>
        <p class="t-body">{t('driver.home.endBody', { plate })}</p>
        <Checklist items={[t('driver.home.end1'), afterShiftLine(state.session.hours, t)]} />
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
