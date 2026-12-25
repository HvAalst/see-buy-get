import { useCallback, useEffect, useState } from 'preact/hooks';
import { readerLocale, useT, type MessageKey } from '../../../shared/i18n';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ctag, type CtagTone } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { countryNameIn } from '../../../shared/documents/documents';
import type { BusinessClient } from '../api';
import type { LicenceAsked, LicenceView } from '../clearing';

/*
 * 2026-12-11 — BUSINESS DETAILS › CLEARING LICENCES (the clearing-agent plan, part 3; D1, D4). Where a country lets only a licensed
 * agent clear, the agent records its licence here; two members of SeeBuyGet staff check it against the authority's own list. It
 * reads what was checked, against which list and when — "SeeBuyGet staff", never a name — and whether traders can appoint it there
 * now. A renewal is recorded beside the one that runs and checked by two again; the old one keeps running until it is, so the agent
 * is never locked out by renewing in time. A bell 30 and 7 days before the last day asks for it. Files under way carry on.
 */

const STATE_TONE: Record<LicenceView['state'], CtagTone> = { declared: 'warn', checking: 'info', checked: 'ok', not_found: 'danger', suspended: 'danger', expired: 'quiet' };

/** Its state in the reader's words. */
export function licenceStateKey(l: Pick<LicenceView, 'state'>): MessageKey {
  return `business.licence.state.${l.state}` as MessageKey;
}

const dayOf = (v: string) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T12:00:00Z` : v).toLocaleDateString(readerLocale(), { day: 'numeric', month: 'short', year: 'numeric' });
const countryOf = (code: string) => countryNameIn(code, readerLocale() ?? 'en');

/** What the form sends, or nothing while it is not complete: a country asked, a number, and a day where that country's runs out. */
export function licenceBody(asked: LicenceAsked[], form: { country: string; number: string; validUntil: string }): { country: string; number: string; validUntil?: string } | undefined {
  const c = asked.find((a) => a.country === form.country);
  const number = form.number.trim();
  if (!c || number.length < 3) return undefined;
  if (c.dated && !/^\d{4}-\d{2}-\d{2}$/.test(form.validUntil)) return undefined;
  return { country: c.country, number, ...(c.dated ? { validUntil: form.validUntil } : {}) };
}

/** The lines of one licence: who issues it, the number and day, what was checked or why not, and whether it may be appointed. */
export function LicenceLines({ l }: { l: LicenceView }) {
  const t = useT();
  const w = licenceParts(l, t);
  return (
    <span class="crow__body">
      <span class="crow__top">
        <span class="crow__name">{w.country}</span>
        <span class={ctag(w.tone)}>{w.state}</span>
      </span>
      <span class="crow__sub">{w.authority}</span>
      <span class="crow__sub mono">{w.number}</span>
      {w.outcome ? <span class="crow__sub">{w.outcome}</span> : null}
      <span class="chint">{w.may}</span>
      {/* 2026-12-11 — its last day near, with nothing recorded to follow it: said, with what to do (part 3's weaknesses). */}
      {w.runsOut ? (
        <span class="crow__sub">
          <span class={ctag('warn')}>{t('business.licence.runsOutTag')}</span> {w.runsOut}
        </span>
      ) : null}
      {/* The renewed one recorded early: it waits for its two checks while this one runs, then takes its place. */}
      {w.renewal ? (
        <span class="crow__sub">
          <span class={ctag(w.renewal.tone)}>{w.renewal.state}</span> {w.renewal.line}
        </span>
      ) : null}
    </span>
  );
}

/**
 * 2026-12-25 — WHAT ONE LICENCE SAYS, LINE BY LINE, FOR WHOEVER DRAWS IT. The agent reads it as a card (LicenceLines, above); staff
 * read it as a row of a table (the console, a company's page), since the console draws every list of records as a table. One
 * function, so both always say the same. `day` writes a day: the reader's own way here, the console passes its notation.
 */
export function licenceParts(l: LicenceView, t: ReturnType<typeof useT>, day: (v: string) => string = dayOf) {
  const lastFound = [...l.checks].reverse().find((k) => k.outcome === 'not_found');
  const country = countryOf(l.country);
  const numberOf = (x: { number: string; validUntil?: string }) => (x.validUntil ? t('business.licence.untilLine', { number: x.number, until: day(x.validUntil) }) : x.number);
  return {
    country,
    tone: STATE_TONE[l.state],
    state: t(licenceStateKey(l)),
    authority: t('business.licence.authorityLine', { authority: l.authority }),
    number: numberOf(l),
    // What was checked, or why it does not count: one of these, by its state.
    outcome:
      l.state === 'checked' && l.checkedAt
        ? t('business.licence.checkedLine', { authority: l.authority, date: day(l.checkedAt) })
        : l.state === 'not_found' && lastFound
          ? t('business.licence.notFoundLine', { authority: l.authority, source: lastFound.source })
          : l.state === 'suspended' && l.suspended
            ? t('business.licence.suspendedLine', { authority: l.authority, date: day(l.suspended.at), reason: l.suspended.reason, source: l.suspended.source })
            : '',
    may: t(l.mayClear ? 'business.licence.mayClear' : 'business.licence.mayNot', { country }),
    runsOut: l.daysLeft !== undefined && l.validUntil ? t('business.licence.runsOut', { until: day(l.validUntil) }) : '',
    renewal: l.renewal
      ? {
          tone: STATE_TONE[l.renewal.state],
          state: t(licenceStateKey(l.renewal)),
          line: t(l.renewal.state === 'not_found' ? 'business.licence.renewalNotFound' : 'business.licence.renewal', { line: numberOf(l.renewal) }),
        }
      : null,
  };
}

/** Shown to a business that says it clears, or that recorded a licence before (appointed without saying so). */
export function LicencesPanel({ client, mayAct, agent }: { client: BusinessClient | null; mayAct: boolean; agent: boolean }) {
  const t = useT();
  const [list, setList] = useState<{ items: LicenceView[]; asked: LicenceAsked[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<{ country: string; number: string; validUntil: string } | null>(null);
  const load = useCallback(async () => {
    if (!client) return;
    const r = await client.clearing.licences();
    if (r.error) return setError(refusalSentence(r.error));
    setList(r.data ?? { items: [], asked: [] });
  }, [client]);
  useEffect(() => void load(), [load]);
  if (!client || !list) return error ? <p class="cerr"><Abbreviated text={error} /></p> : null;
  // Nothing to say to a business that does not clear and recorded nothing, or where no country asks one.
  if (!list.items.length && (!agent || !list.asked.length)) return null;
  const body = form ? licenceBody(list.asked, form) : undefined;
  const chosen = form ? list.asked.find((a) => a.country === form.country) : undefined;
  const send = async () => {
    if (!body) return;
    setBusy(true);
    setError(null);
    const r = await client.clearing.declareLicence(body);
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error));
    setForm(null);
    await load();
  };
  const start = (country = list.asked[0]?.country ?? '') => setForm({ country, number: '', validUntil: '' });
  return (
    <section class="cons__panel" id="licences">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('business.licence.title')}</span>
        {mayAct && !form && list.asked.length ? (
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => start()}>
            {t('business.licence.new')}
          </button>
        ) : null}
      </div>
      <p class="chint">{t('business.licence.lede')}</p>
      {form ? (
        <div class="twr-knobs__row">
          <div class="cfield">
            <span class="cfield__label">{t('business.licence.country')}</span>
            <div class="twr-panelend" style="justify-content:flex-start;flex-wrap:wrap">
              {list.asked.map((a) => (
                <button key={a.country} type="button" aria-pressed={form.country === a.country} class={`cbtn cbtn--sm ${form.country === a.country ? 'cbtn--on' : 'cbtn--ghost'}`} onClick={() => setForm({ ...form, country: a.country })}>
                  {countryOf(a.country)}
                </button>
              ))}
            </div>
            {chosen ? (
              <span class="chint">
                {t('business.licence.authorityLine', { authority: chosen.authority })}
                {' · '}
                {chosen.list ? (
                  <a href={chosen.list} target="_blank" rel="noopener noreferrer">
                    {t('business.licence.list')}
                  </a>
                ) : (
                  t('business.licence.noList')
                )}
              </span>
            ) : null}
          </div>
          <label class="cfield">
            <span class="cfield__label">{t(chosen?.kind === 'eori' ? 'business.licence.numberEori' : 'business.licence.number')}</span>
            <input class="cinput mono" value={form.number} maxLength={40} onInput={(e) => setForm({ ...form, number: (e.target as HTMLInputElement).value })} />
          </label>
          {chosen?.dated !== false ? (
            <label class="cfield">
              <span class="cfield__label">{t('business.licence.validUntil')}</span>
              <input class="cinput" type="date" value={form.validUntil} onInput={(e) => setForm({ ...form, validUntil: (e.target as HTMLInputElement).value })} />
              <span class="chint">{t('business.licence.validUntilHint')}</span>
            </label>
          ) : null}
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setForm(null)}>
              {t('business.licence.cancel')}
            </button>
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy || !body} onClick={() => void send()}>
              {t('business.licence.save')}
            </button>
          </div>
        </div>
      ) : null}
      {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
      {list.items.length ? (
        <div class="crows">
          {list.items.map((l) => (
            <div class="crow" key={l.licenceId}>
              <LicenceLines l={l} />
              {mayAct && !form && l.state !== 'suspended' && list.asked.some((a) => a.country === l.country) ? (
                <span class="twr-panelend">
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => start(l.country)}>
                    {t('business.licence.renew')}
                  </button>
                </span>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <p class="chint">{t('business.licence.none')}</p>
      )}
    </section>
  );
}
