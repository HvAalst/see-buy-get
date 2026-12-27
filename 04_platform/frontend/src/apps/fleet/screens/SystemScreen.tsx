import { Abbreviated } from '../../../shared/ui/Abbr';
import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import type { SbgClient } from '../../../lib/sbg';
import { Button, Card, Chip, Choice, ErrorNote, Listing, Note, PastLink } from '../../../shared/ui';
import { useT, type MessageKey, readerLocale } from '../../../shared/i18n';
import { POSITION_EVERY, eventWords, messageLine, positionsLines, subjectOf, systemApi, type SystemView } from '../system';
import { messagesNow } from '../../../shared/messagesNow';
import { keyLine, keysInOrder, keyTitle, type CompanyKey } from '../../../shared/companyKeys';
import { apiChangeLines, useApiChanges } from '../../../shared/apiChanges';
import { fleetConfig } from '../api';

/**
 * YOUR OWN SYSTEM (the user, round 11: the events recommended; a load's money only where we pay the fleet; where its
 * vehicles are is the fleet's own choice, and its drivers are told; any manager sets it up, under their own name).
 *
 * The fleet's transport system is told each step of its work as this app shows it. Any manager gives the address, and
 * with the first one gets the signing secret, shown once; makes a new secret; turns where its vehicles are on or off and
 * says how often; sends one again, or a test. Each act carries their name, so the other managers see who did it.
 */
export function SystemScreen({ sbg, managerDid }: { sbg: SbgClient | null; managerDid?: string }) {
  const t = useT();
  const api = useMemo(() => (sbg && managerDid ? systemApi(sbg, managerDid) : null), [sbg, managerDid]);
  const [view, setView] = useState<SystemView | null>(null);
  const [editing, setEditing] = useState(false);
  const [url, setUrl] = useState('');
  const [secret, setSecret] = useState<string | null>(null);
  const [confirmTurn, setConfirmTurn] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [said, setSaid] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!api) return;
    const r = await api.view();
    if (r.error || !r.data) return setError(r.error);
    setError(null);
    setView(r.data);
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!view) return <div class="scr">{error ? <ErrorNote error={error as never} onRetry={() => void load()} /> : <p class="hint">{t('common.loading')}</p>}</div>;

  /** One act: busy while it runs, its refusal said, the screen read again from what came back. */
  const act = async <T,>(key: string, run: () => Promise<{ data?: T | null; error?: unknown }>, then?: (data: T) => void) => {
    setBusy(key);
    setError(null);
    setSaid(null);
    const r = await run();
    setBusy(null);
    if (r.error || !r.data) return setError(r.error);
    then?.(r.data);
  };
  const when = (iso?: string) => (iso ? new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' }) : '');
  // 2026-12-27 — the newest one and those that did not arrive on the page, the earlier ones behind a link (messagesNow.ts).
  const sent = messagesNow(view.messages, (m) => messageLine(m, t).warn);
  const messages = (rows: typeof view.messages) =>
    rows.map((m) => {
          const line = messageLine(m, t);
          const subject = subjectOf(m);
          return (
            <div key={m.id} style="margin-top:10px">
              <div class="kv">
                <span>
                  {eventWords(m.event, t)}
                  {subject ? <span class="mono-t"> · {subject}</span> : null}
                </span>
                <b>{when(m.at)}</b>
              </div>
              {line.warn ? <Note tone="warn" icon="warning" title={line.text} /> : <p class="hint">{line.text}</p>}
              {view.url ? (
                <Button
                  variant="link"
                  icon="refresh"
                  full={false}
                  busy={busy === m.id}
                  onClick={() =>
                    void act(m.id, () => api!.resend(m.id), (sent) => {
                      setSaid(t(sent.state === 'delivered' ? 'fleet.system.arrived' : 'fleet.system.notArrived'));
                      void load();
                    })
                  }
                >
                  {t('fleet.system.sendAgain')}
                </Button>
              ) : null}
            </div>
          );
    });
  const positions = positionsLines(view.positions, t);

  return (
    <div class="scr">
      <Card title={t('fleet.system.title')}>
        <p class="card__note">{t('fleet.system.lede')}</p>
        {/* The secret, the one time it is shown. */}
        {secret ? (
          <>
            <Note tone="warn" icon="key" title={t('fleet.system.secretOnce')} />
            <p class="system__word">{secret}</p>
          </>
        ) : null}
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act(
                'address',
                () => api!.setAddress(url.trim()),
                (v) => {
                  if (v.secret) setSecret(v.secret);
                  setView(v);
                  setEditing(false);
                  setSaid(t(url.trim() ? 'fleet.system.saved' : 'fleet.system.stopped'));
                },
              );
            }}
          >
            <div class="field">
              <label class="field__label" for="system-url">
                {t('fleet.system.address')}
              </label>
              <input id="system-url" class="input input--mono" value={url} placeholder="https://tms.example.com/hooks/seebuyget" autocapitalize="none" spellcheck={false} onInput={(e) => setUrl(e.currentTarget.value)} />
              <p class="hint">{t('fleet.system.addressHint')}</p>
            </div>
            <div class="btnrow">
              <Button type="submit" full={false} busy={busy === 'address'}>
                {t('fleet.system.save')}
              </Button>
              <Button variant="link" icon="close" full={false} onClick={() => setEditing(false)}>
                {t('common.cancel')}
              </Button>
            </div>
          </form>
        ) : (
          <>
            {view.url ? (
              <>
                <p class="card__note">{t('fleet.system.sentTo')}</p>
                <p class="system__word">{view.url}</p>
              </>
            ) : (
              <p class="hint">{t('fleet.system.none')}</p>
            )}
            {view.url && view.setBy ? <p class="hint">{t('fleet.system.setBy', { name: view.setBy, when: when(view.setAt) })}</p> : null}
            {view.hasSecret ? <p class="hint">{t('fleet.system.signed', { name: view.secretTurnedBy ?? '', when: when(view.secretTurnedAt) })}</p> : null}
            <div class="btnrow">
              <Button
                variant={view.url ? 'link' : 'primary'}
                icon={view.url ? 'edit' : 'globe'}
                full={false}
                onClick={() => {
                  setUrl(view.url ?? '');
                  setEditing(true);
                }}
              >
                {t(view.url ? 'fleet.system.change' : 'fleet.system.set')}
              </Button>
              {view.url ? (
                <Button
                  variant="link"
                  icon="mail"
                  full={false}
                  busy={busy === 'test'}
                  onClick={() =>
                    void act('test', () => api!.test(), (m) => {
                      setSaid(t(m.state === 'delivered' ? 'fleet.system.arrived' : 'fleet.system.notArrived'));
                      void load();
                    })
                  }
                >
                  {t('fleet.system.test')}
                </Button>
              ) : null}
              {view.hasSecret ? (
                <Button variant="link" icon="key" full={false} onClick={() => setConfirmTurn((c) => !c)}>
                  {t('fleet.system.turnSecret')}
                </Button>
              ) : null}
            </div>
            {confirmTurn ? (
              <>
                <p class="card__note">{t('fleet.system.turnSecretWarn')}</p>
                <div class="btnrow">
                  <Button
                    full={false}
                    busy={busy === 'secret'}
                    onClick={() =>
                      void act('secret', () => api!.turnSecret(), (v) => {
                        setSecret(v.secret ?? null);
                        setView(v);
                        setConfirmTurn(false);
                      })
                    }
                  >
                    {t('fleet.system.turnSecretConfirm')}
                  </Button>
                  <Button variant="link" icon="close" full={false} onClick={() => setConfirmTurn(false)}>
                    {t('common.cancel')}
                  </Button>
                </div>
              </>
            ) : null}
          </>
        )}
        {said ? <Note tone="ok" icon="check" title={said} /> : null}
        {error ? <ErrorNote error={error as never} showDetail /> : null}
        <p class="hint">{t('fleet.system.anyManager')}</p>
      </Card>

      <Card title={t('fleet.system.pos.title')}>
        <p class="card__note">{t('fleet.system.pos.lede')}</p>
        {positions.map((line, i) => (line.warn ? <Note key={i} tone="warn" icon="warning" title={line.text} /> : <p key={i} class="hint">{line.text}</p>))}
        {view.url ? (
          <div class="chips" role="radiogroup" aria-label={t('fleet.system.pos.title')}>
            {POSITION_EVERY.map((n) => (
              <Chip key={n} label={t('fleet.system.pos.every', { n })} active={view.positions?.everyMin === n} onClick={() => void act(`pos-${n}`, () => api!.setPositions(n), setView)} />
            ))}
            <Chip label={t('fleet.system.pos.turnOff')} active={!view.positions} onClick={() => void act('pos-0', () => api!.setPositions(0), setView)} />
          </div>
        ) : (
          <p class="hint">{t('fleet.system.pos.needsAddress')}</p>
        )}
      </Card>

      <Card title={t('fleet.system.messagesTitle')}>
        {view.messages.length === 0 ? <p class="hint">{view.url ? t('fleet.system.nothingYet') : t('fleet.system.none')}</p> : null}
        {messages(sent.now)}
        <PastLink title={t('fleet.system.earlier')} count={sent.earlier.length}>
          {messages(sent.earlier)}
        </PastLink>
      </Card>

      {api ? <KeysCard api={api} /> : null}
      {api ? <TelematicsCard api={api} /> : null}
    </div>
  );
}

/**
 * KEYS FOR YOUR OWN SYSTEM (round 12: "Post, send in, take at its price"; "Same as the system"). Any manager makes a key —
 * live, or a test key that runs every check and keeps nothing — and sees it once; any manager takes one away; each act
 * under their name. Never the key itself after the answer that made it.
 */
/** The fleet's choice of what sends its vehicles' positions to the GPS watch, each said in words. */
export const TELEMATICS_WORDS: Record<string, MessageKey> = {
  DRIVER_APP_GPS: 'fleet.telematics.driverApp',
  WEBFLEET: 'fleet.telematics.webfleet',
  TRIMBLE: 'fleet.telematics.trimble',
  TRANSICS: 'fleet.telematics.transics',
  CUSTOM_WEBHOOK: 'fleet.telematics.custom',
};

/**
 * 2026-11-24 — WHICH SYSTEM SENDS ITS POSITIONS (the owner's brief, feature 4; corridor compliance, slice 3): our Driver app, or the
 * fleet's own GPS system pushing them by key. RO e-Transport's positions go to ANAF from the fleet's registered provider, or ANAF's
 * own app; SeeBuyGet watches them, and tells driver and office of a silence in Romania.
 */
function TelematicsCard({ api }: { api: ReturnType<typeof systemApi> }) {
  const t = useT();
  const [provider, setProvider] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => {
    void api.telematics().then((r) => setProvider(r.data?.provider ?? 'DRIVER_APP_GPS'));
  }, [api]);
  if (!provider) return null;
  return (
    <Card title={t('fleet.telematics.title')}>
      <p class="card__note">{t('fleet.telematics.lede')}</p>
      <Choice
        id="telematics-provider"
        label={t('fleet.telematics.label')}
        as="sheet"
        options={Object.keys(TELEMATICS_WORDS).map((value) => ({ value, label: t(TELEMATICS_WORDS[value]) }))}
        value={provider}
        onChange={async (value) => {
          const r = await api.setTelematics(value);
          if (!r.error && r.data) {
            setProvider(r.data.provider);
            setSaid(t('fleet.telematics.saved'));
          }
        }}
      />
      {said ? <p class="card__note">{said}</p> : null}
    </Card>
  );
}

function KeysCard({ api }: { api: ReturnType<typeof systemApi> }) {
  const t = useT();
  const [keys, setKeys] = useState<CompanyKey[] | null>(null);
  const [label, setLabel] = useState('');
  const [secret, setSecret] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    const r = await api.keys();
    if (r.error || !r.data) return setError(r.error);
    setKeys(r.data.items);
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!keys) return null;

  const make = async (mode: 'live' | 'test') => {
    setBusy(mode);
    setError(null);
    const r = await api.issueKey(mode, label.trim() || undefined);
    setBusy(null);
    if (r.error || !r.data) return setError(r.error);
    setSecret(r.data.secret);
    setLabel('');
    await load();
  };
  const revoke = async (keyId: string) => {
    setBusy(keyId);
    setError(null);
    const r = await api.revokeKey(keyId);
    setBusy(null);
    setConfirm(null);
    if (r.error) return setError(r.error);
    await load();
  };

  return (
    <Card title={t('fleet.keys.title')}>
      <p class="card__note">{t('fleet.keys.lede')}</p>
      {/* The key, the one time it is shown. */}
      {secret ? (
        <>
          <Note tone="warn" icon="key" title={t('fleet.keys.secretOnce')} />
          <p class="system__word">{secret}</p>
        </>
      ) : null}
      <div class="field">
        <label class="field__label" for="key-label">
          {t('fleet.keys.label')}
        </label>
        <input id="key-label" class="input" value={label} maxLength={60} onInput={(e) => setLabel(e.currentTarget.value)} />
        <p class="hint"><Abbreviated text={t('fleet.keys.labelHint')} /></p>
      </div>
      <div class="btnrow">
        <Button full={false} busy={busy === 'live'} disabled={busy !== null} onClick={() => void make('live')}>
          {t('fleet.keys.makeLive')}
        </Button>
        <Button variant="link" icon="key" full={false} busy={busy === 'test'} disabled={busy !== null} onClick={() => void make('test')}>
          {t('fleet.keys.makeTest')}
        </Button>
      </div>
      {error ? <ErrorNote error={error as never} showDetail /> : null}
      {keys.length === 0 ? <p class="hint">{t('fleet.keys.none')}</p> : null}
      <Listing rows={keysInOrder(keys.filter((k) => !k.revokedAt))} words={(k) => [keyTitle(k, t), keyLine(k, t)]}>
        {(shown) => (
          <>
      {shown.map((k) => (
        <div key={k.keyId} style="margin-top:10px">
          <p class="card__note" style="margin-bottom:0">
            <b>{keyTitle(k, t)}</b>
          </p>
          <p class="hint">{keyLine(k, t)}</p>
          {confirm === k.keyId ? (
              <>
                <p class="card__note">{t('fleet.keys.revokeWarn')}</p>
                <div class="btnrow">
                  <Button full={false} busy={busy === k.keyId} disabled={busy !== null} onClick={() => void revoke(k.keyId)}>
                    {t('fleet.keys.revokeConfirm')}
                  </Button>
                  <Button variant="link" icon="close" full={false} onClick={() => setConfirm(null)}>
                    {t('common.cancel')}
                  </Button>
                </div>
              </>
            ) : (
              <Button variant="link" icon="trash" full={false} disabled={busy !== null} onClick={() => setConfirm(k.keyId)}>
                {t('fleet.keys.revoke')}
              </Button>
            )}
        </div>
      ))}
          </>
        )}
      </Listing>
      {/* 2026-12-27 — a key taken away no longer works: kept to look back at, behind a link (PastLink.tsx). */}
      <PastLink title={t('fleet.keys.gone')} count={keys.filter((k) => k.revokedAt).length}>
        <Listing rows={keysInOrder(keys.filter((k) => k.revokedAt))} words={(k) => [keyTitle(k, t), keyLine(k, t)]}>
          {(shown) => (
            <>
              {shown.map((k) => (
                <p key={k.keyId} class="hint">
                  <b>{keyTitle(k, t)}</b>
                  <br />
                  {keyLine(k, t)}
                </p>
              ))}
            </>
          )}
        </Listing>
      </PastLink>
      <p class="hint">{t('fleet.keys.anyManager')}</p>
      <ApiChangesList />
    </Card>
  );
}

/** 2026-11-03 — the API's own list of changes, beside the keys: what changes, and from when (shared/apiChanges.ts). */
function ApiChangesList() {
  const t = useT();
  const changes = useApiChanges(fleetConfig());
  if (changes === null) return null;
  return (
    <div style="margin-top:16px">
      <p class="card__note" style="margin-bottom:4px">
        <b>{t('apiChanges.title')}</b>
      </p>
      <p class="hint">{t('apiChanges.lede')}</p>
      {changes === 'unavailable' ? (
        <p class="hint">{t('apiChanges.unavailable')}</p>
      ) : (
        apiChangeLines(changes, Date.now(), t).map((line) =>
          line.coming ? (
            <Note key={line.key} tone="warn" icon="clock" title={line.title} detail={line.detail} />
          ) : (
            <div key={line.key} style="margin-top:10px">
              <p class="card__note" style="margin-bottom:0">
                <b>{line.title}</b>
              </p>
              <p class="hint">{line.detail}</p>
            </div>
          ),
        )
      )}
    </div>
  );
}
