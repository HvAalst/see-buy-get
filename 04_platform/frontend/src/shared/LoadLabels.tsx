import { useEffect, useState } from 'preact/hooks';
import type { SbgClient, SbgError } from '../lib/sbg';
import { useT, type MessageKey } from './i18n';
import { DocumentButton, refusalSentence } from './ui';

/** How a load's packages are told apart: our label on each, the receiver's name written on each, or the sender's own labels. */
export type Marking = 'labels' | 'name' | 'own';

const HINT: Record<Marking, MessageKey> = { labels: 'loadLabels.onHint', name: 'loadLabels.nameHint', own: 'loadLabels.ownHint' };
const CARRIED: Record<Marking, MessageKey> = { labels: 'loadLabels.carried', name: 'loadLabels.carriedName', own: 'loadLabels.carriedOwn' };

/**
 * HOW THE PACKAGES OF A LOAD ARE TOLD APART (the owner, 2026-12-22: "create a label for this load … the driver gets confused which
 * parcel he has to give to whom"; 2026-12-24: "Common is to write the receiver name on the packages or more advanced that companies put
 * their packing list or even a label per pallet/cage/stack").
 *
 * The sender chooses one way beside the load's consignment note, until the goods are taken over: our label on each package, printed
 * from here; the receiver's name written on each, offered where the load names one; or the labels it puts on itself. The note says
 * which, and the driver is told what to look for. The same in the Send, Shop and Business apps; `look` draws it as the phone apps or
 * as the console.
 */
export function LoadLabels({ sbg, freightId, code, labelled, marking, receiver, open, look = 'app', onChanged }: { sbg: SbgClient | null; freightId: string; code: string; labelled?: boolean; marking?: Marking; receiver?: string; open?: boolean; look?: 'app' | 'console'; onChanged: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const kept: Marking | 'none' = marking ?? (labelled ? 'labels' : 'none');
  // Shown at once, as the sender chose it; the list read again afterwards says what the server kept.
  const [chosen, setChosen] = useState<Marking | 'none' | null>(null);
  useEffect(() => setChosen(null), [kept]);
  const shown = chosen ?? kept;
  if (!open && kept === 'none') return null;
  const hint = look === 'console' ? 'chint' : 'hint';
  const choose = async (next: Marking | 'none') => {
    if (!sbg || next === shown) return;
    setBusy(true);
    setProblem(null);
    setChosen(next);
    const r = await sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/labels', { params: { path: { id: freightId } }, body: next === 'none' ? { on: false } : { on: true, how: next } }));
    setBusy(false);
    if (r.error) {
      setChosen(null);
      return setProblem(refusalSentence(r.error as SbgError));
    }
    onChanged();
  };
  const ways: Array<[Marking | 'none', string]> = [
    ['labels', t('loadLabels.toggle')],
    ...(receiver ? [['name', t('loadLabels.name', { name: receiver })] as [Marking, string]] : []),
    ['own', t('loadLabels.own')],
    ['none', t('loadLabels.none')],
  ];
  return (
    <div>
      {open ? (
        <div role="radiogroup" aria-label={t('loadLabels.how')}>
          <p class={look === 'console' ? 'cfield__label' : 'field__label'}>{t('loadLabels.how')}</p>
          {ways.map(([way, words]) => (
            <label key={way} class={look === 'console' ? 'cfield--check' : 'checkline'}>
              <input type="radio" name={`labels-${freightId}`} checked={shown === way} disabled={busy || !sbg} onChange={() => void choose(way)} />
              <span>{words}</span>
            </label>
          ))}
          <p class={hint}>{t(shown === 'none' ? 'loadLabels.offHint' : HINT[shown])}</p>
        </div>
      ) : shown !== 'none' ? (
        <p class={hint}>{t(CARRIED[shown])}</p>
      ) : null}
      {shown === 'labels' && sbg ? (
        <div class={look === 'console' ? 'pkgs__acts' : 'linkcol'}>
          <DocumentButton
            look={look === 'console' ? 'console' : 'app'}
            label={t('loadLabels.print')}
            title={t('loadLabels.title', { code })}
            fetch={() => sbg.request((c) => c.GET('/v1/sbg/dispatch/freight/{id}/package-labels.html', { params: { path: { id: freightId } }, parseAs: 'text' }))}
          />
        </div>
      ) : null}
      {problem ? (
        <p class={hint} role="alert">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
