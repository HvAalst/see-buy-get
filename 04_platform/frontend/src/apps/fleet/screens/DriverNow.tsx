import { useEffect, useState } from 'preact/hooks';
import { Button, Pill } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { carriesWords, doingWords, onShift, STANDING } from '../driverNow';
import { statusTone } from '../logic';
import type { DriverNow, DriverRow } from '../types';

/*
 * 2026-12-30 — WHAT A DRIVER IS DOING NOW (driverNow.ts), in one look for every screen: the words always, the tone beside them.
 */

/** The time, moving: a break and a rest end by themselves, and a screen left open must not go on saying them. */
export function useClock(everyMs = 30_000): number {
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return clock;
}

export function DoingPill({ doing, clock }: { doing: DriverNow; clock: number }) {
  const t = useT();
  return (
    <Pill tone={doing.state === 'working' ? 'ok' : doing.state === 'nothing_new' ? 'info' : 'idle'} dot={onShift(doing.state)}>
      <span data-doing={doing.state}>{doingWords(doing, t, clock)}</span>
    </Pill>
  );
}

/** What keeps a driver from driving comes first; where nothing does, what they are doing now. */
export function DriverPill({ d, doing, clock }: { d: DriverRow; doing: DriverNow | null; clock: number }) {
  const t = useT();
  if (d.stoppedByStaff || d.offRoad?.length) {
    return (
      <Pill tone="danger" dot>
        {t(d.stoppedByStaff ? 'fleet.drivers.stoppedPill' : 'fleet.papers.offRoad')}
      </Pill>
    );
  }
  if (d.status !== 'ACTIVE') {
    return (
      <Pill tone={statusTone(d.status)} dot>
        {t(STANDING[d.status] ?? 'fleet.drivers.standing.draft')}
      </Pill>
    );
  }
  return doing ? (
    <DoingPill doing={doing} clock={clock} />
  ) : (
    <Pill tone="ok" dot>
      {t('fleet.drivers.standing.active')}
    </Pill>
  );
}

/** What they carry and the room left, and the way to the whole list. Only on a shift. */
export function Carries({ doing }: { doing: DriverNow | null }) {
  const t = useT();
  const line = carriesWords(doing, t);
  return line ? (
    <span class={doing?.carrying?.room.overKg ? 'row__s row__s--danger' : 'row__s'} data-carries>
      {line}
    </span>
  ) : null;
}

export function AboardButton({ onOpen }: { onOpen: () => void }) {
  const t = useT();
  return (
    <Button variant="link" icon="box" full={false} onClick={onOpen}>
      {t('common.aboard.open')}
    </Button>
  );
}
