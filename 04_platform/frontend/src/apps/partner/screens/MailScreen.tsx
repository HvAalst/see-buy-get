import { useState } from 'preact/hooks';
import type { Result, SbgError } from '../../../lib/sbg';
import { useT, type Translate } from '../../../shared/i18n';
import { Icon, PastLink } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { Listing } from '../../../shared/ui/Listing';
import { deskWord, lastLine, MAIL_DESKS, mailWaits, sorted, type PartnerMailPage, type PartnerMailView } from '../mail';
import type { PartnerActions, PartnerState } from '../usePartnerApp';
import { LiveTag } from './HomeScreen';
import { FirstSheet, MailSheet, mailTime } from './MailSheets';

/**
 * 2026-12-29 — MESSAGES (the owner: "messages from the partner come with the SBG branding and are dedicated via us"): the email people
 * send to SeeBuyGet in this country, answered by the partner that stands in for us there. Who waits comes first, whoever waits longest at
 * the top; what our staff answer and what was answered stand under it; what is over is behind a link.
 */

/** One conversation in a list: who, about what, the last words, and by when. */
function MailRow({ m, onOpen, t }: { m: PartnerMailView; onOpen: (m: PartnerMailView) => void; t: Translate }) {
  const waits = m.status === 'open' && m.yours;
  return (
    <button type="button" class="crow" onClick={() => onOpen(m)}>
      <span class="crow__body">
        <span class="crow__top">
          <span class="crow__name">
            <bdi>{m.name}</bdi>
          </span>
          {waits && m.late ? <span class={ctag('danger')}>{t('partner.app.mail.late')}</span> : null}
        </span>
        <span class="crow__sub pa-mail__subject">
          <bdi>{m.subject}</bdi>
        </span>
        <span class="crow__sub">
          <bdi>{lastLine(m)}</bdi>
        </span>
        <span class="crow__sub">
          {t(deskWord(m.desk))} · {waits && m.dueAt && !m.late ? t('partner.app.mail.due', { when: mailTime(m.dueAt) }) : mailTime(m.at)}
        </span>
      </span>
      <span class="crow__tail">
        <Icon name="chevronRight" size={18} />
      </span>
    </button>
  );
}

/** The page's inside, from what the server said — pure, for the test. */
export function MailBody({ page, live, sentTo, error, onOpen, onFirst, t }: { page: PartnerMailPage; live: PartnerState['live']; /** Whom the last email went to, said once. */ sentTo?: string; error: SbgError | null; onOpen: (m: PartnerMailView) => void; onFirst: () => void; t: Translate }) {
  const { waiting, withUs, answered, closed } = sorted(page.items);
  const list = (rows: PartnerMailView[]) => (
    <Listing rows={rows} words={(m) => [m.name, m.subject, m.reference, ...m.parts.map((p) => p.text)]}>
      {(shown) => (
        <div class="crows crows--full pa-hands">
          {shown.map((m) => (
            <MailRow key={m.reference} m={m} onOpen={onOpen} t={t} />
          ))}
        </div>
      )}
    </Listing>
  );
  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('partner.app.nav.mail')}</h1>
        <p class="cons__lede">{t('partner.app.mail.lede')}</p>
      </header>
      <p class="pa-live">
        <LiveTag live={live} t={t} />
      </p>
      {sentTo ? (
        <p class="chint" role="status">
          <Icon name="check" size={14} /> {t('partner.app.mail.sent', { name: sentTo })}
        </p>
      ) : null}
      {error ? <p class="cerr">{refusalSentence(error)}</p> : null}
      {!page.on ? <p class="cerr">{t('partner.app.mail.off')}</p> : !page.answers ? <p class="cerr">{t('partner.app.mail.onHold')}</p> : null}
      <section class="cons__panel" data-mail="waiting">
        {waiting.length ? (
          <>
            <p class="cfield__label">{t('partner.app.mail.waiting', { n: waiting.length })}</p>
            {list(waiting)}
          </>
        ) : (
          <p class="cons__empty">{t('partner.app.mail.nobody')}</p>
        )}
        {page.on && page.answers && page.people.length ? (
          <div class="pa-acts">
            <button type="button" class="cbtn cbtn--ghost" onClick={onFirst}>
              <Icon name="edit" size={16} /> {t('partner.app.mail.first')}
            </button>
          </div>
        ) : null}
      </section>
      {withUs.length ? (
        <section class="cons__panel" data-mail="with-us">
          <p class="cfield__label">{t('partner.app.mail.withUs', { n: withUs.length })}</p>
          <p class="chint">{t('partner.app.mail.withUs.hint')}</p>
          {list(withUs)}
        </section>
      ) : null}
      {answered.length ? (
        <section class="cons__panel" data-mail="answered">
          <p class="cfield__label">{t('partner.app.mail.answered', { n: answered.length })}</p>
          <p class="chint">{t('partner.app.mail.answered.hint', { n: page.closesAfterDays })}</p>
          {list(answered)}
        </section>
      ) : null}
      <PastLink look="console" title={t('partner.app.mail.closed')} count={closed.length}>
        <p class="chint">{t('partner.app.mail.kept', { n: page.keptDays })}</p>
        {list(closed)}
      </PastLink>
      {page.on ? (
        <section class="cons__panel">
          <p class="cfield__label">{t('partner.app.mail.addresses')}</p>
          <div class="crows">
            {MAIL_DESKS.map((d) => (
              <div class="crow crow--static" key={d}>
                <span class="crow__body">
                  <span class="crow__name pa-mail__address" dir="ltr">
                    {page[d]}
                  </span>
                  <span class="crow__sub">{t(`partner.app.mail.desk.${d}.about`)}</span>
                </span>
              </div>
            ))}
          </div>
          <ul class="pa-list">
            <li>{t('partner.app.mail.rule.name')}</li>
            <li>{t('partner.app.mail.rule.day')}</li>
            <li>{t('partner.app.mail.rule.along')}</li>
            <li>{t('partner.app.mail.rule.never')}</li>
          </ul>
        </section>
      ) : null}
    </>
  );
}

/** Who waits for an answer, said on Home with the way there; nothing where nobody waits. */
export function MailNote({ page, onGo, t }: { page: PartnerMailPage | null; onGo: () => void; t: Translate }) {
  const waits = mailWaits(page);
  if (!waits) return null;
  return (
    <section class="cons__panel pa-contact" data-mail-waits={waits.n}>
      <Icon name="mail" size={24} />
      <div>
        <p class="pa-contact__name">{t('partner.app.mail.waiting', { n: waits.n })}</p>
        <p class={waits.late ? 'cerr' : 'chint'}>{t(waits.late ? 'partner.app.mail.waits.late' : 'partner.app.mail.rule.day')}</p>
        <p class="pa-acts">
          <button type="button" class="cbtn cbtn--primary" onClick={onGo}>
            {t('partner.app.mail.waits.go')}
          </button>
        </p>
      </div>
    </section>
  );
}

type Open = { kind: 'mail'; reference: string; begun?: string } | { kind: 'first' };

export function MailScreen({ state, actions }: { state: PartnerState; actions: PartnerActions }) {
  const t = useT();
  const [open, setOpen] = useState<Open | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const [sentTo, setSentTo] = useState<string | undefined>();
  const page = state.mail;
  if (!page) return <p class="cons__empty" aria-busy="true" />;
  const client = actions.partnerClient();
  const start = (o: Open | null) => {
    setError(null);
    setSentTo(undefined);
    setOpen(o);
  };
  /** One request; what it changed is read again with the rest, and the slide-up closes only when it was taken. */
  const say = async (call: () => Promise<Result<PartnerMailPage>> | undefined, to?: string): Promise<void> => {
    setBusy(true);
    setError(null);
    const r = await call();
    await actions.refresh();
    setBusy(false);
    if (r?.error) return setError(r.error);
    setOpen(null);
    setSentTo(to);
  };
  // Read from the page each time: an email that came in while it is open stands in it at once.
  const mail = open?.kind === 'mail' ? (page.items.find((m) => m.reference === open.reference) ?? null) : null;
  return (
    <>
      <MailBody page={page} live={state.live} sentTo={sentTo} error={open ? null : error} onOpen={(m) => start({ kind: 'mail', reference: m.reference })} onFirst={() => start({ kind: 'first' })} t={t} />
      <MailSheet
        page={page}
        mail={mail}
        begun={open?.kind === 'mail' ? open.begun : undefined}
        busy={busy}
        error={error}
        onClose={() => start(null)}
        acts={{
          onAnswer: (m, text) => void say(() => client?.answerMail(m.reference, text), m.name),
          onClose: (m) => void say(() => client?.closeMail(m.reference)),
          onPassOn: (m, why) => void say(() => client?.passMailOn(m.reference, why)),
        }}
      />
      <FirstSheet open={open?.kind === 'first'} page={page} busy={busy} error={error} onClose={() => start(null)} onSend={(f) => void say(() => client?.writeMail(f), page.people.find((p) => p.id === f.to)?.name)} onAnswer={(m, typed) => start({ kind: 'mail', reference: m.reference, begun: typed })} />
    </>
  );
}
