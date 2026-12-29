import { useCallback, useEffect, useState } from 'preact/hooks';
import type { Result, SbgError } from '../../../lib/sbg';
import { useT } from '../../../shared/i18n';
import { Icon } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { ConsoleDetail } from '../ConsoleDetail';
import { mailStand, partOf, triedKey, waitsForReply, type CountryMailPage, type CountryMailRow } from '../countryMail';
import { countryNameOf, type CatalogueCountry } from '../presence';
import { Facts, Queue } from '../Queue';
import { stamp } from '../stamp';
import type { TowerActions } from '../useTowerApp';

/** How often the page looks whether a reply has arrived. */
const REPLY_READ_MS = 10_000;

/**
 * 2026-12-29 — EMAIL PER COUNTRY, on Connections: each country with its two addresses, who answers there and how it stands. One opened says
 * what to set up first, sends the test to whoever asks for it, shows what came back, and switches the country on or off.
 */
export function CountryMailPanel({ actions, catalogue }: { actions: TowerActions; catalogue: CatalogueCountry[] | null }) {
  const t = useT();
  const client = actions.client();
  const [page, setPage] = useState<CountryMailPage | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);

  const take = (r: Result<CountryMailPage> | undefined) => {
    setError(r?.error ?? null);
    if (r?.data) setPage(r.data);
  };
  const load = useCallback(async () => take((await client?.api.countryMail()) as Result<CountryMailPage> | undefined), [client]);
  useEffect(() => {
    void load();
  }, [load]);
  // A test was sent: whoever sent it answers from their own mailbox, and reads here that it arrived without a tap.
  const waiting = waitsForReply(page);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void load(), REPLY_READ_MS);
    return () => clearInterval(timer);
  }, [waiting, load]);
  const act = async (call: () => Promise<unknown> | undefined) => {
    setBusy(true);
    take((await call()) as Result<CountryMailPage> | undefined);
    setBusy(false);
  };
  const nameOf = (r: CountryMailRow) => countryNameOf(r.country, catalogue);
  const row = page?.items.find((r) => r.country === open) ?? null;
  if (!page) return error ? <p class="cerr">{refusalSentence(error)}</p> : null;
  return (
    <>
      <section class="cons__panel" data-country-mail>
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.cmail.title')}</span>
        </div>
        <p class="cons__lede">{t('tower.cmail.lede')}</p>
        {error && !row ? <p class="cerr">{refusalSentence(error)}</p> : null}
        {page.listening ? null : <p class="cerr">{t('tower.cmail.notListening')}</p>}
        {page.placeholder ? <p class="chint">{t('tower.cmail.placeholder', { domain: page.domain })}</p> : null}
        {page.items.length ? (
          <Queue
            rows={page.items}
            rowKey={(r) => r.country}
            openKey={open}
            onOpen={(r) => {
              setError(null);
              setOpen(r.country);
            }}
            cols={[
              { head: t('tower.col.state'), cell: (r) => <span class={ctag(mailStand(r).tone)}>{t(mailStand(r).key)}</span> },
              { head: t('tower.cmail.col.country'), lead: true, cell: nameOf },
              { head: t('tower.cmail.col.addresses'), cell: (r) => r.support, sub: (r) => r.finance },
              { head: t('tower.messages.whoseLabel'), cell: (r) => r.partner ?? 'SeeBuyGet' },
              { head: t('tower.cmail.col.last'), cell: (r) => (r.lastAt ? stamp(r.lastAt) : '—') },
            ]}
          />
        ) : (
          <p class="cons__empty">{t('tower.cmail.none')}</p>
        )}
      </section>
      {row ? (
        <ConsoleDetail openKey={row.country} title={t('tower.cmail.of', { country: nameOf(row) })} onClose={() => setOpen(null)}>
          <CountryMailDetail row={row} listening={page.listening} busy={busy} error={error} onTest={() => void act(() => client?.api.testCountryMail(row.country))} onSwitch={(on) => void act(() => client?.api.switchCountryMail(row.country, on))} />
        </ConsoleDetail>
      ) : null}
    </>
  );
}

/** One country: what to do before its addresses are used, what the test came to, and the switch. Pure, for the test. */
export function CountryMailDetail({ row, listening, busy, error, onTest, onSwitch }: { row: CountryMailRow; listening: boolean; busy: boolean; error: SbgError | null; onTest: () => void; onSwitch: (on: boolean) => void }) {
  const t = useT();
  const on = row.state === 'on';
  const stand = mailStand(row);
  const part = partOf(row);
  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{part}</span>
        <span class={ctag(stand.tone)}>{t(stand.key)}</span>
      </div>
      {row.notTakenSince ? <p class="cerr">{t('tower.cmail.notTaken', { at: stamp(row.notTakenSince), part })}</p> : null}
      <Facts
        rows={[
          [t('tower.cmail.col.addresses'), `${row.support}, ${row.finance}`],
          [t('tower.messages.whoseLabel'), row.partner ? t('tower.cmail.byPartner', { name: row.partner }) : t('tower.cmail.byUs', { messages: t('tower.nav.messages') })],
          row.onSince ? [t('tower.cmail.onSince'), t('tower.messages.answeredBy', { by: row.onBy ?? '', at: stamp(row.onSince) })] : null,
          row.lastAt ? [t('tower.cmail.col.last'), stamp(row.lastAt)] : null,
          row.automatic ? [t('tower.cmail.automatic'), String(row.automatic)] : null,
        ]}
      />
      {on ? null : (
        <ol class="twr-pacc__steps">
          <li>{t('tower.cmail.step.setUp', { part })}</li>
          <li>{t('tower.cmail.step.test')}</li>
          <li>{t('tower.cmail.step.reply')}</li>
          <li>{t('tower.cmail.step.on')}</li>
        </ol>
      )}
      {row.tries && (!on || row.notTakenSince) ? (
        <div role="status">
          <p class="cfield__label">{t('tower.cmail.tested', { by: row.testedBy ?? '', at: row.testedAt ? stamp(row.testedAt) : '' })}</p>
          {row.tries.map((a) => (
            <p key={a.desk} class={a.sent ? 'chint' : 'cerr'}>
              <bdi dir="ltr">{a.address}</bdi>: {t(triedKey(a), { at: a.cameAt ? stamp(a.cameAt) : '' })}
            </p>
          ))}
        </div>
      ) : null}
      {error ? <p class="cerr">{refusalSentence(error)}</p> : null}
      <div class="twr-panelend">
        {on ? (
          <button type="button" data-waits class="cbtn cbtn--ghost" disabled={busy} onClick={() => onSwitch(false)}>
            {t('tower.cmail.switchOff')}
          </button>
        ) : null}
        {on && !row.notTakenSince ? null : (
          <button type="button" data-waits class={`cbtn ${row.state === 'ready' ? 'cbtn--ghost' : 'cbtn--primary'}`} disabled={busy || !listening} onClick={onTest}>
            <Icon name="mail" size={16} /> {t(row.tries ? 'tower.cmail.testAgain' : 'tower.cmail.test')}
          </button>
        )}
        {row.state === 'ready' ? (
          <button type="button" data-waits class="cbtn cbtn--primary" disabled={busy} onClick={() => onSwitch(true)}>
            {t('tower.cmail.switchOn')}
          </button>
        ) : null}
      </div>
      <p class="chint">{t(on ? 'tower.cmail.offMeans' : 'tower.cmail.onMeans', { messages: t('tower.nav.messages') })}</p>
    </section>
  );
}
