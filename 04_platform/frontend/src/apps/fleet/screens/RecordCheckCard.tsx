import { useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { formatDate, useT } from '../../../shared/i18n';
import { recordRowId, useBringIntoSight, type SoughtBoxes } from '../../../shared/soughtBox';
import { Button, Card, RefusalNote } from '../../../shared/ui';
import type { DriverRow } from '../types';

/**
 * 2026-12-16 — A DRIVER'S RECORD CHECK, TICKED BY THEIR OWN OFFICE (E12; the owner: "as per recommendation"). Where a country's law came
 * to ask a driver's criminal record after this fleet's drivers joined, the office checks each of its own drivers' records and ticks it
 * here, as it did at registration — asked once more before it is kept, since the office's name is kept with it. Vetting staff check only
 * couriers riding for themselves. The drivers keep driving meanwhile; the bell's notice opens this screen (`?go=drivers`). Nothing is
 * shown when nobody's check is missing.
 * 2026-12-17 (round 5, V1) — ESCALATED: once a driver's check is past the country's limit, SeeBuyGet staff are told and so is this office,
 * on its bell, naming the driver (`?go=drivers&record=<driver>`): that driver's line is brought into sight here and marked "This one", in
 * words and by its edge, and says from when staff know — the common practice of an escalation: the party is told it was escalated.
 */
export function RecordCheckCard({ drivers, sought, busy, check }: { drivers: DriverRow[]; sought: SoughtBoxes | null; busy: string | null; check: (did: string, name: string) => Promise<SbgError | null> }) {
  const t = useT();
  // Whose record is being ticked (asked once more first), and what the server said about it.
  const [asking, setAsking] = useState<string | null>(null);
  const [refused, setRefused] = useState<SbgError | null>(null);
  const due = drivers.filter((d) => d.recordMissing);
  // The driver a notice named, once their line is drawn (asked before the early return: a hook is never conditional). 2027-01-01 — told by the
  // screen, which listens for both lists: a link that came before the screen was drawn goes to one listener only, and this card took it.
  const soughtDid = sought?.ids.find((id) => due.some((d) => d.did === id));
  useBringIntoSight(soughtDid ? recordRowId(soughtDid) : undefined, sought?.seq, Boolean(soughtDid));
  if (!due.length) return null;
  return (
    <Card title={t('fleet.record.title', { count: due.length })}>
      {/* 2026-12-18 (L95) — where the country keeps a driver off the road meanwhile, the lede says so instead of "they keep driving". */}
      <p class="card__note">{t(due.some((d) => d.recordHolds) ? 'fleet.record.ledeHeld' : 'fleet.record.lede')}</p>
      <div class="rows" role="list">
        {due.map((d) => (
          <div key={d.did} id={recordRowId(d.did)} tabIndex={-1} class={d.did === soughtDid ? 'row row--static row--sought' : 'row row--static'} role="listitem" aria-current={d.did === soughtDid ? 'true' : undefined}>
            <span class="row__body">
              <span class="row__t">
                {d.displayName}
                {d.did === soughtDid ? (
                  <>
                    {' '}
                    <span class="pill pill--info">{t('common.thisOne')}</span>
                  </>
                ) : null}
              </span>
              <span class="row__s row__s--warn">{t('fleet.record.row')}</span>
              {d.recordEscalatedAt ? <span class="row__s">{t('fleet.record.escalated', { date: formatDate(d.recordEscalatedAt) })}</span> : null}
              {asking === d.did ? <span class="row__s">{t('fleet.record.confirm', { name: d.displayName })}</span> : null}
              {asking === d.did && refused ? <RefusalNote error={refused} /> : null}
            </span>
            <span class="row__end">
              {asking === d.did ? (
                <>
                  <Button
                    variant="link"
                    icon="check"
                    full={false}
                    busy={busy === 'record:' + d.did}
                    onClick={async () => {
                      const no = await check(d.did, d.displayName);
                      setRefused(no);
                      if (!no) setAsking(null);
                    }}
                  >
                    {t('fleet.record.yes')}
                  </Button>
                  <Button variant="link" icon="close" full={false} onClick={() => setAsking(null)}>
                    {t('fleet.record.notYet')}
                  </Button>
                </>
              ) : (
                <Button
                  variant="link"
                  icon="check"
                  full={false}
                  onClick={() => {
                    setRefused(null);
                    setAsking(d.did);
                  }}
                >
                  {t('fleet.record.check')}
                </Button>
              )}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}
