import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createMdpApi, narrow, type SbgClient, type SbgError } from '../../../lib/sbg';
import { formatDate, useT } from '../../../shared/i18n';
import { Card, ErrorNote, Listing, Note, ScanField } from '../../../shared/ui';
import { boxRowId, isSought, leadOf, SoughtMark, useSoughtBoxes, type SoughtBoxes } from '../../../shared/soughtBox';

/** A box staff closed, as its hub sees it (the server's HubClosedBoxView). */
export interface HubClosedBox {
  parcelId: string;
  shopName?: string;
  driverName?: string;
  since: string;
  closedAt: string;
  /** 2026-12-16 (E10) — from when staff can deal with it; from then it reports itself to them each morning until they do. */
  readyFrom?: string;
}

/**
 * 2026-12-16 (E10, the owner: "a waiting box at a hub is not paid for, but it should report for action to be triggered") — what the
 * hub is told of a kept box's next step: the box reports itself to SeeBuyGet staff once its days are over, each morning until they
 * record what was done. Before that day, the day; from it, that staff are asked. The hub does nothing but keep it apart.
 */
export function staffLine(b: Pick<HubClosedBox, 'readyFrom'>, now: number, t: ReturnType<typeof useT>): string | null {
  if (!b.readyFrom) return null;
  return Date.parse(b.readyFrom) > now ? t('mdp.closedBox.readyOn', { date: formatDate(b.readyFrom, { dateStyle: 'medium' }) }) : t('mdp.closedBox.staffAsked');
}

/**
 * 2026-12-16 — CLOSED BOXES KEPT FOR DISPOSAL (E8, `to_hub`): a parcel nobody collected that staff closed under its country's rule comes
 * here from its shop with the next driver taking a bag to this hub. Scanned in from that driver — custody driver → hub, on its trail —
 * and kept apart, off the sort, with the boxes set aside here, until SeeBuyGet staff record what was done with it. The hub sorts and
 * sells nothing of it. Counted here: those on their way, and those kept. Shown only while there is one.
 * 2026-12-17 (q4 2) — the boxes a notice named (`/?go=drop&box=<parcel>,…`, "on its way to you") are brought into sight here and each
 * marked "This one".
 */
export function ClosedBoxesCard({ sbg, mdpId }: { sbg: SbgClient | null; mdpId: string | null }) {
  const t = useT();
  const api = useMemo(() => (sbg ? createMdpApi(sbg) : null), [sbg]);
  const [boxes, setBoxes] = useState<{ coming: HubClosedBox[]; kept: HubClosedBox[] } | null>(null);
  const [scan, setScan] = useState('');
  const [error, setError] = useState<SbgError | null>(null);
  const [busy, setBusy] = useState(false);
  const [takenIn, setTakenIn] = useState<string | null>(null);
  const sought = useSoughtBoxes();

  const load = useCallback(async () => {
    if (!api || !mdpId) return;
    const r = await api.closedBoxes(mdpId);
    if (!r.error) setBoxes(narrow<{ coming: HubClosedBox[]; kept: HubClosedBox[] }>(r.data) ?? null);
  }, [api, mdpId]);

  // Read again when a notice names a box: the one just handed to a driver may not be in what was read before.
  useEffect(() => {
    void load();
  }, [load, sought?.seq]);

  const takeIn = async (code: string | undefined) => {
    const id = (code ?? '').trim().toUpperCase();
    if (!api || !mdpId || !id || busy) return;
    setBusy(true);
    const r = await api.takeInClosedBox(mdpId, id);
    setBusy(false);
    setScan('');
    if (r.error) return setError(r.error);
    setError(null);
    setTakenIn(id);
    setBoxes(narrow<{ coming: HubClosedBox[]; kept: HubClosedBox[] }>(r.data) ?? null);
  };

  const coming = boxes?.coming ?? [];
  const kept = boxes?.kept ?? [];
  const lead = leadOf(sought, [...coming, ...kept]);
  if (!coming.length && !kept.length) return null;

  return (
    <Card title={t('mdp.closedBox.title')} tone="soft">
      <p class="card__note">{t('mdp.closedBox.lede')}</p>
      {takenIn ? <Note tone="ok" icon="box" title={t('mdp.closedBox.takenIn', { parcel: takenIn })} /> : null}
      {error ? <ErrorNote error={error} asSaid /> : null}
      {coming.length ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void takeIn(e.currentTarget.querySelector<HTMLInputElement>('#closed-box-in')?.value);
          }}
        >
          <ScanField id="closed-box-in" label={t('mdp.closedBox.scanLabel')} value={scan} onValue={setScan} expect="parcel" placeholder={t('mdp.closedBox.scanPh')} upper enterKeyHint="go" onScan={(v) => void takeIn(v)} />
        </form>
      ) : null}
      {coming.length ? <p class="t-body">{t('mdp.closedBox.coming', { count: coming.length })}</p> : null}
      <Listing rows={coming} pageSize={500} words={(b) => [b.parcelId, b.shopName, b.driverName]}>
        {(shown) => (
          <ul class="rows">
            {shown.map((b) => (
              <li key={b.parcelId} {...rowMark(sought, b.parcelId)}>
                <span class="row__body">
                  <span class="row__t mono">{b.parcelId}</span>
                  <span class="row__s">{b.driverName ? t('mdp.closedBox.comingWith', { driver: b.driverName, shop: b.shopName ?? '' }) : t('mdp.closedBox.comingFrom', { shop: b.shopName ?? '' })}</span>
                </span>
                {sought && isSought(sought, b.parcelId) ? <SoughtMark parcelId={b.parcelId} sought={sought} lead={b.parcelId === lead} /> : null}
              </li>
            ))}
          </ul>
        )}
      </Listing>
      {kept.length ? <p class="t-body">{t('mdp.closedBox.kept', { count: kept.length })}</p> : null}
      <Listing rows={kept} pageSize={500} words={(b) => [b.parcelId, b.shopName]}>
        {(shown) => (
          <ul class="rows">
            {shown.map((b) => (
              <li key={b.parcelId} {...rowMark(sought, b.parcelId)}>
                <span class="row__body">
                  <span class="row__t mono">{b.parcelId}</span>
                  <span class="row__s">{t('mdp.closedBox.keptSince', { date: formatDate(b.since, { dateStyle: 'medium' }) })}</span>
                  {staffLine(b, Date.now(), t) ? <span class="row__s">{staffLine(b, Date.now(), t)}</span> : null}
                </span>
                {sought && isSought(sought, b.parcelId) ? <SoughtMark parcelId={b.parcelId} sought={sought} lead={b.parcelId === lead} /> : null}
              </li>
            ))}
          </ul>
        )}
      </Listing>
    </Card>
  );
}

/** A box's row: found by its id, and marked as the one a notice named — the edge, and `aria-current` for a screen reader. */
function rowMark(sought: SoughtBoxes | null, parcelId: string) {
  const marked = isSought(sought, parcelId);
  return { id: boxRowId(parcelId), tabIndex: -1, class: `row row--static${marked ? ' row--sought' : ''}`, 'aria-current': marked ? ('true' as const) : undefined };
}
