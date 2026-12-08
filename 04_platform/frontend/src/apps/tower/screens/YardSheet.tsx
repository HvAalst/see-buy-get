import { Icon, PlaceMap, Sheet } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { triggerDownload } from '../../../shared/download';
import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { YardVisits, type DepotRow } from './DepotsScreen';
import { YardStock, yardWho } from './YardGate';
import { YardOffers, offersAnything } from './YardProfile';

/** A vCard for one yard. Plain text, built here, so the file is exactly what the screen showed. */
export function vcardFor(d: DepotRow): string {
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${d.placeLabel}`,
    `ORG:${d.placeLabel}`,
    ...(d.contact?.contactName ? [`N:;${d.contact.contactName};;;`] : []),
    ...(d.contact?.phone ? [`TEL;TYPE=WORK,VOICE:${d.contact.phone}`] : []),
    ...(d.contact?.phoneAlt ? [`TEL;TYPE=WORK,CELL:${d.contact.phoneAlt}`] : []),
    ...(d.contact?.email ? [`EMAIL;TYPE=WORK:${d.contact.email}`] : []),
    ...(d.contact?.website ? [`URL:${d.contact.website}`] : []),
    ...(d.contact?.address ? [`ADR;TYPE=WORK:;;${d.contact.address.replace(/[;,\n]/g, ' ')};;;;${d.country}`] : []),
    // The geo tag carries the SAME point the map drew, and the note says which kind it is — a contact
    // saved out of here should not become the source of a precision nobody claimed.
    ...(d.location ? [`GEO:${d.location.lat};${d.location.lng}`] : []),
    ...(d.contact?.hours ? [`NOTE:${d.contact.hours}`] : []),
    'END:VCARD',
  ];
  return lines.join('\r\n');
}

/**
 * ONE YARD, OPENED.
 *
 * The finder's rows carried everything: the name, the country, two counts, who said so and when, the
 * telephone, the hours and a contact name — four lines a haulier had to read past to compare one yard
 * with the next. The user: "there is much info on the result, decrease it." So the row is now the
 * avatar, the name, the country and an arrow, and this is what the arrow opens.
 *
 * WHAT IT ADDS BEYOND MOVING TEXT. A map, because a yard is a place somebody has to drive to and a town
 * name is not directions — with the honest caveat attached: a pin the yard dropped is the yard pointing
 * at its own gate, and a point resolved from their NAME is the middle of a town. And an "add to
 * contacts" that hands over a vCard, because the next act after finding a yard is ringing them, and
 * the act after that is ringing them again next month.
 */
export function YardSheet({
  yard,
  onClose,
  onVisit,
  children,
}: {
  yard: DepotRow;
  onClose: () => void;
  onVisit?: (found: 'nothing' | 'closed' | 'empties', note: string) => Promise<string | null>;
  /** What the opener may do at this yard beyond reading it: announce a visit (2026-12-02). */
  children?: ComponentChildren;
}) {
  const t = useT();
  // 2026-12-02 — "I was there": what a visitor found, given from the yard's own sheet (the owner: "Both can correct it").
  const [found, setFound] = useState<'nothing' | 'closed' | 'empties' | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const ring = yard.contact?.phone ? `tel:${yard.contact.phone.replace(/[^+\d]/g, '')}` : null;

  return (
    <Sheet open onClose={onClose} title={yard.placeLabel}>
      <div class="cons__facts">
        <div class="cons__fact">
          <span class="cons__factk">{t('tower.depots.f.country')}</span>
          <span class="cons__factv">{yard.country}</span>
        </div>
        <div class="cons__fact">
          <span class="cons__factk">{t('tower.depots.sheetHolding')}</span>
          <span class="cons__factv">
            {t('tower.depots.rowCounts', { said: yard.saidCount, inbound: yard.inboundCount })}
            {/* 2026-12-08 — a name only where the reader is given one; "SeeBuyGet staff" where staff listed it; else the yard itself. */}
            <span class="chint">{t('tower.depots.rowSaidBy', { by: yardWho({ by: yard.saidBy, byStaff: yard.saidByStaff }, t, yard.placeLabel), d: yard.saidAt.slice(0, 10) })}</span>
          </span>
        </div>
        {yard.contact?.hours ? (
          <div class="cons__fact">
            <span class="cons__factk">{t('tower.contact.f.hours')}</span>
            <span class="cons__factv">{yard.contact.hours}</span>
          </div>
        ) : null}
        {yard.contact?.contactName ? (
          <div class="cons__fact">
            <span class="cons__factk">{t('tower.contact.f.person')}</span>
            <span class="cons__factv">{yard.contact.contactName}</span>
          </div>
        ) : null}
        {yard.contact?.address ? (
          <div class="cons__fact">
            <span class="cons__factk">{t('tower.contact.f.address')}</span>
            <span class="cons__factv">{yard.contact.address}</span>
          </div>
        ) : null}
      </div>

      {/* 2026-12-02 — what it says it holds, by type and state: the question a haulier actually has. Counts, never numbers. */}
      {(yard.stock ?? []).length ? (
        <div class="cons__gate">
          <div class="cons__gatehead">
            <span class="cons__gatet">{t('tower.depots.stockTitle')}</span>
          </div>
          <YardStock stock={yard.stock ?? []} />
        </div>
      ) : null}

      {offersAnything(yard.profile) ? (
        <div class="cons__gate">
          <div class="cons__gatehead">
            <span class="cons__gatet">{t('tower.depots.offers')}</span>
          </div>
          <YardOffers profile={yard.profile} />
        </div>
      ) : null}

      {/* A yard is a place somebody drives to, and a town name is not directions. */}
      {yard.location ? (
        <>
          <PlaceMap pins={[{ id: yard.entityId, label: yard.placeLabel, point: yard.location }]} selectedId={yard.entityId} label={t('tower.depots.mapLabel', { yard: yard.placeLabel })} />
          {/* Which KIND of point this is, every time it is drawn. A pin the yard dropped is them
              pointing at their own gate; one resolved from their name is the middle of a town, and a
              haulier setting off deserves to know which they are looking at. */}
          <p class="chint">{yard.locationFrom === 'pin' ? t('tower.depots.mapPin') : t('tower.depots.mapNamed', { place: yard.placeLabel })}</p>
        </>
      ) : (
        <p class="chint">{t('tower.depots.mapNone')}</p>
      )}

      <div class="twr-panelend">
        {ring ? (
          <a class="cbtn cbtn--primary" href={ring}>
            <Icon name="keypad" size={14} />
            {/* 2026-12-02 — a button that rings them, never a printed number (the owner's rule for a hub's contact, held here too). */}
            {t('tower.depots.call')}
          </a>
        ) : (
          <span class="chint">{t('tower.depots.noContact')}</span>
        )}
        {/* The next act after finding a yard is ringing them; the one after that is ringing them again
            next month, which is what a contact card is for. */}
        {yard.contact ? (
          <button type="button" class="cbtn cbtn--ghost" onClick={() => triggerDownload(`${yard.placeLabel}.vcf`, vcardFor(yard), 'text/vcard;charset=utf-8')}>
            <Icon name="person" size={14} />
            {t('tower.depots.addContact')}
          </button>
        ) : null}
      </div>

      {/* What visitors found, beside the yard's own claim above — and the way to add one's own. */}
      <div class="cons__gate">
        <div class="cons__gatehead">
          <span class="cons__gatet">{t('tower.depots.visits')}</span>
          {yard.status === 'questioned' ? <span class="ctag ctag--warn">{t('tower.depots.status.questioned')}</span> : null}
        </div>
        <YardVisits visits={yard.visits ?? []} answered={yard.answered90} />
        {onVisit ? (
          <div data-yard-visit>
            <p class="cfield__label">{t('tower.depots.wasThere')}</p>
            <div class="twr-panelend">
              {(['nothing', 'closed', 'empties'] as const).map((x) => (
                <button key={x} type="button" class={`cbtn ${found === x ? 'cbtn--primary' : 'cbtn--ghost'}`} aria-pressed={found === x} data-found={x} onClick={() => setFound(x)}>
                  {t(`tower.depots.found.${x}` as never)}
                </button>
              ))}
            </div>
            <label class="cfield">
              <span class="cfield__label">{t('tower.depots.f.visitNote')}</span>
              <input class="cinput" maxLength={300} value={note} onInput={(e) => setNote((e.target as HTMLInputElement).value)} />
            </label>
            <p class="chint">{t('tower.depots.wasThereHint')}</p>
            {failed ? (
              <p class="cons__caveat">
                <Icon name="warning" size={18} /> <span>{failed}</span>
              </p>
            ) : null}
            {said ? (
              <p class="cons__lede" role="status">
                {said}
              </p>
            ) : null}
            <div class="twr-panelend">
              <button
                type="button"
                class="cbtn cbtn--primary"
                data-visit-save
                disabled={busy || !found}
                onClick={async () => {
                  if (!found) return;
                  setBusy(true);
                  setFailed(null);
                  setSaid(null);
                  const why = await onVisit(found, note.trim());
                  setBusy(false);
                  if (why) return setFailed(why);
                  setSaid(t('tower.depots.visitSaved'));
                  setFound(null);
                  setNote('');
                }}
              >
                {t('tower.depots.visitSave')}
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Verbatim: two sources kept apart, and neither is an inventory. */}
      <p class="chint">{yard.basis}</p>
      {children}
    </Sheet>
  );
}
