import { useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { Button, Card, RefusalNote } from '../../../shared/ui';
import type { DriverRow } from '../types';

/**
 * 2026-12-16 — A DRIVER'S RECORD CHECK, TICKED BY THEIR OWN OFFICE (E12; the owner: "as per recommendation"). Where a country's law came
 * to ask a driver's criminal record after this fleet's drivers joined, the office checks each of its own drivers' records and ticks it
 * here, as it did at registration — asked once more before it is kept, since the office's name is kept with it. Vetting staff check only
 * couriers riding for themselves. The drivers keep driving meanwhile; the bell's notice opens this screen (`?go=drivers`). Nothing is
 * shown when nobody's check is missing.
 */
export function RecordCheckCard({ drivers, busy, check }: { drivers: DriverRow[]; busy: string | null; check: (did: string, name: string) => Promise<SbgError | null> }) {
  const t = useT();
  // Whose record is being ticked (asked once more first), and what the server said about it.
  const [asking, setAsking] = useState<string | null>(null);
  const [refused, setRefused] = useState<SbgError | null>(null);
  const due = drivers.filter((d) => d.recordMissing);
  if (!due.length) return null;
  return (
    <Card title={t('fleet.record.title', { count: due.length })}>
      <p class="card__note">{t('fleet.record.lede')}</p>
      <div class="rows" role="list">
        {due.map((d) => (
          <div key={d.did} class="row row--static" role="listitem">
            <span class="row__body">
              <span class="row__t">{d.displayName}</span>
              <span class="row__s row__s--warn">{t('fleet.record.row')}</span>
              {asking === d.did ? <span class="row__s">{t('fleet.record.confirm', { name: d.displayName })}</span> : null}
              {asking === d.did && refused ? <RefusalNote error={refused} /> : null}
            </span>
            <span class="row__end">
              {asking === d.did ? (
                <>
                  <Button
                    variant="link"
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
                  <Button variant="link" full={false} onClick={() => setAsking(null)}>
                    {t('fleet.record.notYet')}
                  </Button>
                </>
              ) : (
                <Button
                  variant="link"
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
