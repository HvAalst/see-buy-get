import { Component, type ComponentChildren } from 'preact';
import { countFault } from '../faults';
import { useT } from '../i18n';
import { Button } from './Button';

/**
 * 2026-12-27 — A SCREEN THAT STOPPED SAYS SO (slice 5 of analytics.html). An error while a screen is drawn left it white, and nobody at it knew
 * whether to wait. Around every app (its main.tsx): the error is counted by its kind and place (shared/faults.ts), and in place of nothing stands
 * what happened, that what was sent is safe, and one button that opens the app again.
 *
 * THE BUTTON OPENS THE APP AT ITS START, not at the address it stopped at: where the address was the reason, it would only stop again.
 *
 * `byItself`: on a screen on a wall nobody presses anything. It opens again by itself after that many seconds.
 */
export class Safe extends Component<{ children: ComponentChildren; byItself?: number }, { stopped: boolean }> {
  override state = { stopped: false };

  override componentDidCatch(e: unknown): void {
    countFault(e);
    // For whoever opens the browser's own tools on it: the reason, which goes nowhere else.
    console.error(e);
    this.setState({ stopped: true });
    if (this.props.byItself) setTimeout(openAgain, this.props.byItself * 1000);
  }

  override render() {
    return this.state.stopped ? <Stopped /> : this.props.children;
  }
}

/** The app from its first screen: loaded again, and never at the address it stopped at. */
function openAgain(): void {
  const start = import.meta.env.BASE_URL || '/';
  try {
    globalThis.history?.replaceState(null, '', start);
  } catch {
    /* loaded again where it stands */
  }
  globalThis.location?.reload();
}

function Stopped() {
  const t = useT();
  return (
    <main class="stopped" role="alert">
      <h1 class="stopped__title">{t('stopped.title')}</h1>
      <p class="stopped__body">{t('stopped.body')}</p>
      <Button chevron={false} onClick={openAgain}>
        {t('stopped.again')}
      </Button>
    </main>
  );
}
