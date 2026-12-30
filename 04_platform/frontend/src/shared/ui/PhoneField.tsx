import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useLocale, useT } from '../i18n';
import { Icon } from './Icon';
import { SearchInput } from './SearchInput';
import { Sheet } from './Sheet';
import { countryOfNumber, dialCodeOf, dialCountries, exampleNumber, firstGuess, nationalOf, phoneFrom, rememberCountry, rememberedCountry, visitorCountry } from '../phone/dial';

/** Every country with its code, named in the reader's language and in their order — worked out once a language. */
const listed = new Map<string, Array<{ code: string; label: string }>>();
function countryList(locale: string): Array<{ code: string; label: string }> {
  const kept = listed.get(locale);
  if (kept) return kept;
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames([locale, 'en'], { type: 'region' });
  } catch {
    names = null;
  }
  const list = dialCountries()
    .map((code) => ({ code, name: names?.of(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name, locale))
    .map(({ code, name }) => ({ code, label: `${name} ${dialCodeOf(code)}` }));
  listed.set(locale, list);
  return list;
}

export interface PhoneFieldProps {
  /** On the number's own box, so a label's `for` and every script that types into it still find it. */
  id: string;
  /** The number as the screen keeps it: "+256772123456" once typed, or whatever it was given. */
  value: string;
  /** Told the whole number, its country's code included — never the national part alone. */
  onInput: (number: string) => void;
  disabled?: boolean;
  /** Left out, the country's own example ("0772 123 456" in Uganda) — never one country's shown in every country. */
  placeholder?: string;
  /** `tel` for a person's own number (the phone may offer it); `off` for somebody else's. */
  autoComplete?: string;
  /** The box's style: the apps' `input`, the console's `cinput`. */
  inputClass?: string;
  ariaLabel?: string;
  /** 2026-12-30 — the country what they do here belongs to (an order collected at a shop there): it outranks where they seem to be, never their own choice. */
  country?: string;
  enterKeyHint?: 'done' | 'go' | 'next' | 'search' | 'send';
}

/**
 * A PHONE NUMBER WITH ITS COUNTRY'S CODE BESIDE IT (the user, 2026-10-25: "use the country prefix based on geolocation
 * for UX"). The code starts on the country the person is most likely in (shared/phone/dial.ts — chosen before, else
 * where Cloudflare reads them to be, else the phone's own time zone or language, else Kenya), shows short ("+256") and
 * opens the full list on a tap. The number is typed as at home — "0772 123 456" — and the screen is told the whole of
 * it, "+256772123456", so no server ever guesses which country a number is in. A number typed with its own + moves the
 * code to match.
 */
export function PhoneField({ id, value, onInput, disabled, placeholder, autoComplete = 'tel', inputClass = 'input', ariaLabel, country: belongs, enterKeyHint }: PhoneFieldProps) {
  const t = useT();
  const locale = useLocale();
  const begin = () => countryOfNumber(value) ?? firstGuess(belongs);
  const [country, setCountry] = useState(begin);
  const [text, setText] = useState(() => nationalOf(value, begin()));
  // What this box last told the screen, so a number set from outside (a contact picked, a form cleared) is told apart.
  const told = useRef(value);
  // Once the person has typed or chosen, no later guess moves the code under them.
  const settled = useRef(Boolean(value) || Boolean(rememberedCountry()) || Boolean(belongs));

  useEffect(() => {
    if (value === told.current) return;
    told.current = value;
    const from = countryOfNumber(value, country);
    if (from) setCountry(from);
    setText(nationalOf(value, from ?? country));
  }, [value]);

  // Where Cloudflare reads this visitor to be: asked once a page, and taken only while nothing has been typed or chosen.
  useEffect(() => {
    if (settled.current) return;
    let live = true;
    void visitorCountry().then((there) => {
      if (!live || !there || settled.current) return;
      setCountry(there);
    });
    return () => {
      live = false;
    };
  }, []);

  const tell = (next: string) => {
    told.current = next;
    onInput(next);
  };
  const typed = (raw: string) => {
    settled.current = true;
    setText(raw);
    // A number written whole, with its own +, says its own country: the code follows it.
    const own = countryOfNumber(raw, country);
    if (own && own !== country) setCountry(own);
    tell(phoneFrom(own ?? country, raw));
  };
  const chose = (next: string) => {
    settled.current = true;
    rememberCountry(next);
    setCountry(next);
    if (!text.trim().startsWith('+')) tell(phoneFrom(next, text));
  };

  const options = useMemo(() => countryList(locale), [locale]);
  const code = dialCodeOf(country) ?? '';
  const chosenLabel = options.find((o) => o.code === country)?.label ?? code;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  // A name in the reader's language, or the code with or without its + ("256", "+256").
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query]);

  return (
    <div class={`phonefield${inputClass.split(/\s+/).includes('cinput') ? ' phonefield--console' : ''}`}>
      {/* The number first: a label wrapping the field labels its first control, and that must be the number. The code
          is drawn before it all the same (CSS order). */}
      <input
        id={id}
        class={inputClass}
        type="tel"
        inputMode="tel"
        autocomplete={autoComplete}
        aria-label={ariaLabel}
        value={text}
        disabled={disabled}
        placeholder={placeholder ?? exampleNumber(country)}
        enterkeyhint={enterKeyHint}
        onInput={(e) => typed(e.currentTarget.value)}
      />
      {/* 2026-12-10 — the code opens a sheet, as a phone's own apps do (WhatsApp, Signal, a bank's sign-in): every country by
          name and code, a search that takes either, the one in use ticked. Never the phone's own popup list, which opens off the
          edge at phone width and cannot be searched. */}
      <button
        type="button"
        class="phonefield__code"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${t('common.phone.country')}: ${chosenLabel}`}
        onClick={() => {
          setQuery('');
          setOpen(true);
        }}
      >
        <span aria-hidden="true">{code}</span>
        <Icon name="chevronDown" size={16} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('common.phone.country')}>
        {/* The field stands in a sign-in's form: Enter in the search finds, and never sends the form under the sheet. */}
        <div
          class="choice__search"
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
        >
          <SearchInput value={query} onInput={setQuery} placeholder={t('common.searchOptions')} label={t('common.phone.country')} />
        </div>
        {shown.length ? (
          <div class="optpick__list" role="listbox" aria-label={t('common.phone.country')}>
            {shown.map((o) => (
              <button
                key={o.code}
                type="button"
                role="option"
                aria-selected={o.code === country}
                class={`optpick__row${o.code === country ? ' optpick__row--on' : ''}`}
                onClick={() => {
                  chose(o.code);
                  setOpen(false);
                }}
              >
                <span class="opthelp__text">
                  <span class="opthelp__label">{o.label}</span>
                </span>
                {o.code === country ? <Icon name="check" size={20} class="optpick__tick" /> : null}
              </button>
            ))}
          </div>
        ) : (
          <p class="hint">{t('common.noMatches')}</p>
        )}
      </Sheet>
    </div>
  );
}
