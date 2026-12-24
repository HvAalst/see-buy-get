import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useT } from '../i18n';
import { Button, Icon, Note, QrBlock } from '../ui';
import { LearnMoreSheet, lessMotion, type LearnStep } from './LearnMore';
import { tvAddress, tvCodeSaid } from './tvCode';
import './connect.css';

/*
 * 2026-12-24 — "LEARN MORE ABOUT SCREENS", the step-through of the Hub and the Business app (2026-12-09, the owner: "make the 'learn
 * more' informative and visual, preferably even interactive on how to pair a wallscreen"; the way round since 2026-12-24: the screen
 * shows the code, the phone scans it). Four steps, each drawn: the screen on the wall and the phone. In step 2 the reader taps "Open"
 * on the drawn screen and sees its square code; in step 3 "Scan the code" on the drawn phone, and the example board comes up — marked
 * "Example", calling no server, connecting nothing. The last step offers the real thing in one tap, or says why not.
 */

/** The example code the drawing shows: a code's shape, never a real one. */
export const EXAMPLE_CODE = 'K7M2P9QX';
/** What the drawn square code holds: nothing that opens or connects anything. */
const EXAMPLE_SQUARE = 'SeeBuyGet';
/** The pause between the scan and the example board, as it is in life; none where less motion is asked for. */
export const BOARD_AFTER_MS = 700;

type Shown = 'what' | 'screen' | 'phone' | 'board';

/** The example run in the drawing: the page opened on the screen, the code scanned, the board shown. Nothing leaves the page. */
function useExample() {
  const [open, setOpen] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [board, setBoard] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const scan = () => {
    setScanned(true);
    if (lessMotion()) return setBoard(true);
    timer.current = setTimeout(() => setBoard(true), BOARD_AFTER_MS);
  };
  return { open, scanned, board, openIt: () => setOpen(true), scan };
}
type Example = ReturnType<typeof useExample>;

/** The screen on the wall and, from step 3, the phone beside it. */
function Drawing({ step, example, name, boardSaid }: { step: Shown; example: Example; name: string; boardSaid: string }) {
  const t = useT();
  const onBoard = step === 'what' || step === 'board' || (step === 'phone' && example.board);
  const onCode = step === 'phone' || example.open;
  return (
    <div class="wallguide__stage">
      <div class="wallguide__wall" role="group" aria-label={t('screens.guide.drawScreen')}>
        {onBoard ? (
          <div class="wallguide__board">
            <span class="wallguide__label">{boardSaid}</span>
            <span class="wallguide__bar wallguide__bar--long" />
            <span class="wallguide__bar wallguide__bar--mid" />
            <span class="wallguide__bar wallguide__bar--short" />
            <span class="wallguide__small">{name}</span>
          </div>
        ) : onCode ? (
          <div class="wallguide__code2d">
            <QrBlock value={EXAMPLE_SQUARE} size={76} label={t('screens.learn.example')} />
            <span class="wallguide__code mono">{tvCodeSaid(EXAMPLE_CODE)}</span>
          </div>
        ) : (
          <div class="wallguide__form">
            <span class="wallguide__box mono">{tvAddress()}</span>
            <button type="button" class="wallguide__tap" onClick={example.openIt}>
              {t('screens.guide.open')}
            </button>
          </div>
        )}
      </div>
      {step === 'phone' || step === 'board' ? (
        <div class="wallguide__phone" role="group" aria-label={t('screens.guide.drawPhone')}>
          {step === 'board' ? (
            <span class="wallguide__row">
              <span>{name}</span>
              <span class="wallguide__small">{t('screens.remove')}</span>
            </span>
          ) : example.scanned ? (
            <>
              <span class="wallguide__code mono">{tvCodeSaid(EXAMPLE_CODE)}</span>
              <span class="wallguide__ok">
                <Icon name="check" size={16} /> {name}
              </span>
            </>
          ) : (
            <button type="button" class="wallguide__tap" onClick={example.scan}>
              {t('screens.connect.scan')}
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}

/**
 * `what` — what this app's board shows, in its own words; `boardSaid` the line the drawn board says; `boardMore` what else is true of
 * its board. `most` is the server's; `canConnect` false where no more may be connected, or this person may not: then `cannot` says why
 * in place of the way to connect.
 */
export function ScreenGuideSheet({ what, boardSaid, boardMore = [], most, canConnect, cannot, onClose, onConnectNow }: { what: readonly string[]; boardSaid: string; boardMore?: readonly string[]; most: number; canConnect: boolean; cannot: string; onClose: () => void; onConnectNow: () => void }) {
  const t = useT();
  const example = useExample();
  const name = t('screens.guide.sample');
  const exampleNote = t('screens.guide.example');
  const drawing = (step: Shown): ComponentChildren => <Drawing step={step} example={example} name={name} boardSaid={boardSaid} />;
  const steps: LearnStep[] = [
    {
      id: 'what',
      title: t('screens.whatItShows'),
      drawing: drawing('what'),
      body: (
        <ul class="learn__list">
          {[...what, t('screens.guide.nobody'), t('screens.guide.onlyBoard')].map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ),
    },
    {
      id: 'screen',
      title: t('screens.guide.screenTitle'),
      example: exampleNote,
      drawing: drawing('screen'),
      body: (
        <>
          <p class="t-body">{t('screens.guide.screenBody', { address: tvAddress() })}</p>
          <p class="hint">{t('screens.guide.screenTry', { open: t('screens.guide.open') })}</p>
        </>
      ),
    },
    {
      id: 'phone',
      title: t('screens.guide.phoneTitle'),
      example: exampleNote,
      drawing: drawing('phone'),
      body: (
        <>
          <p class="t-body">{t('screens.guide.phoneBody', { connect: t('screens.connect') })}</p>
          <p class="hint">{t('screens.guide.phoneTry', { scan: t('screens.connect.scan') })}</p>
        </>
      ),
    },
    {
      id: 'board',
      title: t('screens.guide.boardTitle'),
      drawing: drawing('board'),
      body: (
        <ul class="learn__list">
          {[t('screens.guide.boardBody'), t('screens.guide.boardOff', { remove: t('screens.remove') }), t('screens.guide.boardSleep'), t('screens.guide.boardMost', { most }), ...boardMore].map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ),
    },
  ];
  return (
    <LearnMoreSheet
      title={t('screens.guide.title')}
      steps={steps}
      onClose={onClose}
      final={
        canConnect ? (
          <Button chevron={false} onClick={onConnectNow}>
            {t('screens.guide.now')}
          </Button>
        ) : (
          <Note tone="info" icon="info" title={cannot} />
        )
      }
    />
  );
}
