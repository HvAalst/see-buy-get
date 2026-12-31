import { useT } from '../../../shared/i18n';
import { Icon, Listing, useKept, useKeptStore, type Kept } from '../../../shared/ui';
import { formatMoney } from '../../../shared/i18n';
import { countryNameOf } from '../presence';
import type { SaleThing } from '../queues';
import { stamp, stampDay } from '../stamp';
import type { TowerActions, TowerState } from '../useTowerApp';
import { DocumentStrip, throughDoor } from './DocumentStrip';

/** The shortest reason the server takes (sale.types.ts, SaleLookDto), and the longest. */
export const THING_REASON = { least: 3, most: 300 } as const;

/**
 * 2026-12-31 — WHAT A SELLER SHOWS ON OUR OWN PAGE, LOOKED AT BY A PERSON FIRST (the owner: "build the photo check"). Until three of
 * their sales went well, a thing of theirs stands on seebuyget.com/store only after one of us has seen its photo and its name; their own
 * link works meanwhile. Whatever somebody told us of stands here too, first, whoever sells it. Three answers: it may stand there; not on
 * our page, and the seller goes on with it; or taken down, so that its link takes no orders. The seller reads why at both of the last.
 */
export function ThingsPanel({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const rows = state.things ?? null;
  const kept = useKeptStore();
  return (
    <section class="cons__panel" data-things>
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('tower.things.title')}</span>
        {rows === null ? null : <span class="ctbl__sub">{t('tower.sellerIds.count', { n: rows.length })}</span>}
      </div>
      <p class="cons__lede">{t('tower.things.lede')}</p>
      {rows === null ? (
        <p class="cons__empty">{t('tower.queues.loading')}</p>
      ) : rows.length === 0 ? (
        <p class="cons__empty">{t('tower.things.none')}</p>
      ) : (
        <Listing rows={rows} words={(row) => [row.what, row.seller, countryNameOf(row.country, state.catalogue), row.country, row.code]}>
          {(shown) => (
            <table class="ctbl ctbl--stack">
              <thead>
                <tr>
                  <th>{t('tower.things.col.what')}</th>
                  <th>{t('tower.sellerIds.col.seller')}</th>
                  <th>{t('tower.things.col.since')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  // Told of again is another question: nothing written for the one before it stays on the row.
                  <ThingRow key={`${row.linkId}:${row.since}`} row={row} state={state} actions={actions} kept={kept} />
                ))}
              </tbody>
            </table>
          )}
        </Listing>
      )}
    </section>
  );
}

export function ThingRow({ row, state, actions, kept }: { row: SaleThing; state: TowerState; actions: TowerActions; kept: Kept }) {
  const t = useT();
  const busy = state.busyId === row.linkId;
  // Which no is being written, and why.
  const [no, setNo] = useKept<'off' | 'down' | null>(kept, `no:${row.linkId}:${row.since}`, null);
  const [why, setWhy] = useKept<string>(kept, `why:${row.linkId}:${row.since}`, '');
  const told = row.reports.length > 0;
  const choose = (say: 'off' | 'down') => setNo(no === say ? null : say);
  return (
    <>
      <tr>
        <td>
          <div class="ctbl__strong" dir="auto">{row.what}</div>
          <div class="ctbl__sub">{formatMoney(row.price, row.currency)}</div>
        </td>
        <td>
          <span class="ctbl__lbl">{t('tower.sellerIds.col.seller')}</span>
          <div dir="auto">{row.seller}</div>
          <div class="ctbl__sub">
            {countryNameOf(row.country, state.catalogue)} · {t('tower.seller.well')}: {row.wentWell}
          </div>
        </td>
        <td class="ctbl__sub"><span class="ctbl__lbl">{t('tower.things.col.since')}</span>{stamp(row.since)}</td>
        <td>
          <span class="twr-clear__act">
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => void actions.lookAtThing(row, 'ok')}>
              {t(told ? 'tower.things.fine' : 'tower.things.yes')}
            </button>
            {/* Only of something that stands on our page, or would: what a seller keeps to their own link is not ours to leave off. */}
            {row.ours ? (
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} aria-expanded={no === 'off'} onClick={() => choose('off')}>
                {t('tower.things.off')}
              </button>
            ) : null}
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} aria-expanded={no === 'down'} onClick={() => choose('down')}>
              {t('tower.things.down')}
            </button>
          </span>
        </td>
      </tr>
      <tr class="ctbl__editor">
        <td colSpan={4}>
          {told ? (
            <div data-things-told>
              <p class="cons__caveat">
                <Icon name="warning" size={16} />
                <span>{t('tower.things.told', { n: row.reports.length })}</span>
              </p>
              <ul class="chint">
                {row.reports.map((r) => (
                  <li key={r.at}>
                    {stamp(r.at)} · {t(`tower.things.why.${r.why}`)}
                    {r.words ? <> · “<bdi>{r.words}</bdi>”</> : null}
                    {r.hears ? <> · {t('tower.things.hears')}</> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {row.downBefore > 0 ? (
            <p class="cons__caveat" data-things-before>
              <Icon name="warning" size={16} />
              <span>{t('tower.things.downBefore', { n: row.downBefore })}</span>
            </p>
          ) : null}
          <DocumentStrip
            refs={row.photo ? [row.linkId] : []}
            state={state}
            actions={actions}
            load={throughDoor(actions, (api, linkId) => api.thingPhotoBlob(row.vendorId, linkId))}
            emptyKey="tower.things.noPhoto"
            titleKey="tower.things.photo"
          />
          <span class="cfield__label">{t('tower.things.look')}</span>
          <ul class="chint" data-things-look>
            <li>{t('tower.things.look.shows')}</li>
            <li>{t('tower.things.look.allowed')}</li>
            <li>{t('tower.things.look.decent')}</li>
            <li>{t('tower.things.look.fits')}</li>
          </ul>
          {no ? (
            <>
              <p class="chint" data-things-does>{t(no === 'off' ? 'tower.things.offDoes' : 'tower.things.downDoes')}</p>
              {no === 'down' && row.openOrders > 0 ? <p class="chint">{t('tower.things.openOrders', { n: row.openOrders })}</p> : null}
              <label class="cfield">
                <span class="cfield__label">{t('tower.seller.why')}</span>
                <textarea class="ctextarea" rows={2} maxLength={THING_REASON.most} value={why} disabled={busy} onInput={(e) => setWhy((e.target as HTMLTextAreaElement).value)} />
                <span class="chint">{t('tower.seller.whyHint')}</span>
              </label>
              <span class="twr-clear__act">
                <button type="button" class="cbtn cbtn--danger cbtn--sm" disabled={busy || why.trim().length < THING_REASON.least} onClick={() => void actions.lookAtThing(row, no, why.trim())}>
                  {t(no === 'off' ? 'tower.things.off' : 'tower.things.down')}
                </button>
              </span>
            </>
          ) : null}
        </td>
      </tr>
    </>
  );
}

/** Where a thing of theirs stands with us, in words: taken down, not on our page, waiting, shown, or for whoever has the link only. */
export function thingStands(thing: Pick<SaleThing, 'look' | 'ours'>): 'down' | 'off' | 'waits' | 'shown' | 'link' {
  if (thing.look?.say === 'down') return 'down';
  if (thing.ours === 'waits') return 'waits';
  if (thing.ours === 'shown') return 'shown';
  return thing.look?.say === 'off' ? 'off' : 'link';
}

/** What a seller sells, on their own panel: the photo, where it stands with us, and taken down or put back by hand. */
export function SellerThings({ things, actions, busy, onDown, onUp }: { things: SaleThing[]; actions: TowerActions; busy: boolean; onDown: (thing: SaleThing) => void; onUp: (thing: SaleThing) => void }) {
  const t = useT();
  return (
    <div data-seller-things>
      <div class="twr-evidence__head">{t('tower.seller.things')}</div>
      <Listing rows={things} words={(thing) => [thing.what, thing.code]}>
        {(shown) => (
          <table class="ctbl ctbl--stack">
            <thead>
              <tr>
                <th>{t('tower.things.col.what')}</th>
                <th>{t('tower.fleets.col.stands')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((thing) => {
                const stands = thingStands(thing);
                return (
                  <tr key={thing.linkId} data-thing={stands}>
                    <td>
                      <div class="ctbl__strong" dir="auto">{thing.what}</div>
                      <div class="ctbl__sub">{formatMoney(thing.price, thing.currency)}</div>
                      <DocumentStrip refs={thing.photo ? [thing.linkId] : []} state={{ busyId: busy ? thing.linkId : null }} actions={actions} load={throughDoor(actions, (api, linkId) => api.thingPhotoBlob(thing.vendorId, linkId))} emptyKey="tower.things.noPhoto" titleKey="tower.things.photo" />
                    </td>
                    <td>
                      <span class="ctbl__lbl">{t('tower.fleets.col.stands')}</span>
                      {t(`tower.seller.thing.${stands}`)}
                      {thing.openOrders > 0 ? <div class="ctbl__sub">{t('tower.things.openOrders', { n: thing.openOrders })}</div> : null}
                      {thing.look?.reason && (stands === 'down' || stands === 'off') ? <div class="ctbl__sub" dir="auto">{t('tower.seller.thing.by', { who: thing.look.by, when: stampDay(thing.look.at), reason: thing.look.reason })}</div> : null}
                    </td>
                    <td>
                      <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => (stands === 'down' ? onUp(thing) : onDown(thing))}>
                        <Icon name={stands === 'down' ? 'check' : 'block'} size={14} />
                        {t(stands === 'down' ? 'tower.things.up' : 'tower.things.down')}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Listing>
    </div>
  );
}
