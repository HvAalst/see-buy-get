import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createMdpApi, narrow, type components, type SbgClient } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { Note } from '../../../shared/ui';
import { useLiveTick } from '../../../shared/useLiveTick';
import { HUB_LIVE_SLOW_MS, LEVEL_LIVE } from '../hubLive';
import { unsortedAt } from '../logic';
import type { MdpState } from '../useMdpApp';
import { BOARD_TICK_MS, DESK_MIN_PX, DESK_READ_MS } from '../wall';
import { ComingCard } from './ComingCard';
import { FloorBoard, noSignalNow, readLine, useBoardReads, useNow } from './FloorBoard';

type HubLevelView = components['schemas']['HubLevelView'];

/**
 * Whether this screen is a desk's: at least DESK_MIN_PX wide. Read from the browser, and followed as the window changes. Where the
 * browser cannot say (a test, a server), a phone: its own layout, which a desk can always show.
 */
export function useDeskWidth(): boolean {
  const query = `(min-width: ${DESK_MIN_PX}px)`;
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(query);
    setWide(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setWide(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return wide;
}

/**
 * 2026-12-09 — THE FLOOR BESIDE THE SCANNING, ON A DESK (hub plan part 8): the bays, how full each bag is, the cut-off countdown and
 * what is coming in, on the other side of a wide screen from the scanning. Its bags are the ones the scanning already has, read
 * again with every sort; its cut-offs, late bags and what is coming read every minute. A phone keeps its own layout.
 *
 * Its level: at a sort centre a desk sorts with signal only (D2 — "a desk screen needs signal"), and `onLevel` tells the scanning
 * so. 2026-12-09 — read again when the hub's live view says its level changed (its doors, what it sorts a day, its people), and
 * every five minutes by itself (weakness A); it was read once, when the desk opened.
 */
export function DeskFloor({ sbg, state, onLevel }: { sbg: SbgClient | null; state: MdpState; onLevel: (level: HubLevelView['level'] | null) => void }) {
  const t = useT();
  const mdpId = state.hub?.mdpId;
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const read = useBoardReads(sbg, mdpId, { floor: false, everyMs: DESK_READ_MS, live: state.live });
  const now = useNow(BOARD_TICK_MS);
  const [level, setLevel] = useState<HubLevelView['level'] | null>(null);
  const levelTold = useLiveTick(LEVEL_LIVE);
  const levelTimer = useNow(HUB_LIVE_SLOW_MS);
  const onLevelRef = useRef(onLevel);
  onLevelRef.current = onLevel;

  useEffect(() => {
    if (!api || !mdpId || noSignalNow()) return;
    let live = true;
    void api.level(mdpId).then((r) => {
      if (!live || r.error) return;
      const said = narrow<HubLevelView>(r.data)?.level ?? null;
      setLevel(said);
      onLevelRef.current(said);
    });
    return () => {
      live = false;
    };
  }, [api, mdpId, levelTold, levelTimer]);
  // The desk closed (or another hub opened): the scanning no longer waits on its level.
  useEffect(() => () => onLevelRef.current(null), [api, mdpId]);

  const toSort = mdpId ? unsortedAt(state.inbound, mdpId).length : null;
  return (
    <aside class="desk__floor" aria-label={t('mdp.desk.title')}>
      <h2 class="desk__title">{t('mdp.desk.title')}</h2>
      {level === 'sort_centre' && state.stale ? (
        // 2026-12-09 — and takes bags in with signal only, the same (the owner's answer H2): said on the screen that takes them in.
        <Note tone="warn" icon="offline" title={state.screen === 'drop' ? t('mdp.desk.takeInWaits') : t('mdp.desk.needsSignal')} detail={state.screen === 'drop' ? t('mdp.desk.takeInWaitsDetail') : undefined} />
      ) : null}
      <FloorBoard size="desk" read={read} bags={state.totes} toSort={toSort} now={now} />
      <p class="board__line">{readLine(read, t)}</p>
      <ComingCard sbg={sbg} mdpId={mdpId} />
    </aside>
  );
}
