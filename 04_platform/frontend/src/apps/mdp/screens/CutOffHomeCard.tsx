import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type SbgClient } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { Button, Card, Note } from '../../../shared/ui';
import { useLiveTick } from '../../../shared/useLiveTick';
import { CUTOFFS_LIVE } from '../hubLive';
import { stopName, stopsClosingSoon, type HubCutOffsView } from '../outOnTime';

/** How often Home reads the cut-offs again while it is open: the half hour before one is what it shows. */
const READ_AGAIN_MS = 5 * 60_000;

/**
 * 2026-12-08 — OUT ON TIME ON HOME (hub plan part 5, D9): a sort centre with no cut-off times is told so, plainly, with the way to
 * set them (its owner) — and in the half hour before a stop's cut-off, the hub is told to close the bags for it, one tap from its
 * bags. Nothing at all where neither is the case: Home keeps the work.
 */
export function CutOffHomeCard({ sbg, mdpId, staff, go }: { sbg: SbgClient | null; mdpId: string | undefined; staff: boolean; go: (screen: 'settings' | 'load') => void }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [view, setView] = useState<HubCutOffsView | null>(null);

  const load = useCallback(async () => {
    if (!api || !mdpId) return;
    const r = await api.cutOffs(mdpId);
    // Unread, nothing is said: the bell tells the half hour before a cut-off all the same.
    if (!r.error) setView(narrow<HubCutOffsView>(r.data));
  }, [api, mdpId]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), READ_AGAIN_MS);
    return () => window.clearInterval(timer);
  }, [load]);
  // 2026-12-09 — and at once when the hub's live view says its cut-off times changed (weakness A).
  const told = useLiveTick(CUTOFFS_LIVE);
  useEffect(() => {
    if (told) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [told]);

  if (!view) return null;
  const soon = stopsClosingSoon(view);
  if (!view.missing && !soon.length) return null;
  return (
    <Card title={t('mdp.cutOffs.title')} tone="soft">
      {view.missing ? <Note tone="warn" icon="clock" title={t('mdp.cutOffs.missingTitle')} detail={t(staff ? 'mdp.cutOffs.missingStaff' : 'mdp.cutOffs.missingBody')} /> : null}
      {view.missing && !staff ? (
        <div class="btnrow">
          <Button variant="link" icon="clock" full={false} onClick={() => go('settings')}>
            {t('mdp.cutOffs.set')}
          </Button>
        </div>
      ) : null}
      {soon.map((s) => (
        <Note key={s.nextStopId} tone="info" icon="clock" title={t('mdp.cutOffs.soonTitle', { stop: stopName(s), clock: s.next!.clock })} detail={t('mdp.cutOffs.soonBody', { bags: s.bags, parcels: s.parcels })} />
      ))}
      {soon.length ? (
        <div class="btnrow">
          <Button full={false} chevron={false} onClick={() => go('load')}>
            {t('mdp.cutOffs.toBags')}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}
