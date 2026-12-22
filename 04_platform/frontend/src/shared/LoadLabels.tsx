import { useEffect, useState } from 'preact/hooks';
import type { SbgClient, SbgError } from '../lib/sbg';
import { useT } from './i18n';
import { DocumentButton, refusalSentence } from './ui';

/**
 * 2026-12-22 — OUR LABEL ON EACH PACKAGE OF A LOAD (the owner: "I would like to toggle; create a label for this load. Now a load
 * only has an CMR, but if it travels as a small package … and the driver gets confused which parcel he has to give to whom, the
 * sender may want to include a label as well").
 *
 * The sender switches it on beside the load's consignment note, until the goods are taken over; then it prints one label a
 * package (who it is from, who it is for, the load's code), the note names the labels, and the driver is told to match them.
 * The same in the Send, Shop and Business apps; `look` draws it as the phone apps or as the console.
 */
export function LoadLabels({ sbg, freightId, code, labelled, open, look = 'app', onChanged }: { sbg: SbgClient | null; freightId: string; code: string; labelled?: boolean; open?: boolean; look?: 'app' | 'console'; onChanged: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Shown at once, as the sender ticked it; the list read again afterwards says what the server kept.
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => setOn(null), [labelled]);
  const shown = on ?? Boolean(labelled);
  if (!open && !labelled) return null;
  const turn = async (next: boolean) => {
    if (!sbg) return;
    setBusy(true);
    setProblem(null);
    setOn(next);
    const r = await sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/labels', { params: { path: { id: freightId } }, body: { on: next } }));
    setBusy(false);
    if (r.error) {
      setOn(null);
      return setProblem(refusalSentence(r.error as SbgError));
    }
    onChanged();
  };
  const print = shown && sbg ? (
    <DocumentButton
      look={look === 'console' ? 'console' : 'app'}
      label={t('loadLabels.print')}
      title={t('loadLabels.title', { code })}
      fetch={() => sbg.request((c) => c.GET('/v1/sbg/dispatch/freight/{id}/package-labels.html', { params: { path: { id: freightId } }, parseAs: 'text' }))}
    />
  ) : null;
  return (
    <div>
      {open ? (
        <label class={look === 'console' ? 'cfield--check' : 'checkline'}>
          <input type="checkbox" checked={shown} disabled={busy || !sbg} onChange={(e) => void turn(e.currentTarget.checked)} />
          <span>{t('loadLabels.toggle')}</span>
        </label>
      ) : (
        <p class={look === 'console' ? 'chint' : 'hint'}>{t('loadLabels.carried')}</p>
      )}
      {open ? <p class={look === 'console' ? 'chint' : 'hint'}>{t(shown ? 'loadLabels.onHint' : 'loadLabels.offHint')}</p> : null}
      {print}
      {problem ? (
        <p class={look === 'console' ? 'chint' : 'hint'} role="alert">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
