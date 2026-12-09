import { ctag } from '../../../shared/ui/ctag';
import { useState } from 'preact/hooks';
import { type Result } from '../../../lib/sbg';
import { readerLocale, useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { Listing, ServerListing, useServerListing, type ServerListingState } from '../../../shared/ui/Listing';
import { ConsoleFold } from '../ConsoleFold';
import { refusalSentence } from '../../../shared/ui/ErrorNote';

/**
 * 2026-11-20 — A PARTNER'S OWN PEOPLE, FOR OUR STAFF (the payments plan, 3c; the owner: a separate Partner app). On a partner
 * company's own page: who of its people reads the Partner app, who is invited, who said no or was taken out — added by the
 * number they sign in with and a name, taken out by name. They sign in with their own PIN; we never see it.
 */
export interface PartnerMemberRow {
  memberId: string;
  name: string;
  phoneEnds: string;
  state: 'invited' | 'joined' | 'declined' | 'removed';
  /** Who of our staff added them: sent to staff only — the partner's own administrators are never sent it. */
  invitedBy?: string;
  invitedAt: string;
  joinedAt?: string;
  removedAt?: string;
  /** Who of our staff took them out: staff only. */
  removedBy?: string;
  /** 2026-12-09 — taken out by SeeBuyGet staff (w2-fleet 3): what the partner's own administrators read instead of a name. */
  removedByStaff?: boolean;
}

const STATE: Record<PartnerMemberRow['state'], { key: MessageKey; tone: 'ok' | 'info' | 'quiet' }> = {
  joined: { key: 'tower.partner.people.state.joined', tone: 'ok' },
  invited: { key: 'tower.partner.people.state.invited', tone: 'info' },
  declined: { key: 'tower.partner.people.state.declined', tone: 'quiet' },
  removed: { key: 'tower.partner.people.state.removed', tone: 'quiet' },
};
const when = (iso: string) => iso.slice(0, 16).replace('T', ' ');
const whenLocal = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });

/** The fold's inside — pure, for the test. */
export function PartnerPeopleBody({
  rows,
  t,
  busy,
  onAdd,
  onRemove,
  staff = true,
  list,
}: {
  rows: PartnerMemberRow[];
  t: Translate;
  busy?: string | null;
  onAdd?: (phone: string, name: string) => void;
  onRemove?: (memberId: string) => void;
  /** 2026-12-09 — read by our staff (who added and took out, by name), or by the partner's own administrators (w2-fleet 3). */
  staff?: boolean;
  /** 2026-12-09 — the list read from the server a page at a time, searched there (gap 3); `rows` is then the page shown. */
  list?: ServerListingState<PartnerMemberRow>;
}) {
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const ready = phone.trim().length >= 5 && name.trim().length > 0;
  // The partner's own administrators read what happened and when — "SeeBuyGet staff", never a name; they add and take out nobody.
  const history = (m: PartnerMemberRow) =>
    staff
      ? `${t('tower.partner.people.addedBy', { by: m.invitedBy ?? '', at: when(m.invitedAt) })}${m.removedBy ? ` · ${t('tower.partner.people.removedBy', { by: m.removedBy })}` : ''}`
      : `${t('tower.partner.people.addedByStaff', { at: whenLocal(m.invitedAt) })}${m.state === 'removed' && m.removedAt ? ` · ${t(m.removedByStaff ? 'tower.partner.people.removedByStaff' : 'tower.partner.people.removedOn', { at: whenLocal(m.removedAt) })}` : ''}`;
  const drawn = (shown: PartnerMemberRow[]) => (
    <div class="crows">
      {shown.map((m) => (
        <div class="crow" key={m.memberId}>
          <span class="crow__body">
            <span class="crow__top">
              <span class="crow__name">{m.name}</span>
              <span class={ctag(STATE[m.state].tone)}>{t(STATE[m.state].key)}</span>
            </span>
            <span class="crow__sub">
              {m.phoneEnds ? `${t('tower.partner.people.ends', { ends: m.phoneEnds })} · ` : ''}
              {history(m)}
            </span>
          </span>
          {onRemove && staff && (m.state === 'joined' || m.state === 'invited') ? (
            <span class="crow__tail">
              <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy === m.memberId} onClick={() => onRemove(m.memberId)}>
                {t('tower.partner.people.takeOut')}
              </button>
            </span>
          ) : null}
        </div>
      ))}
    </div>
  );
  const none = <p class="cons__empty">{t('tower.partner.people.none')}</p>;
  return (
    <>
      <p class="chint">{t(staff ? 'tower.partner.people.lede' : 'tower.partner.people.ledeCompany')}</p>
      {onAdd && staff ? (
        <div class="twr-knobs__row">
          <input class="cinput cinput--sm" type="tel" inputMode="tel" autoComplete="off" aria-label={t('tower.partner.people.phone')} placeholder={t('tower.partner.people.phone')} value={phone} onInput={(e) => setPhone((e.target as HTMLInputElement).value)} />
          <input class="cinput cinput--sm" maxLength={80} aria-label={t('tower.partner.people.name')} placeholder={t('tower.partner.people.name')} value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
          <button
            type="button"
            class="cbtn cbtn--primary cbtn--sm"
            disabled={!ready || busy === 'add'}
            onClick={() => {
              onAdd(phone.trim(), name.trim());
              setPhone('');
              setName('');
            }}
          >
            {t('tower.partner.people.add')}
          </button>
        </div>
      ) : null}
      {list ? (
        <ServerListing list={list} empty={none} placeholder={t('tower.partner.people.search')} failed={<p class="cerr" role="alert">{t('common.listFailed')}</p>}>
          {drawn}
        </ServerListing>
      ) : rows.length === 0 ? (
        none
      ) : (
        <Listing rows={rows} words={(m) => [m.name, m.phoneEnds, m.state, t(STATE[m.state].key), history(m)]}>
          {drawn}
        </Listing>
      )}
    </>
  );
}

type Call = () => Promise<Result<unknown>>;

/** 2026-12-09 — one page of the list, and how many are in the Partner app now over the whole list (gap 3). */
export interface PartnerMembersPage {
  items: PartnerMemberRow[];
  total: number;
  joined?: number;
}

export function PartnerPeopleFold({
  entityId,
  load,
  add,
  remove,
  staff = true,
}: {
  entityId: string;
  load: (entityId: string, ask: { q?: string; limit: number; offset: number }) => Promise<Result<unknown>>;
  add: (entityId: string, phone: string, name: string) => Promise<Result<unknown>>;
  remove: (entityId: string, memberId: string) => Promise<Result<unknown>>;
  /** 2026-12-09 — false for the partner's own administrators: they read the list and its history, and change nothing (w2-fleet 3). */
  staff?: boolean;
}) {
  const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // 2026-12-09 — a page at a time, searched on the server (gap 3): the people taken out are kept for good, so the list grows.
  const [inIt, setInIt] = useState(0);
  const list = useServerListing<PartnerMemberRow>(
    async (ask) => {
      const r = await load(entityId, ask);
      const page = r.error ? undefined : (r.data as PartnerMembersPage | undefined);
      if (!page || !Array.isArray(page.items)) return null;
      setInIt(page.joined ?? 0);
      return page;
    },
    [entityId],
  );
  const act = async (key: string, run: Call) => {
    setBusy(key);
    setFailed(null);
    const r = await run();
    setBusy(null);
    if (r.error) setFailed(refusalSentence(r.error));
    list.reload();
  };
  if (list.rows === null && !list.failed) return null;
  return (
    <ConsoleFold title={t('tower.partner.people.title')} hint={inIt ? t('tower.partner.people.hintSome', { n: inIt }) : t('tower.partner.people.hintNone')} defaultOpen={false}>
      {failed ? <p class="cerr">{failed}</p> : null}
      <PartnerPeopleBody rows={list.rows ?? []} list={list} t={t} busy={busy} staff={staff} onAdd={(phone, name) => void act('add', () => add(entityId, phone, name))} onRemove={(memberId) => void act(memberId, () => remove(entityId, memberId))} />
    </ConsoleFold>
  );
}
