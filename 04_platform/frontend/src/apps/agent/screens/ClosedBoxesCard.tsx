import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createAgentApi, narrow, type SbgClient, type SbgError } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { Button, Card, ErrorNote, Listing, Note, ScanField } from '../../../shared/ui';
import { boxRowId, isSought, leadOf, SoughtMark, useSoughtBoxes } from '../../../shared/soughtBox';

/** A box staff closed, waiting here for the next driver going to its hub (the server's ShopClosedBoxView). */
export interface ShopClosedBox {
  parcelId: string;
  hubName: string;
  closedAt: string;
  size?: string;
}

/**
 * 2026-12-16 — A BOX STAFF CLOSED GOES TO THE HUB (E8, `to_hub`): nobody collected it, staff closed it, and the country's rule says the
 * shop hands it to the next driver taking a bag to its hub. Scanned out to that driver as every hand-over is — the driver's pass in
 * the field above (the same one the bus's list reads), then the box — so custody is never broken. A row can be tapped for a label that
 * will not read; it goes through the same check. Shown only while there is a box; the shop's notice opens this screen in one tap.
 * 2026-12-17 — at the box: the notice names it (`box=`), and its row is marked "This one" and brought into sight (shared/soughtBox.tsx).
 */
export function ClosedBoxesCard({ sbg, did, badge }: { sbg: SbgClient | null; did: string | null; badge: string }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createAgentApi(sbg) : null), [sbg]);
  const [items, setItems] = useState<ShopClosedBox[] | null>(null);
  const [scan, setScan] = useState('');
  const [error, setError] = useState<SbgError | null>(null);
  const [busy, setBusy] = useState(false);
  const [handed, setHanded] = useState<{ parcel: string; hub: string } | null>(null);
  const sought = useSoughtBoxes();

  const load = useCallback(async () => {
    if (!api || !did) return;
    const r = await api.closedBoxes(did);
    if (r.error) return;
    setItems(narrow<{ items: ShopClosedBox[] }>(r.data)?.items ?? []);
  }, [api, did]);

  // Read again when a notice names a box: the one staff just closed may not be in what was read before.
  useEffect(() => {
    void load();
  }, [load, sought?.seq]);

  const pass = badge.trim().toUpperCase();
  const hand = async (code: string | undefined) => {
    const id = (code ?? '').trim().toUpperCase();
    if (!api || !did || !id || !pass || busy) return;
    setBusy(true);
    const r = await api.handClosedBoxes(did, pass, [id]);
    setBusy(false);
    setScan('');
    if (r.error) return setError(r.error);
    setError(null);
    const done = narrow<{ handed: string[]; hubName: string }>(r.data);
    setHanded({ parcel: done?.handed?.[0] ?? id, hub: done?.hubName ?? '' });
    await load();
  };

  if (!items?.length && !handed) return null;
  const list = items ?? [];
  const lead = leadOf(sought, list);

  return (
    <Card title={t('agent.closedBox.title', { count: list.length })}>
      <p class="card__note">{t('agent.closedBox.lede')}</p>
      {handed ? <Note tone="ok" icon="truck" title={t('agent.closedBox.handed', { parcel: handed.parcel, hub: handed.hub })} /> : null}
      {error ? <ErrorNote error={error} asSaid /> : null}
      {list.length ? (
        <>
          {!pass ? <p class="hint">{t('agent.closedBox.passFirst')}</p> : null}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void hand(e.currentTarget.querySelector<HTMLInputElement>('#closed-box')?.value);
            }}
          >
            <ScanField id="closed-box" label={t('agent.closedBox.scanLabel')} value={scan} onValue={setScan} expect="parcel" placeholder={t('agent.scanPlaceholder')} upper enterKeyHint="go" onScan={(v) => void hand(v)} />
          </form>
          <Listing rows={list} pageSize={500} words={(b) => [b.parcelId, b.hubName]}>
            {(shown) => (
              <ul class="rows">
                {shown.map((b) => (
                  <li key={b.parcelId} id={boxRowId(b.parcelId)} tabIndex={-1} class={`row row--static${isSought(sought, b.parcelId) ? ' row--sought' : ''}`} aria-current={isSought(sought, b.parcelId) ? 'true' : undefined}>
                    <span class="row__body">
                      <span class="row__t mono">{b.size ? `${b.parcelId} · ${b.size}` : b.parcelId}</span>
                      <span class="row__s">{t('agent.closedBox.forHub', { hub: b.hubName })}</span>
                    </span>
                    {sought && isSought(sought, b.parcelId) ? <SoughtMark parcelId={b.parcelId} sought={sought} lead={b.parcelId === lead} /> : null}
                    <span class="row__end">
                      <Button full={false} chevron={false} variant="outline" disabled={!pass || busy} onClick={() => void hand(b.parcelId)}>
                        {t('agent.closedBox.hand')}
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Listing>
        </>
      ) : null}
    </Card>
  );
}
