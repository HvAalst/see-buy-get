import { useEffect, useState } from 'preact/hooks';
import { readerLocale, useT, type MessageKey } from '../../../shared/i18n';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { ctag, type CtagTone } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { publicRequest, type components } from '../../../lib/sbg';
import { businessConfig } from '../api';
import { authoriseBody, authoriseReady, signersFor, type Authorise, type ClearingApi, type MandateAsk, type MandateView } from '../clearing';
import { CountrySelect, useCountryAtlas } from '../../tower/screens/CountrySelect';

/*
 * 2026-12-11 — THE AUTHORISATION FROM TRADER TO CLEARING AGENT (the clearing-agent plan, part 2; the owner, D2). Signed when the
 * first file is appointed, or on its own under Details › Authorisations: direct or indirect representation, the countries, the last
 * valid day, and who signs — one the company record names, or the owner's declaration where it names nobody. The agent accepts it;
 * either side ends it. SeeBuyGet carries it between the two companies and is party to nothing in it.
 */

const atlasApi = { countryCatalogue: () => publicRequest(businessConfig(), '/v1/sbg/country-catalogue') };

const STATE_TONE: Record<MandateView['state'], CtagTone> = { awaiting_signature: 'warn', awaiting_agent: 'info', in_force: 'ok', expired: 'quiet', ended: 'quiet' };

/** Its state in the reader's words. */
export function mandateStateKey(m: Pick<MandateView, 'state'>): MessageKey {
  return `business.mandate.state.${m.state}` as MessageKey;
}

export const dayOf = (ymd: string) => new Date(`${ymd.slice(0, 10)}T12:00:00Z`).toLocaleDateString(readerLocale(), { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * One authorisation as its row shows it: code and state, the other company, the terms, who signed, the fingerprint, and how it
 * ended. The company's own list and the console's read-only list (staff, Businesses) use the same lines.
 */
/** 2026-12-11 — appointed under "warn only", its licence not checked (part 3's weaknesses): kept on the file. */
export type LicenceWaived = components['schemas']['LicenceWaived'];

/**
 * 2026-12-11 — WHAT A FILE'S APPOINTMENT RUNS UNDER, ON THE FILE ITSELF (part 2 said it, part 3's weaknesses built it): the
 * authorisation by its code, where it stands and until when; and, where the agent was appointed under "warn only", that its licence
 * was not checked then. Both companies and staff read the same lines on an import, an export, and a road route's clearer.
 */
export function FileClearingLines({ mandate, waived }: { mandate?: MandateView; waived?: LicenceWaived }) {
  const t = useT();
  if (!mandate && !waived) return null;
  return (
    <>
      {mandate ? (
        <p class="chint">
          <span class={ctag(STATE_TONE[mandate.state])}>{t(mandateStateKey(mandate))}</span> {t('business.mandate.onFile', { code: mandate.code, until: dayOf(mandate.validUntil) })}
        </p>
      ) : null}
      {waived ? <LicenceWaivedLine waived={waived} /> : null}
    </>
  );
}

/** The one line that says an agent was appointed while its licence was not checked, the rule set to warn only. */
export function LicenceWaivedLine({ waived }: { waived: LicenceWaived }) {
  const t = useT();
  return (
    <p class="chint">
      <span class={ctag('warn')}>{t('business.licence.waivedTag')}</span> {t('business.licence.waived', { authority: waived.authority, date: dayOf(waived.at) })}
    </p>
  );
}

export function MandateLines({ m }: { m: MandateView }) {
  const t = useT();
  const w = mandateWords(m, t);
  return (
    <span class="crow__body">
      <span class="crow__top">
        <span class="crow__name mono">{m.code}</span>
        <span class={ctag(w.tone)}>{w.state}</span>
      </span>
      <span class="crow__sub">{w.party}</span>
      <span class="crow__sub">{w.terms}</span>
      <span class="crow__sub">{w.signed}</span>
      {w.fingerprint ? <span class="crow__sub mono" style="overflow-wrap:anywhere">{w.fingerprint}</span> : null}
      {w.ended ? <span class="crow__sub">{w.ended}</span> : null}
    </span>
  );
}

/**
 * 2026-12-25 — WHAT ONE AUTHORISATION SAYS, LINE BY LINE, FOR WHOEVER DRAWS IT. The two companies read it as a card (MandateLines,
 * above); staff read it as a row of a table (the console, Businesses), since the console draws every list of records as a table.
 * One function, so both always say the same. `day` writes a day: the reader's own way here, the console passes its notation.
 */
export function mandateWords(m: MandateView, t: ReturnType<typeof useT>, day: (ymd: string) => string = dayOf) {
  return {
    tone: STATE_TONE[m.state],
    state: t(mandateStateKey(m)),
    party: t(m.you === 'agent' ? 'business.mandate.from' : 'business.mandate.to', { name: m.you === 'agent' ? m.traderName : m.agentName }),
    terms: termsLine(m, t, day),
    signed:
      m.signingRule === 'declared'
        ? t('business.mandate.signedDeclared', { name: m.signatures[0]?.name ?? '' })
        : t('business.mandate.signedBy', { names: m.signatures.map((s) => s.as ?? s.name).join(', ') }),
    fingerprint: m.fingerprint ? t('business.mandate.fingerprint', { fp: m.fingerprint }) : '',
    ended: m.endedAt ? t('business.mandate.endedOn', { day: day(m.endedAt), why: m.endReason ?? '' }) : '',
  };
}

/** What it says, in one line: the kind of representation, where, and until when. */
function termsLine(m: MandateView, t: ReturnType<typeof useT>, day: (ymd: string) => string = dayOf): string {
  return t('business.mandate.terms', {
    representation: t(m.representation === 'direct' ? 'business.mandate.direct' : 'business.mandate.indirect'),
    countries: m.countries.join(', '),
    until: day(m.validUntil),
  });
}

/**
 * THE STEP BETWEEN CHOOSING AN AGENT AND APPOINTING IT. Where an authorisation already covers the agent in this country, it says
 * which, and the appointment runs under it; otherwise the owner signs one here — with an appointment only somebody who signs alone,
 * since an appointment cannot wait for a second person.
 */
export function AuthoriseStep(p: {
  clearing: ClearingApi;
  agent: { id: string; name: string };
  /** The file's country: what the authorisation covers. Absent on its own, where the countries are chosen. */
  country?: string;
  /** With an appointment: one signer, now. On its own: two may sign jointly. */
  inline: boolean;
  /** 2026-12-29 — in a slide-up whose title names the agent already: its own heading left out, and the country it starts on. */
  inSheet?: boolean;
  startCountry?: string;
  busy: boolean;
  onSign: (authorise: Authorise | undefined) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [ask, setAsk] = useState<MandateAsk | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<{ representation: Authorise['representation'] | ''; signAs: string; declare: boolean; validUntil: string; countries: string[] }>({ representation: '', signAs: '', declare: false, validUntil: '', countries: p.country ? [p.country] : p.startCountry ? [p.startCountry] : [] });
  const atlas = useCountryAtlas(p.country ? null : atlasApi);
  useEffect(() => {
    void p.clearing.mandateAsk(p.agent.id, p.country).then((r) => (r.error ? setError(refusalSentence(r.error)) : setAsk(r.data ?? null)));
  }, [p.agent.id, p.country]);
  if (error) return <p class="cerr"><Abbreviated text={error} /></p>;
  if (!ask) return null;
  const signers = signersFor(ask, p.inline);
  const send = () => {
    const body = authoriseBody(ask, form);
    p.onSign(body && !p.country ? { ...body, countries: form.countries } : body);
  };
  const cancel = (
    <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={p.onCancel}>
      {t('business.mandate.cancel')}
    </button>
  );
  if (ask.covering) {
    return (
      <div class="cons__caveat">
        <span>{t('business.mandate.covering', { code: ask.covering.code, agent: p.agent.name, terms: termsLine(ask.covering, t) })}</span>
        <div class="twr-panelend">
          {cancel}
          <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={p.busy} onClick={() => p.onSign(undefined)}>
            {t('business.mandate.appoint')}
          </button>
        </div>
      </div>
    );
  }
  if (!ask.maySign) return <div class="cons__caveat"><span>{t('business.mandate.ownerOnly', { agent: p.agent.name })}</span>{cancel}</div>;
  if (p.inline && ask.signers.length && !signers.length) return <div class="cons__caveat"><span>{t('business.mandate.jointlyFirst', { agent: p.agent.name })}</span>{cancel}</div>;
  const ready = authoriseReady(ask, form, p.inline) && (Boolean(p.country) || form.countries.length > 0);
  return (
    <div class="twr-knobs__row">
      {p.inSheet ? null : <h3 class="cons__sub">{t('business.mandate.signTitle', { agent: p.agent.name })}</h3>}
      <p class="chint">{t('business.mandate.signLede')}</p>
      <div class="cfield">
        <span class="cfield__label">{t('business.mandate.representation')}</span>
        <div class="twr-panelend">
          {(['direct', 'indirect'] as const).map((r) => (
            <button key={r} type="button" aria-pressed={form.representation === r} class={`cbtn cbtn--sm ${form.representation === r ? 'cbtn--on' : 'cbtn--ghost'}`} onClick={() => setForm({ ...form, representation: r })}>
              {t(r === 'direct' ? 'business.mandate.direct' : 'business.mandate.indirect')}
            </button>
          ))}
        </div>
        {/* 2026-12-29 — both, until one is chosen: one alone read as if it were chosen already. */}
        {form.representation === 'indirect' ? null : <span class="chint">{t('business.mandate.directHint')}</span>}
        {form.representation === 'direct' ? null : <span class="chint">{t('business.mandate.indirectHint')}</span>}
      </div>
      {p.country ? null : (
        <CountrySelect value={form.countries[0] ?? ''} onChange={(c) => setForm({ ...form, countries: c ? [c] : [] })} label={t('business.mandate.country')} options={atlas} />
      )}
      {signers.length ? (
        <div class="cfield">
          <span class="cfield__label">{t('business.mandate.signAs')}</span>
          <div class="twr-panelend">
            {signers.map((s) => (
              <button key={s.name} type="button" aria-pressed={form.signAs === s.name} class={`cbtn cbtn--sm ${form.signAs === s.name ? 'cbtn--on' : 'cbtn--ghost'}`} onClick={() => setForm({ ...form, signAs: s.name })}>
                {s.name}
              </button>
            ))}
          </div>
          <span class="chint">{t('business.mandate.signAsHint')}</span>
        </div>
      ) : (
        <label class="cfield--check">
          <input type="checkbox" checked={form.declare} onChange={() => setForm({ ...form, declare: !form.declare })} />
          <span>{t('business.mandate.declare')}</span>
        </label>
      )}
      <label class="cfield">
        <span class="cfield__label">{t('business.mandate.validUntil')}</span>
        <input class="cinput" type="date" value={form.validUntil} onInput={(e) => setForm({ ...form, validUntil: (e.target as HTMLInputElement).value })} />
        <span class="chint">{t('business.mandate.validUntilHint')}</span>
      </label>
      <div class="twr-panelend">
        {cancel}
        <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={p.busy || !ready} onClick={send}>
          {t(p.inline ? 'business.mandate.signAndAppoint' : 'business.mandate.sign')}
        </button>
      </div>
    </div>
  );
}
