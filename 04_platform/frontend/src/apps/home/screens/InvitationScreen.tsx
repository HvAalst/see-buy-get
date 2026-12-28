import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from '../../../shared/ui';
import { formatDate, useLocale, useT, type MessageKey } from '../../../shared/i18n';
import { countryNameIn } from '../../../shared/documents/documents';
import { codeFrom, codeSaid, dropInvitation, heldInvitation, keepInvitation, readInvitation, type InvitationView } from '../../../shared/invitation';
import { HELP_PATH } from '../help';
import '../pages.css';
import './invitation.css';

/**
 * 2026-12-28 — AN INVITATION TO A CONTRACT (the owner: "build the invitation link both directions. Make the invitation attractive with
 * images, how it works, the name of the inviter and mention the docs that are needed and that SBG will check it before they can go live").
 *
 * One page for both ways: a business that wants its carrier here, and a fleet that offers a contract to whoever it carries for. It says
 * who asks and that our staff checked them, how it goes on, the papers to have ready, what we check, and what neither side ever sees of
 * the other. Its button leads to the sign-up or the app, where the code is found again (shared/invitation.ts): nobody types it.
 *
 * It is opened from a chat by somebody who may never have heard of us, so it says what it is not, too: a link that is over or used is
 * told as that, with what to do, and nobody is asked for anything here but the code itself, where the link brought none.
 *
 * The page is built with no invitation in it and read in the browser; it is kept out of search engines (prerender.tsx, `noindex`).
 */
const IMG = '/img/landing/';

type Phase = { at: 'start' } | { at: 'ask'; wrong?: 'gone' | 'away' } | { at: 'read'; view: InvitationView; code: string };

interface Step {
  img: string;
  title: MessageKey;
  text: MessageKey;
}
const STEPS: Record<InvitationView['kind'], readonly Step[]> = {
  carrier: [
    { img: 'invite-signup', title: 'home.invitation.carrier.cta', text: 'home.invitation.carrier.s1d' },
    { img: 'trust-id', title: 'home.invitation.carrier.s2', text: 'home.invitation.carrier.s2d' },
    { img: 'invite-contract', title: 'home.invitation.carrier.s3', text: 'home.invitation.carrier.s3d' },
    { img: 'invite-loads', title: 'home.invitation.carrier.s4', text: 'home.invitation.carrier.s4d' },
  ],
  contract: [
    { img: 'invite-signup', title: 'home.invitation.contract.s1', text: 'home.invitation.contract.s1d' },
    { img: 'invite-contract', title: 'home.invitation.contract.s2', text: 'home.invitation.contract.s2d' },
    { img: 'trust-id', title: 'home.invitation.contract.s3', text: 'home.invitation.contract.s3d' },
    { img: 'invite-loads', title: 'home.invitation.contract.s4', text: 'home.invitation.contract.s4d' },
  ],
};
const PAPERS: Record<InvitationView['kind'], readonly MessageKey[]> = {
  carrier: ['home.fleet.papers.registration', 'home.fleet.papers.licence', 'home.fleet.papers.ownerId', 'home.fleet.papers.address'],
  contract: ['home.invitation.contract.p1', 'home.invitation.contract.p2'],
};
const YOURS: Record<InvitationView['kind'], readonly MessageKey[]> = {
  carrier: ['home.invitation.yours.price', 'home.invitation.yours.apart', 'home.invitation.yours.end', 'home.invitation.carrier.sees'],
  contract: ['home.invitation.yours.price', 'home.invitation.yours.apart', 'home.invitation.yours.end', 'home.invitation.contract.sees'],
};
/** Where each goes on: the fleet's sign-up on this site, or the app of whoever is in already. */
const GO = { carrier: '/?join=fleet', fleetApp: '/fleet/', contract: '/business/' } as const;

export function InvitationScreen() {
  const t = useT();
  const [phase, setPhase] = useState<Phase>({ at: 'start' });
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  const look = async (code: string) => {
    setBusy(true);
    const r = await readInvitation(code);
    setBusy(false);
    if ('view' in r) {
      if (r.view.state === 'open') keepInvitation(r.view.kind, code);
      else if (heldInvitation(r.view.kind) === code) dropInvitation();
      // The address says which one is open, so that a reload shows it again.
      if (codeFrom(new URLSearchParams(location.search).get('code')) !== code) history.replaceState(history.state, '', `${location.pathname}?code=${codeSaid(code)}`);
      return setPhase({ at: 'read', view: r.view, code });
    }
    setTyped(codeSaid(code));
    setPhase({ at: 'ask', wrong: 'gone' in r ? 'gone' : 'away' });
  };

  // The code in the link; without one, the invitation opened here before (another language's page has none in its address).
  useEffect(() => {
    const given = new URLSearchParams(location.search).get('code');
    const code = given ? codeFrom(given) : (heldInvitation('carrier') ?? heldInvitation('contract'));
    if (code) void look(code);
    else {
      setTyped(given ?? '');
      setPhase({ at: 'ask', ...(given ? { wrong: 'gone' as const } : {}) });
    }
    // Once, as the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase.at === 'read') return <Invitation view={phase.view} code={phase.code} />;
  const code = codeFrom(typed);
  return (
    <article class="land pg inv">
      <header class="pg__head inv__head">
        <div>
          <h1 class="land__title">{t('home.invitation.title')}</h1>
          <p class="land__lede" role="status">
            {t(phase.at === 'start' ? 'home.invitation.reading' : 'home.invitation.lede')}
          </p>
        </div>
        <Picture />
      </header>
      {phase.at === 'ask' ? (
        <form
          class="inv__ask"
          onSubmit={(e) => {
            e.preventDefault();
            if (code && !busy) void look(code);
          }}
        >
          {phase.wrong ? (
            <p class="inv__said" role="alert">
              <b>{t(phase.wrong === 'gone' ? 'home.invitation.gone' : 'home.invitation.away')}</b> {t(phase.wrong === 'gone' ? 'home.invitation.goneNote' : 'home.invitation.awayNote')}
            </p>
          ) : null}
          <label class="land__tracklabel" for="inv-code">
            {t('home.invitation.code')}
          </label>
          <div class="land__trackrow">
            <input id="inv-code" class="input inv__code" maxLength={200} autocomplete="off" autocapitalize="characters" spellcheck={false} placeholder="ABCDE-FGHJK" value={typed} onInput={(e) => setTyped(e.currentTarget.value)} />
            <button type="submit" class="btn btn--primary land__trackgo" disabled={!code || busy}>
              {t('home.invitation.open')}
            </button>
          </div>
          <p class="land__fine">{t('home.invitation.codeHint')}</p>
        </form>
      ) : null}
    </article>
  );
}

function Picture() {
  const t = useT();
  return <img class="inv__img" src={`${IMG}invite.svg`} width={400} height={214} alt={t('home.invitation.imageAlt')} />;
}

function Invitation({ view, code }: { view: InvitationView; code: string }) {
  const t = useT();
  const locale = useLocale();
  const { from, to, kind } = view;
  const title = useRef<HTMLHeadingElement>(null);
  // A screen reader hears who it is from as soon as it is known.
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  const country = view.fromCountry ? countryNameIn(view.fromCountry, locale) : '';
  const open = view.state === 'open';
  const days =
    view.startsOn && view.endsOn
      ? t('home.invitation.contract.fromTo', { from: formatDate(view.startsOn), to: formatDate(view.endsOn) })
      : view.startsOn
        ? t('home.invitation.contract.starts', { from: formatDate(view.startsOn) })
        : view.endsOn
          ? t('home.invitation.contract.ends', { to: formatDate(view.endsOn) })
          : '';
  const act = (
    <div class="land__cta inv__acts">
      <a class="btn btn--primary land__primary" href={kind === 'carrier' ? GO.carrier : GO.contract} data-tap={kind === 'carrier' ? 'join-fleet' : 'business'}>
        {t(kind === 'carrier' ? 'home.invitation.carrier.cta' : 'home.invitation.contract.cta')}
        <Icon name="chevronRight" size={20} class="btn__chev" />
      </a>
      {kind === 'carrier' ? (
        <a class="land__link" href={GO.fleetApp} data-tap="signin">
          <Icon name="truck" size={18} />
          {t('home.invitation.carrier.signin')}
        </a>
      ) : null}
    </div>
  );
  return (
    <article class="land pg inv">
      <header class="pg__head inv__head">
        <div>
          <h1 class="land__title" ref={title} tabIndex={-1}>
            {t(kind === 'carrier' ? 'account.invitation.carrier' : 'account.invitation.contract', { from })}
          </h1>
          <p class="inv__who">
            {country ? <span>{country}</span> : null}
            <span class="inv__tick">
              <Icon name="check" size={18} />
              {t('home.invitation.checked')}
            </span>
          </p>
          {open ? (
            <>
              <p class="land__lede">{t(kind === 'carrier' ? 'home.invitation.carrier.lede' : 'home.invitation.contract.lede', { from, to })}</p>
              {view.reference || days ? (
                <p class="inv__paper">
                  {view.reference ? <b>{t('home.invitation.contract.reference', { reference: view.reference })}</b> : null}
                  {days ? <span>{days}</span> : null}
                </p>
              ) : null}
              {act}
              <p class="land__fine">{t('home.invitation.until', { date: formatDate(view.until) })}</p>
            </>
          ) : (
            <p class="inv__said" role="status">
              <b>{t(view.state === 'used' ? 'home.invitation.used' : 'home.invitation.ended', { date: formatDate(view.until) })}</b> {t(view.state === 'used' ? 'home.invitation.usedNote' : 'home.invitation.endedNote', { from })}
            </p>
          )}
          {!open ? (
            <p class="pg__links">
              <a class="land__link" href={kind === 'carrier' ? GO.fleetApp : GO.contract} data-tap="signin">
                {t(kind === 'carrier' ? 'home.invitation.carrier.signin' : 'home.invitation.contract.signin')}
                <Icon name="chevronRight" size={18} />
              </a>
            </p>
          ) : null}
        </div>
        <Picture />
      </header>

      {open ? (
        <>
          <section class="land__sec">
            <h2 class="land__h2">{t('home.invitation.how')}</h2>
            <ol class="land__steps inv__steps">
              {STEPS[kind].map((s, i) => (
                <li key={s.title} class="land__step">
                  <img src={`${IMG}${s.img}.svg`} width={160} height={120} alt="" loading="lazy" />
                  <span class="land__stepn" aria-hidden="true">
                    {i + 1}
                  </span>
                  <h3 class="land__h3">{t(s.title, { from })}</h3>
                  <p class="land__p">{t(s.text, { from })}</p>
                </li>
              ))}
            </ol>
          </section>

          <section class="land__sec">
            <h2 class="land__h2">{t('home.invitation.needs')}</h2>
            <p class="land__p">{t('home.invitation.photo')}</p>
            <ul class="inv__papers">
              {PAPERS[kind].map((p) => (
                <li key={p}>
                  <Icon name="paper" size={20} />
                  <span>{t(p)}</span>
                </li>
              ))}
            </ul>
            <p class="land__fine">{t(kind === 'carrier' ? 'home.invitation.carrier.needsLater' : 'home.invitation.contract.needsLater')}</p>
          </section>

          <section class="land__sec">
            <div class="inv__check">
              <img src={`${IMG}trust-id.svg`} width={96} height={72} alt="" loading="lazy" />
              <div>
                <h2 class="land__h2">{t(kind === 'carrier' ? 'home.invitation.carrier.checkTitle' : 'home.invitation.contract.checkTitle')}</h2>
                <p class="land__p">{t(kind === 'carrier' ? 'home.invitation.carrier.check' : 'home.invitation.contract.check', { from })}</p>
                <p class="land__p">{t('home.invitation.checkedToo', { from })}</p>
              </div>
            </div>
          </section>

          <section class="land__sec">
            <h2 class="land__h2">{t('home.invitation.yours')}</h2>
            <ul class="pg__list">
              {YOURS[kind].map((y) => (
                <li key={y}>{t(y, { from })}</li>
              ))}
            </ul>
          </section>

          <section class="land__sec">
            <h2 class="land__h2">{t('home.invitation.doubt', { from })}</h2>
            <p class="land__p">{t('home.invitation.doubtNote')}</p>
            {act}
            {/* An app put on an iPhone's home screen keeps its own things and cannot see what this browser holds: there the code is typed. */}
            <p class="land__fine">
              {t(kind === 'carrier' ? 'home.invitation.carrier.byHand' : 'home.invitation.contract.byHand')} <b class="inv__letters">{codeSaid(code)}</b>
            </p>
            <p class="pg__links">
              <a class="land__link" href={`${HELP_PATH}?for=${kind === 'carrier' ? 'fleet' : 'business'}`} data-tap="help">
                {t('pages.help')}
                <Icon name="chevronRight" size={18} />
              </a>
            </p>
          </section>
        </>
      ) : null}
    </article>
  );
}
