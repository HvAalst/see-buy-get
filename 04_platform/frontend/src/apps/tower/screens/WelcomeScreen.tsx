import { Abbreviated } from '../../../shared/ui/Abbr';
import { useEffect, useState } from 'preact/hooks';
import { BrandMark, refusalSentence } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { companyLinkCheck, companyLinkPassword, staffWelcome, staffWelcomeCheck } from '../api';
import { passwordBlocker } from '../staff';
import { PromiseLines } from './StaffPromise';
import type { Result, SbgError } from '../../../lib/sbg';

/**
 * A NEW MEMBER OF STAFF CHOOSES THEIR OWN PASSWORD.
 *
 * They arrive by the link they were emailed — and by nothing else: no colleague was ever shown a password for them,
 * so there is none to be handed over, read over a shoulder or kept. The link works once, for two days.
 *
 * The screen first asks the server whose link it is, and shows the name and the address: somebody who was forwarded
 * the email sees that it is not theirs before they type anything. A link that was used, has lapsed or was replaced
 * says so and offers the way to the sign-in.
 *
 * 2026-12-25 — A COMPANY'S ADMINISTRATOR comes the same way (`kind="company"`): by the link in their first email, or by
 * the one "Forgot your password?" sent. The screen says which company the sign-in is for. A member of staff who forgot
 * theirs comes by the staff link too (`first: false`). A dead link of either sends them to the sign-in, where a new one is
 * asked for.
 *
 * 2027-01-01 — A NEW MEMBER OF STAFF is asked six digits as well, which a colleague tells them: an address typed one letter wrong made whoever
 * reads that mailbox one of us. Above the password, since without them nothing else here is of use; and under it what they promise of what they
 * will see, with their own name typed for it. A forgotten password asks neither again.
 */
export function WelcomeScreen({ token, onDone, onLeave, kind = 'staff' }: { token: string; onDone: (email: string) => void; onLeave: () => void; kind?: 'staff' | 'company' }) {
  const t = useT();
  const company = kind === 'company';
  const [who, setWho] = useState<{ email: string; name: string; company?: string; first?: boolean; code?: boolean } | null>(null);
  // The link itself opens nothing any more: the server's own words.
  const [dead, setDead] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let gone = false;
    const asked: Promise<Result<{ email: string; name: string; company?: string; first?: boolean; code?: boolean }>> = company ? companyLinkCheck(token) : staffWelcomeCheck(token);
    void asked.then((r) => {
      if (gone) return;
      if (r.error || !r.data) setDead(deadWords(r.error));
      else setWho(r.data);
    });
    return () => {
      gone = true;
    };
  }, [token]);

  // A dead link is said in the reader's language, with where the new one is asked for; any other refusal in the server's words.
  const deadWords = (error: SbgError | null | undefined): string => {
    if (!error || error.code === 'WINDOW_EXPIRED') return t('tower.welcome.dead');
    return refusalSentence(error) || t('tower.welcome.deadTitle');
  };

  const asksCode = !company && Boolean(who?.code);
  const promises = !company && who?.first !== false;

  const submit = async (e: Event) => {
    e.preventDefault();
    const digits = code.replace(/\D/g, '');
    if (asksCode && digits.length !== 6) return setError(t('tower.welcome.needCode'));
    const blocker = passwordBlocker(password, again);
    if (blocker) return setError(t(blocker));
    if (promises && name.trim().length < 2) return setError(t('tower.welcome.needName'));
    setBusy(true);
    setError(null);
    const r = await (company ? companyLinkPassword(token, password) : staffWelcome(token, password, { ...(asksCode ? { code: digits } : {}), ...(promises ? { signedAs: name.trim() } : {}) }));
    setBusy(false);
    if (r.error) {
      // The link is spent or has lapsed: nothing typed here can help. Anything else is about the password, and the link still works.
      if (r.error.code === 'WINDOW_EXPIRED' || r.error.code === 'INVALID_STATE') return setDead(deadWords(r.error));
      return setError(refusalSentence(r.error));
    }
    onDone(r.data?.email ?? who?.email ?? '');
  };

  return (
    <div class="twr-signin" data-choose-password={kind}>
      <div class="twr-signin__card">
        <div class="twr-signin__brand">
          <BrandMark size={34} />
          <span class="cons__brandname">{t('tower.appTitle')}</span>
        </div>

        {dead ? (
          <>
            <h1 class="cons__title">{t('tower.welcome.deadTitle')}</h1>
            <p class="cons__lede">{dead}</p>
            <button type="button" class="cbtn cbtn--primary" style="margin-top:14px" onClick={onLeave}>
              {t('tower.welcome.toSignIn')}
            </button>
          </>
        ) : !who ? (
          <p class="cons__lede" aria-busy="true">
            {t('tower.welcome.checking')}
          </p>
        ) : (
          <form onSubmit={submit}>
            <h1 class="cons__title">{t(who.first === false ? 'tower.welcome.titleNew' : 'tower.welcome.title')}</h1>
            <p class="cons__lede">
              {company
                ? t(who.first === false ? 'tower.welcome.ledeForgot' : 'tower.welcome.ledeCompany', { name: who.name, company: who.company ?? '' })
                : t(who.first === false ? 'tower.welcome.ledeForgotStaff' : 'tower.welcome.lede', { name: who.name })}
            </p>
            <p class="twr-signin__who">
              <span class="ctbl__mono">{who.email}</span>
            </p>
            {/* Named for a password manager: this is the sign-in it will be asked to fill next. */}
            <input type="email" name="username" autocomplete="username" value={who.email} readOnly hidden />
            {asksCode ? (
              <label class="cfield">
                <span class="cfield__label">{t('tower.welcome.code')}</span>
                <input id="welcome-code" class="cinput twr-codebox" dir="ltr" inputMode="numeric" autoComplete="off" maxLength={7} value={code} onInput={(e) => setCode(e.currentTarget.value)} />
                <span class="chint">{t('tower.welcome.codeHint')}</span>
              </label>
            ) : null}
            <label class="cfield">
              <span class="cfield__label">{t('tower.welcome.password')}</span>
              <input class="cinput" type="password" name="new-password" value={password} autocomplete="new-password" onInput={(e) => setPassword((e.target as HTMLInputElement).value)} />
              <span class="chint">{t('tower.welcome.hint')}</span>
            </label>
            <label class="cfield">
              <span class="cfield__label">{t('tower.welcome.again')}</span>
              <input class="cinput" type="password" name="new-password-again" value={again} autocomplete="new-password" onInput={(e) => setAgain((e.target as HTMLInputElement).value)} />
            </label>

            {promises ? (
              <fieldset class="twr-promise__box">
                <legend>{t('tower.promise.title')}</legend>
                <PromiseLines />
                <label class="cfield">
                  <span class="cfield__label">{t('tower.promise.name')}</span>
                  <input id="welcome-name" class="cinput" dir="auto" autoComplete="off" maxLength={120} placeholder={who.name} value={name} onInput={(e) => setName(e.currentTarget.value)} />
                </label>
              </fieldset>
            ) : null}

            {error ? <p class="cerr" role="alert"><Abbreviated text={error} /></p> : null}

            <button type="submit" class="cbtn cbtn--primary" disabled={busy} style="margin-top:8px">
              {t(promises ? 'tower.welcome.ctaPromise' : 'tower.welcome.cta')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
