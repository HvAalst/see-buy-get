import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createAgentApi, narrow, type components, type SbgClient, type SbgError } from '../../../lib/sbg';
import { formatDate, useT } from '../../../shared/i18n';
import { Button, ErrorNote, Note } from '../../../shared/ui';

type HandOver = components['schemas']['CounterHandOverView'];
type HandOvers = components['schemas']['CounterHandOversView'];

const whenOf = (iso: string) => formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' });

/**
 * 2026-12-13 — THE SHOP'S HAND-OVER SHEETS (the counter reviewed by common practice, round C, item 8): each hand-over of loose
 * parcels to a driver in the last week, and what the driver said on their phone — all with them, not yet, or the ones that are
 * not. A short one asks the shop's answer, kept beside the driver's (both sides heard): one tap for what is most often so, words
 * only for something else. Opened from the shop's notice (`?go=handovers`) under Records.
 */
export function HandOversView({ sbg, did }: { sbg: SbgClient; did: string }) {
  const t = useT();
  const api = useMemo(() => createAgentApi(sbg), [sbg]);
  const [items, setItems] = useState<HandOver[] | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [other, setOther] = useState<string | null>(null);
  const [words, setWords] = useState('');

  const load = useCallback(async () => {
    const r = await api.handOvers(did);
    if (r.error) return setError(r.error);
    setError(null);
    setItems(narrow<HandOvers>(r.data).items);
  }, [api, did]);

  useEffect(() => {
    void load();
  }, [load]);

  const answer = async (id: string, text: string) => {
    if (!text.trim()) return;
    setBusy(id);
    const r = await api.answerHandOver(did, id, text.trim());
    setBusy(null);
    if (r.error) return setError(r.error);
    const done = narrow<HandOver>(r.data);
    setItems((xs) => (xs ?? []).map((o) => (o.manifestId === id ? done : o)));
    setOther(null);
    setWords('');
  };

  return (
    <section class="card">
      <p class="hint">{t('agent.handovers.lede')}</p>
      {error ? <ErrorNote error={error} onRetry={() => void load()} /> : null}
      {items && !items.length ? <p class="t-body">{t('agent.handovers.none')}</p> : null}
      {(items ?? []).map((o) => (
        <div key={o.manifestId} class="card">
          <p class="t-body">
            <b>{o.driverName ?? o.driverBadgeId}</b>
          </p>
          <p class="hint">{`${whenOf(o.at)} · ${t('agent.handovers.count', { n: o.parcels.length })}`}</p>
          {!o.driverDid ? (
            <p class="hint">{t('agent.handovers.bus')}</p>
          ) : !o.answeredAt ? (
            <p class="hint">{t('agent.handovers.waiting')}</p>
          ) : !o.missing?.length ? (
            <Note tone="ok" icon="check" title={t('agent.handovers.allWith', { when: whenOf(o.answeredAt) })} />
          ) : (
            <>
              <Note tone="warn" icon="warning" title={t('agent.handovers.missing', { when: whenOf(o.answeredAt) })} detail={o.missing.join(', ')} />
              {o.shopAnswer ? (
                <p class="t-body">{t('agent.handovers.answered', { when: whenOf(o.shopAnswer.at), text: o.shopAnswer.text })}</p>
              ) : other === o.manifestId ? (
                <>
                  <div class="field">
                    <label class="field__label" for={`handover-words-${o.manifestId}`}>
                      {t('agent.handovers.otherWords')}
                    </label>
                    <input id={`handover-words-${o.manifestId}`} class="input" maxLength={300} value={words} onInput={(e) => setWords(e.currentTarget.value)} />
                  </div>
                  <Button chevron={false} busy={busy === o.manifestId} disabled={!words.trim()} onClick={() => void answer(o.manifestId, words)}>
                    {t('agent.handovers.send')}
                  </Button>
                </>
              ) : (
                <>
                  <p class="t-body">{t('agent.handovers.answerAsk')}</p>
                  <Button chevron={false} busy={busy === o.manifestId} onClick={() => void answer(o.manifestId, t('agent.handovers.onShelf'))}>
                    {t('agent.handovers.onShelf')}
                  </Button>
                  <Button variant="outline" chevron={false} busy={busy === o.manifestId} onClick={() => void answer(o.manifestId, t('agent.handovers.handed'))}>
                    {t('agent.handovers.handed')}
                  </Button>
                  <Button variant="link" icon="chat" onClick={() => (setOther(o.manifestId), setWords(''))}>
                    {t('agent.handovers.other')}
                  </Button>
                </>
              )}
            </>
          )}
        </div>
      ))}
    </section>
  );
}
