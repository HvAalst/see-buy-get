import { useState } from 'preact/hooks';
import { useT } from '../i18n';
import { Button, Note, refusalSentence, Sheet } from '../ui';
import type { ScreenAnswer } from './ConnectScreenSheet';
import { flipTopic, TOPIC_WORDS, type ScreenTopic, type Through } from './notices';
import './connect.css';

/**
 * 2026-12-25 — WHAT ONE SCREEN SAYS THE MOMENT IT HAPPENS (the owner, of the television connected from the phone: "is it possible to
 * build a widget for (selected) messages/information to come through?" … "I like your ideas and you can build them for tv"): a tick
 * for each thing the party's bell can tell it — the list is the server's, and differs for a hub, a shop and a business — and one
 * for the sound. The words beside a tick are the very words the screen then says: it says THAT it happened, the app says what.
 */
export function ThroughFields({ offered, value, onChange }: { offered: readonly ScreenTopic[]; value: Through; onChange: (next: Through) => void }) {
  const t = useT();
  return (
    <fieldset class="through">
      <legend class="through__h">{t('screens.notices')}</legend>
      {offered.map((id) => (
        <label class="checkline" key={id}>
          <input type="checkbox" checked={value.topics.includes(id)} onChange={() => onChange({ ...value, topics: flipTopic(offered, value.topics, id) })} />
          <span>{t(TOPIC_WORDS[id])}</span>
        </label>
      ))}
      {value.topics.length ? null : (
        <p class="hint" role="status">
          {t('screens.through.none')}
        </p>
      )}
      <label class="checkline through__sound">
        <input type="checkbox" checked={value.sound} onChange={(e) => onChange({ ...value, sound: e.currentTarget.checked })} />
        <span>{t('screens.through.sound')}</span>
      </label>
      <p class="hint">{t('screens.through.soundHint')}</p>
    </fieldset>
  );
}

/** The sheet of one screen's ticks, in the Hub app and the Shop app; the Business app asks them in the sheet that changes a screen. */
export function ThroughSheet({ name, offered, topics, sound, save, onClose, onDone }: { name: string; offered: readonly ScreenTopic[]; topics: readonly ScreenTopic[]; sound: boolean; save: (next: Through) => ScreenAnswer; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const [value, setValue] = useState<Through>({ topics: [...topics], sound });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const send = async () => {
    setProblem(null);
    setBusy(true);
    const r = await save(value);
    setBusy(false);
    if (r.error) return setProblem(refusalSentence(r.error));
    onDone();
  };
  return (
    <Sheet open onClose={onClose} title={t('screens.through.title', { name })}>
      <p class="t-body">{t('screens.through.lede')}</p>
      <ThroughFields offered={offered} value={value} onChange={setValue} />
      {problem ? <Note tone="danger" icon="warning" title={problem} /> : null}
      <Button chevron={false} busy={busy} onClick={() => void send()}>
        {t('common.save')}
      </Button>
      <Button variant="link" icon="close" disabled={busy} onClick={onClose}>
        {t('common.cancel')}
      </Button>
    </Sheet>
  );
}
