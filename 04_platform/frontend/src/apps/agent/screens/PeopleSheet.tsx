import { useEffect, useState } from 'preact/hooks';
import { Button, Choice, ErrorNote, Icon, Listing, Note, PastLink, Sheet, PhoneField } from '../../../shared/ui';
import { useT, type MessageKey, readerLocale } from '../../../shared/i18n';
import type { SbgError } from '../../../lib/sbg';
import { useLiveTick } from '../../../shared/useLiveTick';
import { actLine, canRemove, staffLine, trainedLine, type CounterActRow, type PeopleApi, type StaffRow } from '../people';

type Role = 'supervisor' | 'clerk';

/**
 * 2026-12-08 — a hub's roles, in the words the Hub app already said them in (hub plan part 7): handed in, never looked up here,
 * so the Shop app — which bundles this sheet too — carries no word of the Hub app's.
 */
export interface HubRoleWords {
  supervisor: string;
  clerk: string;
  label: string;
  supervisorDetail: string;
  clerkDetail: string;
  makeSupervisor: string;
  makeClerk: string;
  /** 2026-12-15 — the owner's choice that a supervisor reads the hub's pay (E9): the line under them, and the two buttons. */
  seesEarnings?: string;
  letSeeEarnings?: string;
  stopSeeEarnings?: string;
}

/**
 * THE PEOPLE AT THE COUNTER, for the shop's owner (the user, 2026-10-18: "who is at the counter"). Add a person by their
 * number; they say yes from their own phone + PIN sign-in and work the counter under their own name; take them out and
 * they are signed out at once. "Who did what" is the counter's own record — the owner's, never on a parcel.
 *
 * 2026-12-08 — A HUB'S PEOPLE HAVE ROLES (hub plan part 7, D6; `roles`): its owner adds a clerk or a supervisor and changes a role;
 * a supervisor reads the people, adds clerks and takes clerks out — never a supervisor. 2026-12-09 — and reads the clerks' lines of
 * "Who did what", said so above them (the owner's answer H4): not their own, another supervisor's or the owner's.
 */
/** A sheet told nothing by a live view listens for no name. */
const NOTHING_TOLD: readonly string[] = [];

export function PeopleSheet({
  open,
  onClose,
  api,
  words,
  statePrefix,
  roles,
  liveNames,
}: {
  open: boolean;
  onClose: () => void;
  api: PeopleApi | undefined;
  words?: Partial<Record<MessageKey, MessageKey>>;
  statePrefix?: string;
  /** A hub's people: who is managing them — its owner, or one of its supervisors. Absent: a shop's, with no roles. */
  roles?: { as: 'owner' | 'supervisor'; said: HubRoleWords };
  /**
   * 2026-12-09 — what the app's live view says when its people changed on another phone (weakness A2, follow-up c): the list is read
   * again while the sheet is open. Absent: read when it opens, as before.
   */
  liveNames?: readonly string[];
}) {
  const tt = useT();
  // A hub's owner reads the same sheet in a hub's words (its floor, not a counter).
  const t = ((key: MessageKey, params?: Record<string, string | number>) => tt(words?.[key] ?? key, params)) as typeof tt;
  const [view, setView] = useState<'people' | 'log'>('people');
  const [rows, setRows] = useState<StaffRow[] | null>(null);
  const [acts, setActs] = useState<CounterActRow[] | null>(null);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('clerk');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const owner = !roles || roles.as === 'owner';
  /** Who this reader may take out: a shop's owner and a hub's owner anybody; a supervisor the clerks. */
  const mayRemove = (r: StaffRow) => canRemove(r) && (owner || (r.role ?? 'clerk') === 'clerk');
  const roleLine = (r: StaffRow) =>
    roles && r.role
      ? [staffLine(r, tt, statePrefix), r.role === 'supervisor' ? roles.said.supervisor : roles.said.clerk, ...(r.seesEarnings && roles.said.seesEarnings ? [roles.said.seesEarnings] : [])].join(' · ')
      : staffLine(r, tt, statePrefix);
  /** 2026-12-15 — only a working supervisor may be let see the hub's pay, and only by its owner (E9): a clerk never. */
  const mayLetSee = (r: StaffRow) => Boolean(roles && owner && api?.setSeesEarnings && roles.said.letSeeEarnings && r.role === 'supervisor' && r.state === 'working');

  const read = async () => {
    if (!api) return;
    const r = await api.list();
    if (r.error) return setError(r.error);
    setRows(r.data ?? []);
  };
  useEffect(() => {
    if (!open) return;
    setView('people');
    setError(null);
    setRows(null);
    void read();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  // Somebody added, taken out or given another role on another phone: the open list is read again, what was typed kept.
  const told = useLiveTick(liveNames ?? NOTHING_TOLD);
  useEffect(() => {
    if (!open || !told || !liveNames) return;
    void read();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [told]);

  const add = async () => {
    if (!api) return;
    setBusy(true);
    setError(null);
    const r = await api.add(phone, name, roles ? role : undefined);
    setBusy(false);
    if (r.error) return setError(r.error);
    setPhone('');
    setName('');
    setRole('clerk');
    await read();
  };
  const remove = async (memberId: string) => {
    if (!api) return;
    setBusy(true);
    const r = await api.remove(memberId);
    setBusy(false);
    if (r.error) return setError(r.error);
    await read();
  };
  /** 2026-12-08 — the hub's owner makes somebody a supervisor, or a clerk again. */
  const changeRole = async (memberId: string, next: Role) => {
    if (!api?.setRole) return;
    setBusy(true);
    setError(null);
    const r = await api.setRole(memberId, next);
    setBusy(false);
    if (r.error) return setError(r.error);
    await read();
  };
  /** 2026-12-15 — the owner lets a supervisor read "What you earned and were paid", or takes it back (E9). */
  const changeSees = async (memberId: string, see: boolean) => {
    if (!api?.setSeesEarnings) return;
    setBusy(true);
    setError(null);
    const r = await api.setSeesEarnings(memberId, see);
    setBusy(false);
    if (r.error) return setError(r.error);
    await read();
  };
  const showLog = async () => {
    if (!api) return;
    setView('log');
    setActs(null);
    const r = await api.log();
    if (r.error) return setError(r.error);
    setActs(r.data ?? []);
  };
  const when = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <Sheet open={open} onClose={onClose} title={t(view === 'log' ? 'agent.people.logTitle' : 'agent.people.title')}>
      {error ? <ErrorNote error={error} /> : null}
      {view === 'log' ? (
        <>
          <p class="t-body">{t('agent.people.logLede')}</p>
          {acts === null ? (
            <p class="t-body">{t('common.loading')}</p>
          ) : acts.length === 0 ? (
            <Note tone="info" icon="info" title={t('agent.people.logEmpty')} />
          ) : (
            <Listing rows={acts} words={(a) => [actLine(a, t), when(a.at)]}>
              {(shown) => (
                <div class="rows" role="list">
                  {shown.map((a, i) => (
                    <div class="row row--static" role="listitem" key={i}>
                      <span class="row__ic">
                        <Icon name={a.staff ? 'person' : 'home'} size={22} />
                      </span>
                      <span class="row__body">
                        <span class="row__t">{actLine(a, t)}</span>
                        <span class="row__s">{when(a.at)}</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Listing>
          )}
          <Button variant="link" icon="chevronLeft" onClick={() => setView('people')}>
            {t('common.back')}
          </Button>
        </>
      ) : (
        <>
          <p class="t-body">{t('agent.people.lede')}</p>
          {rows === null ? (
            <p class="t-body">{t('common.loading')}</p>
          ) : rows.some((r) => r.state !== 'removed') ? (
            <Listing rows={rows.filter((r) => r.state !== 'removed')} words={(r) => [r.name, roleLine(r)]}>
              {(shown) => (
                <div class="rows" role="list">
                  {shown.map((r) => (
                    <div class="row row--static" role="listitem" key={r.memberId}>
                      <span class="row__ic">
                        <Icon name="person" size={22} />
                      </span>
                      <span class="row__body">
                        <span class="row__t">{r.name}</span>
                        <span class="row__s">{roleLine(r)}</span>
                        {/* 2026-12-14 — the lessons they passed here, in words beside a tick: never the tick alone. */}
                        {trainedLine(r, t) ? (
                          <span class="row__s">
                            <Icon name="check" size={14} /> {trainedLine(r, t)}
                          </span>
                        ) : null}
                      </span>
                      {mayRemove(r) ? (
                        <span class="row__end">
                          {roles && owner ? (
                            <Button variant="link" icon="person" full={false} disabled={busy} onClick={() => void changeRole(r.memberId, r.role === 'supervisor' ? 'clerk' : 'supervisor')}>
                              {r.role === 'supervisor' ? roles.said.makeClerk : roles.said.makeSupervisor}
                            </Button>
                          ) : null}
                          {mayLetSee(r) ? (
                            <Button variant="link" icon="wallet" full={false} disabled={busy} onClick={() => void changeSees(r.memberId, !r.seesEarnings)}>
                              {r.seesEarnings ? roles!.said.stopSeeEarnings : roles!.said.letSeeEarnings}
                            </Button>
                          ) : null}
                          <Button variant="link" icon="trash" full={false} disabled={busy} onClick={() => void remove(r.memberId)}>
                            {t('agent.people.remove')}
                          </Button>
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </Listing>
          ) : (
            <Note tone="info" icon="info" title={t('agent.people.none')} />
          )}
          {/* 2026-12-27 — who no longer works here is looked up, not worked with: behind a link (PastLink.tsx). */}
          {rows ? (
            <PastLink title={t('agent.people.gone')} count={rows.filter((r) => r.state === 'removed').length}>
              <Listing rows={rows.filter((r) => r.state === 'removed')} words={(r) => [r.name, roleLine(r)]}>
                {(shown) => (
                  <div class="rows" role="list">
                    {shown.map((r) => (
                      <div class="row row--static" role="listitem" key={r.memberId}>
                        <span class="row__ic">
                          <Icon name="person" size={22} />
                        </span>
                        <span class="row__body">
                          <span class="row__t">{r.name}</span>
                          <span class="row__s">{roleLine(r)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Listing>
            </PastLink>
          ) : null}
          <div class="field">
            <label class="field__label" for="staff-name">
              {t('agent.people.nameLabel')}
            </label>
            <input id="staff-name" class="input" maxLength={60} value={name} disabled={busy} onInput={(e) => setName(e.currentTarget.value)} />
          </div>
          <div class="field">
            <label class="field__label" for="staff-phone">
              {t('agent.people.phoneLabel')}
            </label>
            <PhoneField id="staff-phone" value={phone} onInput={(v) => setPhone(v)} disabled={busy} autoComplete="off" />
          </div>
          {/* 2026-12-08 — a hub's owner adds a clerk or a supervisor; a supervisor adds clerks, so is asked nothing. */}
          {roles && owner ? (
            <div class="field">
              <Choice
                id="staff-role"
                label={roles.said.label}
                as="chips"
                value={role}
                disabled={busy}
                onChange={(v) => setRole(v === 'supervisor' ? 'supervisor' : 'clerk')}
                options={[
                  { value: 'clerk', label: roles.said.clerk },
                  { value: 'supervisor', label: roles.said.supervisor },
                ]}
              />
              <p class="hint">{role === 'supervisor' ? roles.said.supervisorDetail : roles.said.clerkDetail}</p>
            </div>
          ) : null}
          <Button chevron={false} busy={busy} disabled={!name.trim() || !phone.trim()} onClick={() => void add()}>
            {t('agent.people.add')}
          </Button>
          {/* 2026-12-09 — and a hub's supervisor, who reads the clerks' lines of it (the owner's answer H4; the server keeps to it). */}
          {owner || roles?.as === 'supervisor' ? (
            <Button variant="outline" chevron={false} onClick={() => void showLog()}>
              {t('agent.people.logCta')}
            </Button>
          ) : null}
          <Button variant="link" icon="close" onClick={onClose}>
            {t('agent.home.notNow')}
          </Button>
        </>
      )}
    </Sheet>
  );
}
