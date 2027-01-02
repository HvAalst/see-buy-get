import { useState } from 'preact/hooks';
import type { Result } from '../../../lib/sbg';
import { telOf } from '../../../shared/hubReach';
import { useT, type MessageKey } from '../../../shared/i18n';
import { platformOf } from '../../../shared/install';
import { Icon, refusalSentence } from '../../../shared/ui';
import { whatsAppOf } from '../moveSteps';

/*
 * WHEN ONE OF US CALLS SOMEBODY, the same two pieces in every step that asks for it: what to say, and the number that opens when it is pressed.
 * Made for moving an account (MoveSteps.tsx, 2027-01-02) and used for a new code to collect a parcel (CodeSteps.tsx).
 */

/**
 * WHAT TO SAY (the owner, 2027-01-02: "on the phone call we put instructions what to ask for and that a second member of staff will call and ask
 * a similar question"). The sentences themselves, in the order of the call. None gives the name of whoever calls, none says whether an answer
 * was right, and the one about a colleague is said whatever came out: a difference would tell somebody who is after the account how far they got.
 */
export function Say({ lines, end }: { lines: MessageKey[]; end?: boolean }) {
  const t = useT();
  return (
    <section class="twr-say" data-say={end ? 'end' : 'start'}>
      <p class="cfield__label">{t(end ? 'tower.mv.say.end' : 'tower.mv.say.title')}</p>
      <ol>
        {lines.map((k) => (
          <li key={k}>{t(k)}</li>
        ))}
      </ol>
    </section>
  );
}

/**
 * Call somebody: their number is opened when this is pressed, and that is noted. `video`: their card is to be seen, so WhatsApp stands beside the
 * call (the owner, 2027-01-02), where a video call is what most of them use. WhatsApp gets their number with it, which is said before it is pressed.
 */
export function CallIt({ mark, label, reach, onOpened, video }: { mark: string; label: MessageKey; /** Asks the server for the number: nothing where the console is not connected. */ reach: () => Promise<unknown> | undefined; onOpened?: () => void; video?: boolean }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const [dial, setDial] = useState<{ tel: string; chat: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ask = async () => {
    const asked = reach();
    if (!asked) return;
    setAsking(true);
    setError(null);
    const r = (await asked) as Result<{ phone?: string }>;
    setAsking(false);
    if (r.error) return setError(refusalSentence(r.error));
    if (!r.data?.phone) return setError(t('tower.st.call.none'));
    setDial({ tel: telOf(r.data.phone), chat: whatsAppOf(r.data.phone) });
    onOpened?.();
  };
  return (
    <div data-call={mark}>
      {dial ? (
        <div class="twr-before__act">
          <a class="cbtn cbtn--primary" href={dial.tel}>
            <Icon name="phone" size={16} />
            {t('tower.badgePhotos.callNow')}
          </a>
          {video ? (
            <a class="cbtn cbtn--ghost" href={dial.chat} target="_blank" rel="noopener noreferrer">
              <Icon name="camera" size={16} />
              {t('tower.mv.wa')}
            </a>
          ) : null}
        </div>
      ) : (
        <button type="button" class="cbtn cbtn--primary" disabled={asking} onClick={() => void ask()}>
          <Icon name="phone" size={16} />
          {t(label)}
        </button>
      )}
      <p class="chint">{t('tower.badgePhotos.callNowNote')}</p>
      {dial && platformOf() === 'other' ? <p class="chint">{t('tower.badgePhotos.callNowDesk')}</p> : null}
      {dial && video ? <p class="chint">{t('tower.mv.wa.ask')}</p> : null}
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
