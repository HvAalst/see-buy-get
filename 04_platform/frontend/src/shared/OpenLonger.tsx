import { useState } from 'preact/hooks';
import { Button, Note, Sheet } from './ui';
import { useT, type Translate } from './i18n';

/**
 * 2026-12-24 — OPEN LONGER TODAY (the owner: "since a hub can be hectic, it should be very easy to keep the hub a bit longer open …
 * Same extra time for a shop in fact"; backend open-longer.ts). Today's closing time moves later by a fixed step, in one tap, and
 * ends by itself: tomorrow the week's hours count again. The same link and sheet in the Shop app and the Hub app, so the same words
 * (kept with the counter's, en.counter.ts).
 *
 * What the server says can be said about today's close: the usual time, what was said (`until`), and the later times still on offer.
 * Absent where nothing can move — the place is closed today, its country turned this off, or every later time has passed.
 */
export interface Longer {
  day: string;
  usual: string;
  until?: string;
  choices: Array<{ minutes: number; until: string }>;
}

/** "Open longer today: until 19:00" — or nothing where it closes at its usual time. */
export function longerLine(longer: Longer | null | undefined, t: Translate): string | undefined {
  return longer?.until ? t('agent.longer.now', { until: longer.until }) : undefined;
}

/** The words of one step: until when, and how much longer that is. */
function stepWords(choice: { minutes: number; until: string }, t: Translate): string {
  if (choice.minutes === 30) return t('agent.longer.by30', { until: choice.until });
  if (choice.minutes === 60) return t('agent.longer.by60', { until: choice.until });
  return t('agent.longer.by120', { until: choice.until });
}

/**
 * THE WAY IN AND THE SHEET. A link where the place says open or closed, as "Close for now" is; tapped, each later time is one tap
 * more. The time that is set carries a tick and cannot be tapped again; "the usual time" is offered only while a later one is set.
 * Nothing is typed, and nothing at all is drawn where nothing can move.
 */
export function OpenLonger({ longer, busy, onChoose }: { longer: Longer | null | undefined; busy?: boolean; onChoose: (minutes: number) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!longer) return null;
  const choose = (minutes: number) => {
    setOpen(false);
    onChoose(minutes);
  };
  return (
    <>
      <Button variant="link" icon="clock" full={false} busy={busy} onClick={() => setOpen(true)}>
        {longer.until ? t('agent.longer.change') : t('agent.longer.open')}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('agent.longer.open')}>
        {longer.until ? <Note tone="ok" icon="check" title={t('agent.longer.now', { until: longer.until })} /> : null}
        <p class="t-body">{t('agent.longer.lede', { usual: longer.usual })}</p>
        {longer.choices.map((c) => {
          const set = c.until === longer.until;
          return (
            <Button key={c.minutes} variant="outline" chevron={false} icon={set ? 'check' : 'clock'} disabled={busy || set} onClick={() => choose(c.minutes)}>
              {stepWords(c, t)}
            </Button>
          );
        })}
        {longer.until ? (
          <Button variant="link" icon="close" disabled={busy} onClick={() => choose(0)}>
            {t('agent.longer.usual', { usual: longer.usual })}
          </Button>
        ) : null}
        <p class="hint">{t('agent.longer.seen')}</p>
      </Sheet>
    </>
  );
}
