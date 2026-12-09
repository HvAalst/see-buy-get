import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type SbgClient, type SbgError } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { Button, Card, ErrorNote, Listing } from '../../../shared/ui';
import { useLiveTick } from '../../../shared/useLiveTick';
import { ATTENTION_LIVE } from '../hubLive';
import { attentionHints, attentionKey, attentionLine, attentionSince, type HubAttentionRow, type HubAttentionView } from '../attention';
import type { MdpActions, Screen } from '../useMdpApp';

/** What the list's acts reach in the app: the screen a row opens, and the acts already there. */
export type AttentionActions = Pick<MdpActions, 'moveDone' | 'printNewLabel' | 'pickSortId' | 'pickLoadCode'> & { go: (screen: Screen) => void };

/** How often Home reads the list again while it is open. */
const READ_AGAIN_MS = 5 * 60_000;

/** The hub's list, read; null until read, and where the server said nothing. */
function useAttention(sbg: SbgClient | null, mdpId: string | undefined, every?: number) {
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [view, setView] = useState<HubAttentionView | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const load = useCallback(async () => {
    if (!api || !mdpId) return;
    const r = await api.attention(mdpId);
    if (r.error) return setError(r.error);
    setError(null);
    setView(narrow<HubAttentionView>(r.data));
  }, [api, mdpId]);
  useEffect(() => {
    void load();
    if (!every) return;
    const timer = window.setInterval(() => void load(), every);
    return () => window.clearInterval(timer);
  }, [load, every]);
  // 2026-12-09 — and at once when the hub's live view says its list changed: a bag closed, a sort, a check-in (weakness A).
  const told = useLiveTick(ATTENTION_LIVE);
  useEffect(() => {
    if (told) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [told]);
  return { api, view, setView, error, setError, load };
}

/**
 * 2026-12-08 — NEEDS ATTENTION ON HOME (hub plan part 6): how many things wait for the floor, one tap from the list. For a standard
 * hub and a sort centre; a small hub sees nothing new (the server says its list is off).
 */
export function AttentionHomeCard({ sbg, mdpId, go }: { sbg: SbgClient | null; mdpId: string | undefined; go: (screen: Screen) => void }) {
  const t = useT();
  const { view } = useAttention(sbg, mdpId, READ_AGAIN_MS);
  if (!view?.on) return null;
  return (
    <Card title={t('mdp.attention.homeTitle', { count: view.count })} tone="soft">
      <p class="hint">{view.count ? t('mdp.attention.homeLede', { count: view.count }) : t('mdp.attention.none')}</p>
      {view.count ? (
        <div class="btnrow">
          <Button full={false} chevron={false} onClick={() => go('attention')}>
            {t('mdp.attention.open')}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

/**
 * 2026-12-08 — THE LIST (hub plan part 6): each thing at this hub that waits for something done — what it is, since when, and the act
 * that clears it, one tap to where it is done. A held parcel or bag is kept apart: SeeBuyGet operations release it, not this list.
 */
export function AttentionScreen({ sbg, mdpId, actions }: { sbg: SbgClient | null; mdpId: string | undefined; actions: AttentionActions }) {
  const t = useT();
  const { api, view, setView, error, setError, load } = useAttention(sbg, mdpId);
  const [busy, setBusy] = useState<string | null>(null);

  const seen = async (r: HubAttentionRow) => {
    if (!api || !mdpId || !r.checkInId || !r.parcelId) return;
    setBusy(attentionKey(r));
    const res = await api.attentionSeen(mdpId, r.checkInId, r.parcelId);
    setBusy(null);
    if (res.error) return setError(res.error);
    setError(null);
    setView(narrow<HubAttentionView>(res.data));
  };
  /** A row done here, taken off at once; the server's list says so on its next read. */
  const drop = (r: HubAttentionRow) => setView((v) => (v ? { ...v, count: Math.max(0, v.count - 1), items: v.items.filter((x) => attentionKey(x) !== attentionKey(r)) } : v));

  const act = (r: HubAttentionRow) => {
    switch (r.act) {
      case 'done':
        return r.move ? (
          <Button variant="outline" full={false} chevron={false} onClick={() => (actions.moveDone(r.move!.moveId), drop(r))}>
            {t('mdp.kept.done')}
          </Button>
        ) : null;
      case 'print':
        return r.parcelId ? (
          <Button variant="outline" full={false} chevron={false} onClick={() => void actions.printNewLabel(r.parcelId!)}>
            {t('mdp.relabel.print')}
          </Button>
        ) : null;
      case 'seen':
        return (
          <Button variant="outline" full={false} chevron={false} busy={busy === attentionKey(r)} onClick={() => void seen(r)}>
            {t('mdp.attention.seen')}
          </Button>
        );
      case 'sort':
        return r.parcelId ? (
          <Button variant="outline" full={false} chevron={false} onClick={() => (actions.pickSortId(r.parcelId!), actions.go('sort'))}>
            {t('mdp.attention.sortIt')}
          </Button>
        ) : null;
      case 'load':
        return (
          <Button variant="outline" full={false} chevron={false} onClick={() => (r.bag ? actions.pickLoadCode(r.bag) : undefined, actions.go('load'))}>
            {t('mdp.attention.toBags')}
          </Button>
        );
      // 2026-12-09 (the owner's answer H5) — a return load a driver has taken, and a parcel for abroad: both handed over on the Sort
      // screen (the hand-over card, the abroad card), where the driver's pass or the carrier's reference is asked.
      case 'hand':
        return (
          <Button variant="outline" full={false} chevron={false} onClick={() => actions.go('sort')}>
            {t('mdp.handover.hand')}
          </Button>
        );
      case 'carrier':
        return (
          <Button variant="outline" full={false} chevron={false} onClick={() => actions.go('sort')}>
            {t('mdp.attention.toCarrier')}
          </Button>
        );
      default:
        // Kept apart (operations release it), waiting for room (it goes on by itself) or for a driver to take a return load (the
        // line says who acts): nothing to tap.
        return null;
    }
  };

  return (
    <div class="scr">
      <h1 class="scr__title">{t('mdp.attention.title')}</h1>
      <p class="scr__lede">{t('mdp.attention.lede')}</p>
      {error ? <ErrorNote error={error} onRetry={() => void load()} /> : null}
      {view && !view.on ? (
        <Card>
          <p class="hint">{t('mdp.attention.off')}</p>
        </Card>
      ) : view ? (
        <Card>
          {view.items.length ? (
            <Listing rows={view.items} words={(r) => [r.parcelId ?? '', r.bag ?? '', r.oldId ?? '', r.load ?? '', attentionLine(r, t)]}>
              {(shown) => (
                <ul class="moves">
                  {shown.map((r) => (
                    <li key={attentionKey(r)} class="moves__row">
                      <span class="moves__body">
                        <span class="moves__what">{attentionLine(r, t)}</span>
                        <span class="hint">{attentionSince(r, t)}</span>
                        {attentionHints(r, t).map((line) => (
                          <span key={line} class="hint">
                            {line}
                          </span>
                        ))}
                      </span>
                      {act(r)}
                    </li>
                  ))}
                </ul>
              )}
            </Listing>
          ) : (
            <p class="hint">{t('mdp.attention.none')}</p>
          )}
          {view.cut ? <p class="hint">{t('mdp.attention.cut', { count: view.items.length, all: view.count })}</p> : null}
        </Card>
      ) : null}
    </div>
  );
}
