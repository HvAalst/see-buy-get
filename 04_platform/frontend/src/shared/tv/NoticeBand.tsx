import { useEffect, useRef, useState } from 'preact/hooks';
import { beep, primeAudio } from '../feedback';
import { useT } from '../i18n';
import { Icon } from '../ui';
import { nextTurn, noteNotices, noticesNow, TOPIC_WORDS, type NoticeSeen, type ScreenNotice } from './notices';
import './notice-band.css';

/**
 * 2026-12-25 — WHAT COMES THROUGH ON A SCREEN, DRAWN (notices.ts), the same on a hub's wall, a business's board and a shop's: a line
 * the screen has not seen is said large across the lower part of the board for half a minute — with one short sound, where the
 * screen's sound is on — and is then a small line with its hour, until the server lets it go.
 *
 * A topic's line says the topic and "See the app": what it is about stays on the phone, since whoever is in the room reads the
 * screen. A line somebody chose to show says its own words. Each line carries a bell and its words, never a look alone.
 *
 * `ahead` is how far the server's clock is ahead of this screen's (a television's own is often wrong): a line's hour is the server's.
 * A browser plays no sound before something on the page was pressed, so the first press of the remote makes the sound ready; a
 * screen nobody pressed anything on shows the line and stays silent.
 */
export function NoticeBand({ notices, sound, ahead = 0, timeOf }: { notices: readonly ScreenNotice[] | undefined; sound: boolean; ahead?: number; timeOf: (iso: string) => string }) {
  const t = useT();
  const seen = useRef(new Map<string, NoticeSeen>());
  const toRing = useRef(0);
  const [, turn] = useState(0);
  const lines = notices ?? [];
  const now = Date.now() + ahead;
  // Noted as it is drawn, so a new line is large on the very drawing that brings it; noting twice notes once.
  toRing.current += noteNotices(seen.current, lines, now).length;
  const ids = lines.map((n) => n.id).join('|');

  useEffect(() => {
    if (!toRing.current) return;
    toRing.current = 0;
    if (sound) beep('ok');
  }, [ids, sound]);

  // A large line turns small by itself, whenever the board is next read or not.
  useEffect(() => {
    const left = nextTurn(seen.current, lines, Date.now() + ahead);
    if (left === null) return;
    const timer = window.setTimeout(() => turn((n) => n + 1), left + 50);
    return () => window.clearTimeout(timer);
  });

  useEffect(() => {
    const ready = () => primeAudio();
    window.addEventListener('pointerdown', ready);
    window.addEventListener('keydown', ready);
    return () => {
      window.removeEventListener('pointerdown', ready);
      window.removeEventListener('keydown', ready);
    };
  }, []);

  if (!lines.length) return null;
  const { large, listed } = noticesNow(seen.current, lines, now);
  const say = (n: ScreenNotice) => n.words ?? (n.topic ? t(TOPIC_WORDS[n.topic]) : '');
  return (
    <section class="tvnote" aria-label={t('screens.notices')} data-screen-notices>
      {large.map((n) => (
        <p class="tvnote__large" key={n.id} role="status" data-notice-large={n.id}>
          <Icon name="bell" size={40} />
          <span class="tvnote__words">{say(n)}</span>
          {n.count > 1 ? <span class="tvnote__count">{`× ${n.count}`}</span> : null}
          {n.topic ? <span class="tvnote__sub">{t('screens.notice.seeApp')}</span> : null}
        </p>
      ))}
      {listed.length ? (
        <ul class="tvnote__list">
          {listed.map((n) => (
            <li class="tvnote__item" key={n.id} data-notice={n.id}>
              <Icon name="bell" size={20} />
              <span class="tvnote__time">{timeOf(n.at)}</span>
              <span class="tvnote__words">{say(n)}</span>
              {n.count > 1 ? <span class="tvnote__count">{`× ${n.count}`}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
