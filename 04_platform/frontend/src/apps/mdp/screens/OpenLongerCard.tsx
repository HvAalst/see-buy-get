import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type SbgClient, type SbgError } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { OpenLonger, type Longer } from '../../../shared/OpenLonger';
import { Card, RefusalNote } from '../../../shared/ui';

/** How often Home reads the hub's hours again while it is open: the later times on offer pass one by one. */
const READ_AGAIN_MS = 5 * 60_000;

/** What this card reads of the hub's entry (GET mdps/:id/contact): whether it is open now, and what can be said about today's close. */
interface HoursToday {
  openNow?: { open: boolean; until?: string };
  longer?: Longer;
}

/**
 * 2026-12-24 — OPEN LONGER TODAY, ON THE HUB'S HOME (the owner: "since a hub can be hectic, it should be very easy to keep the hub a
 * bit longer open"). One line says until when the hub is open today — a live fact, for everybody on the floor — and under it the one
 * link that moves today's closing time later: two taps, nothing typed. The link is its owner's and a supervisor's (`mayMove`); a
 * clerk reads the line. Nothing at all on a day the hub keeps no hours, or once it has closed and no later time is left.
 */
export function OpenLongerCard({ sbg, mdpId, mayMove }: { sbg: SbgClient | null; mdpId: string | undefined; mayMove: boolean }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [view, setView] = useState<HoursToday | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<SbgError | null>(null);

  const load = useCallback(async () => {
    if (!api || !mdpId) return;
    const r = await api.contact(mdpId);
    // Unread, nothing is said: the hub's hours are on its settings all the same.
    if (!r.error) setView(narrow<HoursToday>(r.data));
  }, [api, mdpId]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), READ_AGAIN_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const choose = async (minutes: number) => {
    if (!api || !mdpId) return;
    setBusy(true);
    setRefused(null);
    const r = await api.openLonger(mdpId, minutes as 0 | 30 | 60 | 120);
    setBusy(false);
    if (r.error) {
      setRefused(r.error);
      void load();
      return;
    }
    setView(narrow<HoursToday>(r.data));
  };

  const longer = view?.longer;
  const until = longer?.until ?? longer?.usual ?? (view?.openNow?.open ? view.openNow.until : undefined);
  if (!until) return null;
  return (
    <Card>
      <p class="t-body" role="status">
        {longer?.until ? t('agent.longer.now', { until }) : t('agent.longer.today', { until })}
      </p>
      {refused ? <RefusalNote error={refused} /> : null}
      {mayMove && longer ? (
        <div class="btnrow">
          <OpenLonger longer={longer} busy={busy} onChoose={(minutes) => void choose(minutes)} />
        </div>
      ) : null}
    </Card>
  );
}
