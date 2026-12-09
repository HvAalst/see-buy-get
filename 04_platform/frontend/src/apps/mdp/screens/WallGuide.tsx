import { useEffect, useRef, useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { Button, Note } from '../../../shared/ui';
import { LearnMoreSheet, lessMotion, type LearnStep } from './LearnMore';

/*
 * 2026-12-09 — "LEARN MORE ABOUT WALL SCREENS" (the owner: "in place of the text I prefer a 'learn more about wall screens' and the
 * 'Pair a wall screen' button. make the 'learn more' informative and visual, preferably even interactive on how to pair a
 * wallscreen."). Four steps on the shared step-through (LearnMore.tsx), each drawn: the screen on the wall and the phone. In steps 2
 * and 3 the reader taps the drawn phone's button and sees an example code, then the drawn screen's button and sees the code typed
 * and an example board — marked "Example", calling no server, pairing nothing. With reduced motion asked for, no typing is shown:
 * the end at once. The last step offers "Pair a wall screen now" where pairing is allowed (it closes this and opens the real one in
 * one tap), otherwise the hub's own note that it is full.
 */

/** The example code the drawing shows: a code's shape, never a real one (eight letters and digits, as the server's). */
export const EXAMPLE_CODE = 'K7M2P9QX';
/** How fast the example code is typed on the drawn screen, a letter at a time; and the pause before the example board. */
export const TYPE_MS = 140;
export const BOARD_AFTER_MS = 450;

/** The example run in the drawing: the phone's code got, the letters typed on the wall, the board shown. Nothing leaves the page. */
function useExample() {
  const [got, setGot] = useState(false);
  const [typed, setTyped] = useState(0);
  const [paired, setPaired] = useState(false);
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  useEffect(() => () => timers.current.forEach((x) => clearTimeout(x)), []);
  const pairOnWall = () => {
    setGot(true);
    if (lessMotion()) {
      setTyped(EXAMPLE_CODE.length);
      setPaired(true);
      return;
    }
    for (let i = 1; i <= EXAMPLE_CODE.length; i += 1) timers.current.push(setTimeout(() => setTyped(i), i * TYPE_MS));
    timers.current.push(setTimeout(() => setPaired(true), EXAMPLE_CODE.length * TYPE_MS + BOARD_AFTER_MS));
  };
  return { got, typed, paired, getCode: () => setGot(true), pairOnWall };
}
type Example = ReturnType<typeof useExample>;
type Shown = 'what' | 'phone' | 'wall' | 'board';

/** The example board, drawn: how many wait to be sorted, a few bags as bars, which screen it is. No person, no parcel. */
function DrawnBoard({ name }: { name: string }) {
  const t = useT();
  return (
    <div class="wallguide__board">
      <span class="wallguide__label">{t('mdp.wall.toSort')}: 12</span>
      <span class="wallguide__bar wallguide__bar--long" />
      <span class="wallguide__bar wallguide__bar--mid" />
      <span class="wallguide__bar wallguide__bar--short" />
      <span class="wallguide__small">{t('mdp.wallScreen.named', { name })}</span>
    </div>
  );
}

/** The screen on the wall and, from step 2, the phone beside it. */
function Drawing({ step, example, name }: { step: Shown; example: Example; name: string }) {
  const t = useT();
  const wallBoard = step === 'what' || step === 'board' || (step === 'wall' && example.paired);
  return (
    <div class="wallguide__stage">
      <div class="wallguide__wall" role="group" aria-label={t('mdp.wallGuide.drawWall')}>
        {wallBoard ? (
          <DrawnBoard name={name} />
        ) : step === 'wall' ? (
          <div class="wallguide__form">
            <span class="wallguide__small">{t('mdp.wallScreen.codeLabel')}</span>
            <span class="wallguide__box mono" aria-live="polite">
              {EXAMPLE_CODE.slice(0, example.typed)}
            </span>
            <button type="button" class="wallguide__tap" onClick={example.pairOnWall} disabled={example.typed > 0}>
              {t('mdp.wallScreen.pair')}
            </button>
          </div>
        ) : (
          <div class="wallguide__blank" aria-hidden="true" />
        )}
      </div>
      {step !== 'what' ? (
        <div class="wallguide__phone" role="group" aria-label={t('mdp.wallGuide.drawPhone')}>
          <span class="wallguide__label">{t('mdp.wallScreens.title')}</span>
          {step === 'board' ? (
            <span class="wallguide__row">
              <span>{name}</span>
              <span class="wallguide__small">{t('mdp.wallScreens.remove')}</span>
            </span>
          ) : example.got ? (
            <>
              <span class="wallguide__code mono">{EXAMPLE_CODE}</span>
              <span class="wallguide__small">{name}</span>
            </>
          ) : (
            <button type="button" class="wallguide__tap" onClick={example.getCode} disabled={step !== 'phone'}>
              {t('mdp.wallScreens.getCode')}
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The wall screens' "Learn more". `most` is the hub's own most, as the server says it; `canPair` false where it is full (or over
 * its level's most): then the last step shows the note instead of the way to pair.
 */
export function WallGuideSheet({ most, canPair, fullNote, onClose, onPairNow }: { most: number; canPair: boolean; fullNote: string; onClose: () => void; onPairNow: () => void }) {
  const t = useT();
  const example = useExample();
  const name = t('mdp.wallGuide.sampleName');
  const exampleNote = t('mdp.wallGuide.exampleNote');
  const steps: LearnStep[] = [
    {
      id: 'what',
      title: t('mdp.wallGuide.whatTitle'),
      drawing: <Drawing step="what" example={example} name={name} />,
      body: (
        <ul class="learn__list">
          <li>{t('mdp.wallGuide.whatBody')}</li>
          <li>{t('mdp.wallGuide.whatNobody')}</li>
          <li>{t('mdp.wallGuide.whatNothingElse')}</li>
        </ul>
      ),
    },
    {
      id: 'phone',
      title: t('mdp.wallGuide.phoneTitle'),
      example: exampleNote,
      drawing: <Drawing step="phone" example={example} name={name} />,
      body: (
        <>
          <p class="t-body">{t('mdp.wallGuide.phoneBody', { pair: t('mdp.wallScreens.pair'), getCode: t('mdp.wallScreens.getCode') })}</p>
          <p class="hint">{t('mdp.wallGuide.phoneTry', { getCode: t('mdp.wallScreens.getCode') })}</p>
        </>
      ),
    },
    {
      id: 'wall',
      title: t('mdp.wallGuide.wallTitle'),
      example: exampleNote,
      drawing: <Drawing step="wall" example={example} name={name} />,
      body: (
        <>
          <p class="t-body">{t('mdp.wallGuide.wallBody', { offer: t('mdp.wallScreen.offer') })}</p>
          <p class="hint">{t('mdp.wallGuide.wallTry', { pair: t('mdp.wallScreen.pair') })}</p>
        </>
      ),
    },
    {
      id: 'board',
      title: t('mdp.wallGuide.boardTitle'),
      drawing: <Drawing step="board" example={example} name={name} />,
      body: (
        <ul class="learn__list">
          <li>{t('mdp.wallGuide.boardBody')}</li>
          <li>{t('mdp.wallGuide.boardOff', { remove: t('mdp.wallScreens.remove') })}</li>
          <li>{t('mdp.wallGuide.boardMost', { most })}</li>
          <li>{t('mdp.wallGuide.boardUpdate')}</li>
        </ul>
      ),
    },
  ];
  return (
    <LearnMoreSheet
      title={t('mdp.wallGuide.title')}
      steps={steps}
      onClose={onClose}
      final={
        canPair ? (
          <Button chevron={false} onClick={onPairNow}>
            {t('mdp.wallGuide.pairNow')}
          </Button>
        ) : (
          <Note tone="info" icon="info" title={fullNote} />
        )
      }
    />
  );
}
