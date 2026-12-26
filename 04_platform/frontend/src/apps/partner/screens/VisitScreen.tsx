import { useEffect, useRef, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { countryNameIn } from '../../../shared/documents/documents';
import { frontDoorUrl } from '../../../shared/frontDoor';
import { HelpLink } from '../../../shared/guide/HelpLink';
import { getLocale, readerLocale, useT, type MessageKey } from '../../../shared/i18n';
import { LOCALE_ENDONYMS } from '../../../shared/i18n/locales';
import { countryOfNumber, dialCountries, firstGuess, visitorCountry } from '../../../shared/phone/dial';
import { BrandMark, Icon, LanguageSwitcher, PhoneField, SearchInput, Sheet, refusalSentence } from '../../../shared/ui';
import type { IconName } from '../../../shared/ui/Icon';
import { applyToBePartner, type PartnerApplied, type PartnerApply } from '../api';
import { APPLY_AT, applyReady, blankApply, type ApplyForm } from '../logic';

/**
 * 2026-12-26 — SEEBUYGET.COM/PARTNER, FOR SOMEBODY WHO IS NOT A PARTNER YET (the owner: "it should run on SeeBuyGet.com/partner because
 * that would allow us to put marketing and informative content specific for partners on the landing page"). What a partner does and earns,
 * how the money runs, what it takes, the questions a company asks first — and a form our staff answer. Somebody who signed in here before,
 * opened the installed app or came by a link of a notice never sees it: the app opens for them as it always did (usePartnerApp.ts).
 *
 * Its words about being a partner are the public page's own (/for/partners/, catalogs/en.for-partners.ts): one text, two addresses.
 */
const say = (part: string) => `pages.for.partners.${part}` as MessageKey;
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

const PARTS: ReadonlyArray<{ icon: IconName; key: 'price' | 'road' | 'pay' }> = [
  { icon: 'edit', key: 'price' },
  { icon: 'route', key: 'road' },
  { icon: 'wallet', key: 'pay' },
];

/** Where the price goes, as a bar in three parts: each has its number, on the bar and beside its words, so no part is told by its colour. */
function PriceSplit() {
  const t = useT();
  return (
    <figure class="pa-split">
      <figcaption class="pa-split__t">{t('partner.land.split.title')}</figcaption>
      <div class="pa-split__bar" aria-hidden="true">
        {range(3).map((i) => (
          <span key={i} class={`pa-split__part pa-split__part--${i}`}>
            {i}
          </span>
        ))}
      </div>
      <ol class="pa-split__list">
        {range(3).map((i) => (
          <li key={i}>
            <b>{t(`partner.land.split.t${i}` as MessageKey)}</b>
            <span>{t(`partner.land.split.d${i}` as MessageKey)}</span>
          </li>
        ))}
      </ol>
      <p class="chint">{t('partner.land.split.note')}</p>
    </figure>
  );
}

/** A country, from the whole list, in a sheet of this page's own. */
function CountryButton({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const t = useT();
  const locale = readerLocale() ?? 'en';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const all = dialCountries()
    .map((code) => ({ code, name: countryNameIn(code, locale) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const shown = q ? all.filter((c) => c.name.toLowerCase().includes(q)) : all;
  return (
    <div class="cfield">
      <span class="cfield__label">{t('partner.land.form.country')}</span>
      <button type="button" class="cselect__btn" aria-haspopup="dialog" aria-expanded={open} aria-label={`${t('partner.land.form.country')}: ${value ? countryNameIn(value, locale) : ''}`} onClick={() => setOpen(true)}>
        <span class="cselect__val">{value ? countryNameIn(value, locale) : t('partner.land.form.choose')}</span>
        <Icon name="chevronRight" size={16} class="cselect__caret" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('partner.land.form.country')}>
        <div
          class="choice__search"
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
        >
          <SearchInput value={query} onInput={setQuery} placeholder={t('common.searchOptions')} label={t('partner.land.form.country')} />
        </div>
        {shown.length ? (
          <div class="optpick__list" role="listbox" aria-label={t('partner.land.form.country')}>
            {shown.map((c) => (
              <button
                key={c.code}
                type="button"
                role="option"
                aria-selected={c.code === value}
                class={`optpick__row${c.code === value ? ' optpick__row--on' : ''}`}
                onClick={() => {
                  onChange(c.code);
                  setQuery('');
                  setOpen(false);
                }}
              >
                <span class="opthelp__text">
                  <span class="opthelp__label">{c.name}</span>
                </span>
                {c.code === value ? <Icon name="check" size={20} class="optpick__tick" /> : null}
              </button>
            ))}
          </div>
        ) : (
          <p class="chint">{t('common.noMatches')}</p>
        )}
      </Sheet>
    </div>
  );
}

/** What was sent, and what happens next — in the form's own place. */
export function AppliedNote({ sent, email }: { sent: PartnerApplied; email: string }) {
  const t = useT();
  return (
    <div class="pa-land__sent" role="status">
      <Icon name="check" size={28} />
      <div>
        <p class="pa-land__sentt">{t('partner.land.sent.title')}</p>
        <p>{t('partner.land.sent.body', { email })}</p>
        <p class="chint">{t('partner.land.sent.reference', { reference: sent.reference })}</p>
      </div>
    </div>
  );
}

/** The form's inside — pure but for what is typed in it, for the test. */
export function ApplyBody({ form, onForm, busy, error, onSend }: { form: ApplyForm; onForm: (p: Partial<ApplyForm>) => void; busy: boolean; error: SbgError | null; onSend: () => void }) {
  const t = useT();
  const missing = applyReady(form);
  return (
    <form
      class="pa-land__form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && !missing) onSend();
      }}
    >
      <label class="cfield">
        <span class="cfield__label">{t('partner.land.form.company')}</span>
        <input class="cinput" maxLength={120} autoComplete="organization" value={form.company} onInput={(e) => onForm({ company: e.currentTarget.value })} />
      </label>
      <CountryButton value={form.country} onChange={(country) => onForm({ country })} />
      <label class="cfield">
        <span class="cfield__label">{t('partner.land.form.contact')}</span>
        <input class="cinput" maxLength={80} autoComplete="name" value={form.contact} onInput={(e) => onForm({ contact: e.currentTarget.value })} />
      </label>
      <label class="cfield">
        <span class="cfield__label">{t('partner.land.form.email')}</span>
        <input class="cinput" type="email" inputMode="email" maxLength={254} autoComplete="email" value={form.email} onInput={(e) => onForm({ email: e.currentTarget.value })} />
      </label>
      <label class="cfield">
        <span class="cfield__label">{t('partner.land.form.phone')}</span>
        <PhoneField id="pa-apply-phone" value={form.phone} onInput={(phone) => onForm({ phone })} inputClass="cinput" />
        <span class="chint">{t('partner.land.form.phoneHint')}</span>
      </label>
      <label class="cfield pa-land__wide">
        <span class="cfield__label">{t('partner.land.form.about')}</span>
        <textarea class="cinput" rows={5} maxLength={2000} value={form.about} onInput={(e) => onForm({ about: e.currentTarget.value })} />
        <span class="chint">{t('partner.land.form.aboutHint')}</span>
      </label>
      {/* Left empty by people; a machine that fills in every field it finds fills this one too, and is thanked and dropped (the server). */}
      <input class="pa-land__trap" name="website" tabIndex={-1} aria-hidden="true" autoComplete="off" value={form.website} onInput={(e) => onForm({ website: e.currentTarget.value })} />
      <div class="pa-land__wide">
        {error ? <p class="cerr">{refusalSentence(error)}</p> : null}
        <button type="submit" class="cbtn cbtn--primary pa-land__cta" disabled={busy || Boolean(missing)}>
          {t('partner.land.form.send')}
        </button>
        {missing ? <p class="chint">{t(missing)}</p> : null}
        <p class="chint">
          {t('partner.land.form.data')} <a href={`${frontDoorUrl()}privacy/`}>{t('partner.land.foot.data')}</a>
        </p>
      </div>
    </form>
  );
}

function Apply() {
  const t = useT();
  const [form, setForm] = useState<ApplyForm>(() => blankApply(firstGuess()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const [sent, setSent] = useState<PartnerApplied | null>(null);
  // The country follows the visitor — where they are read to be, then the number they type — until they choose one themselves.
  const chosen = useRef(false);
  useEffect(() => {
    let live = true;
    void visitorCountry().then((there) => live && there && !chosen.current && setForm((f) => ({ ...f, country: there })));
    return () => {
      live = false;
    };
  }, []);
  const put = (p: Partial<ApplyForm>) => {
    setError(null);
    if (p.country) chosen.current = true;
    const from = p.phone && !chosen.current ? countryOfNumber(p.phone, form.country) : undefined;
    setForm((f) => ({ ...f, ...p, ...(from ? { country: from } : {}) }));
  };
  const send = async () => {
    setBusy(true);
    setError(null);
    const body: PartnerApply = { company: form.company.trim(), country: form.country, contact: form.contact.trim(), email: form.email.trim(), phone: form.phone.trim(), about: form.about.trim(), locale: getLocale(), ...(form.website ? { website: form.website } : {}) };
    const r = await applyToBePartner(body);
    setBusy(false);
    if (r.error || !r.data) return setError(r.error ?? null);
    setSent(r.data);
  };
  return (
    <section class="pa-land__sec" id={APPLY_AT}>
      <h2 class="pa-land__h2">{t(say('cta'))}</h2>
      {sent ? (
        <AppliedNote sent={sent} email={form.email.trim()} />
      ) : (
        <>
          <p class="pa-land__p">{t('partner.land.form.lede')}</p>
          <ApplyBody form={form} onForm={put} busy={busy} error={error} onSend={() => void send()} />
        </>
      )}
    </section>
  );
}

export function VisitScreen({ onSignIn }: { onSignIn: () => void }) {
  const t = useT();
  const [languages, setLanguages] = useState(false);
  const [help, setHelp] = useState(false);
  const site = frontDoorUrl();
  const toForm = () => document.getElementById(APPLY_AT)?.scrollIntoView({ behavior: 'smooth' });
  // The tab says it in the reader's language too; signed in, it is the app's own name.
  const tab = t(say('metaTitle'));
  useEffect(() => {
    document.title = tab;
    return () => void (document.title = 'SeeBuyGet Partner');
  }, [tab]);
  // Sent here for the form itself (`/partner/#apply`, the public page's button): the page is drawn after the browser looked for it.
  useEffect(() => {
    if (location.hash === `#${APPLY_AT}`) document.getElementById(APPLY_AT)?.scrollIntoView();
  }, []);
  return (
    <div class="pa-land">
      <header class="pa-land__mast">
        <a class="pa-land__brand" href={site} aria-label={t('common.frontDoor')} title={t('common.frontDoor')}>
          <BrandMark size={30} />
          <span class="cons__brandname">{t('partner.app.title')}</span>
        </a>
        <span class="pa-land__mastend">
          <button type="button" class="cbtn cbtn--ghost cbtn--sm" aria-label={`${t('common.language')}: ${LOCALE_ENDONYMS[getLocale()]}`} onClick={() => setLanguages(true)}>
            <Icon name="globe" size={16} />
            <span class="pa-land__lang">{LOCALE_ENDONYMS[getLocale()]}</span>
          </button>
          <button type="button" class="cbtn cbtn--primary cbtn--sm" onClick={onSignIn}>
            {t('partner.app.signIn.loginCta')}
          </button>
        </span>
      </header>

      <main>
        <section class="pa-land__hero">
          <div>
            <h1 class="pa-land__title">{t(say('title'))}</h1>
            <p class="pa-land__lede">{t(say('lede'))}</p>
            <p class="pa-land__acts">
              <button type="button" class="cbtn cbtn--primary pa-land__cta" onClick={toForm}>
                {t(say('cta'))}
              </button>
              <button type="button" class="cbtn cbtn--ghost pa-land__cta" onClick={onSignIn}>
                {t('partner.land.already')}
              </button>
            </p>
          </div>
          <PriceSplit />
        </section>

        <section class="pa-land__sec">
          <h2 class="pa-land__h2">{t('partner.land.parts.title')}</h2>
          <ul class="pa-land__cards">
            {PARTS.map((p) => (
              <li key={p.key} class="pa-land__card">
                <Icon name={p.icon} size={26} />
                <h3>{t(`partner.land.parts.${p.key}` as MessageKey)}</h3>
                <p>{t(`partner.land.parts.${p.key}Body` as MessageKey)}</p>
              </li>
            ))}
          </ul>
        </section>

        <div class="pa-land__pair">
          <section class="pa-land__sec">
            <h2 class="pa-land__h2">{t('partner.land.howTitle')}</h2>
            <ol class="pa-land__steps">
              {range(4).map((i) => (
                <li key={i}>{t(say(`step${i}`))}</li>
              ))}
            </ol>
          </section>

          <section class="pa-land__sec">
            <h2 class="pa-land__h2">{t('partner.land.needsTitle')}</h2>
            <ul class="pa-land__needs">
              {range(3).map((i) => (
                <li key={i}>
                  <Icon name="check" size={18} />
                  <span>{t(say(`need${i}`))}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section class="pa-land__sec">
          <h2 class="pa-land__h2">{t('partner.land.asksTitle')}</h2>
          {range(5).map((i) => (
            <details key={i} class="pa-land__qa">
              <summary>{t(say(`q${i}`))}</summary>
              <p>{t(say(`a${i}`))}</p>
            </details>
          ))}
        </section>

        <Apply />
      </main>

      <footer class="pa-land__foot">
        <a href={site}>{t('partner.land.foot.site')}</a>
        <button type="button" onClick={() => setHelp(true)}>
          {t('guide.link')}
        </button>
        <a href={`${site}terms/`}>{t('partner.land.foot.terms')}</a>
        <a href={`${site}privacy/`}>{t('partner.land.foot.data')}</a>
        <a href={`${site}cookies/`}>{t('partner.land.foot.cookies')}</a>
      </footer>
      <HelpLink app="partner" open={help} onOpenChange={setHelp} />
      <Sheet open={languages} onClose={() => setLanguages(false)} title={t('common.language')}>
        <LanguageSwitcher named />
      </Sheet>
    </div>
  );
}
