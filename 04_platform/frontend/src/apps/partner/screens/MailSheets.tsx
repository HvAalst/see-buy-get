import { useEffect, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { formatDate, useT, type Translate } from '../../../shared/i18n';
import { Icon, Sheet } from '../../../shared/ui';
import { Choice } from '../../../shared/ui/Choice';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { deskWord, firstMissing, MAIL_DESKS, mayAnswer, mayClose, mayPassOn, type MailFirst, type PartnerMailPage, type PartnerMailPart, type PartnerMailView } from '../mail';
import { Quoted } from './BankSheets';

/** 2026-12-29 — the slide-ups of Messages: one conversation with its answer, and an email the partner writes first. */

export const mailTime = (iso: string): string => formatDate(iso, { dateStyle: 'medium', timeStyle: 'short' });

/** One email: who wrote it and when, what it says, and what a reader has to know before acting on it. */
function Part({ p, name, t }: { p: PartnerMailPart; name: string; t: Translate }) {
  const who = p.who === 'them' ? name : p.who === 'you' ? t('partner.app.mail.by.you', { by: p.by ?? '' }) : 'SeeBuyGet';
  return (
    <article class={`pa-mail__part pa-mail__part--${p.who}`}>
      <p class="pa-mail__who">
        <bdi>{who}</bdi> <span class="chint">{mailTime(p.at)}</span>
      </p>
      {p.unconfirmed ? (
        <p class="cerr">
          <Icon name="warning" size={14} /> {t('partner.app.mail.unconfirmed')}
        </p>
      ) : null}
      {/* What a stranger wrote, as words only: a link in it is never one tap away. */}
      <p class="pa-mail__text" dir="auto">
        {p.text}
      </p>
      {p.cut ? <p class="chint">{t('partner.app.mail.cut')}</p> : null}
      {p.files?.length ? (
        <p class="chint">
          <Icon name="paper" size={14} /> {t('partner.app.mail.files')} <bdi>{p.files.join(', ')}</bdi>
        </p>
      ) : null}
      {p.notSent ? <p class="chint">{t('partner.app.mail.notSent')}</p> : null}
    </article>
  );
}

export interface MailActs {
  onAnswer: (m: PartnerMailView, text: string) => void;
  onClose: (m: PartnerMailView) => void;
  onPassOn: (m: PartnerMailView, why: string) => void;
}

/** One conversation, oldest first, with the answer under it — or who answers it instead. */
export function MailSheet({ page, mail, busy, error, acts, onClose }: { page: PartnerMailPage; mail: PartnerMailView | null; busy: boolean; error: SbgError | null; acts: MailActs; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const [passing, setPassing] = useState(false);
  const [why, setWhy] = useState('');
  useEffect(() => {
    setText('');
    setPassing(false);
    setWhy('');
  }, [mail?.reference]);
  return (
    <Sheet open={Boolean(mail)} onClose={onClose} title={mail?.subject ?? ''}>
      {mail ? (
        <>
          <p class="chint pa-mail__with">
            <bdi>{mail.name}</bdi>
            {mail.address === mail.name ? null : (
              <>
                {' · '}
                <bdi dir="ltr">{mail.address}</bdi>
              </>
            )}
            {` · ${t(deskWord(mail.desk))}`}
          </p>
          {mail.status === 'open' && mail.yours && mail.dueAt ? <p class={mail.late ? 'cerr' : 'chint'}>{t(mail.late ? 'partner.app.mail.lateSince' : 'partner.app.mail.due', { when: mailTime(mail.dueAt) })}</p> : null}
          {/* The emails take the focus when it opens, and not the box under them: the cursor there would bring up a phone's keyboard over them. */}
          <div class="pa-mail" role="group" aria-label={mail.subject} tabIndex={0}>
            {mail.parts.map((p) => (
              <Part key={`${p.who}-${p.at}`} p={p} name={mail.name} t={t} />
            ))}
          </div>
          {mail.passedOn ? (
            <p class="chint">
              {t('partner.app.mail.passedOn', { by: mail.passedOn.by })} <Quoted text={mail.passedOn.why} />
            </p>
          ) : null}
          {mail.status === 'open' && !mail.yours ? <p class="chint">{t('partner.app.mail.withUs.one')}</p> : null}
          {error ? <p class="cerr">{refusalSentence(error)}</p> : null}
          {passing ? (
            <>
              <label class="cfield" for="mail-why">
                <span class="cfield__label">{t('partner.app.mail.pass.why')}</span>
                <textarea id="mail-why" class="cinput" rows={3} maxLength={500} value={why} disabled={busy} onInput={(e) => setWhy(e.currentTarget.value)} />
                <span class="chint">{t('partner.app.mail.pass.hint')}</span>
              </label>
              <div class="pa-acts">
                <button type="button" class="cbtn cbtn--primary" disabled={busy || why.trim().length < 3} onClick={() => acts.onPassOn(mail, why.trim())}>
                  {t('partner.app.mail.pass')}
                </button>
                <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setPassing(false)}>
                  {t('partner.app.mail.pass.back')}
                </button>
              </div>
            </>
          ) : mayAnswer(page, mail) ? (
            <>
              <label class="cfield" for="mail-answer">
                <span class="cfield__label">{t(mail.status === 'open' ? 'partner.app.mail.answer' : 'partner.app.mail.more')}</span>
                <textarea id="mail-answer" class="cinput" data-waits rows={6} maxLength={4000} value={text} disabled={busy} onInput={(e) => setText(e.currentTarget.value)} />
                <span class="chint">{t('partner.app.mail.answerHint', { address: page[mail.desk] ?? '' })}</span>
              </label>
              <div class="pa-acts">
                <button type="button" class="cbtn cbtn--primary" disabled={busy || text.trim().length < 2} onClick={() => acts.onAnswer(mail, text.trim())}>
                  <Icon name="send" size={16} /> {t('partner.app.mail.send')}
                </button>
                {mayClose(page, mail) ? (
                  <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => acts.onClose(mail)}>
                    {t('partner.app.mail.close')}
                  </button>
                ) : null}
                {mayPassOn(page, mail) ? (
                  <button type="button" class="cbtn cbtn--ghost" disabled={busy} onClick={() => setPassing(true)}>
                    {t('partner.app.mail.pass')}
                  </button>
                ) : null}
              </div>
            </>
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}

const blank: MailFirst = { to: '', desk: 'support', subject: '', text: '' };

/** An email to somebody the partner pays: who, from which address, and the words. */
export function FirstSheet({ open, page, busy, error, onClose, onSend }: { open: boolean; page: PartnerMailPage; busy: boolean; error: SbgError | null; onClose: () => void; onSend: (f: MailFirst) => void }) {
  const t = useT();
  const [form, setForm] = useState<MailFirst>(blank);
  useEffect(() => {
    if (open) setForm(blank);
  }, [open]);
  const missing = firstMissing(form);
  return (
    <Sheet open={open} onClose={onClose} title={t('partner.app.mail.first')}>
      <p class="chint">{t('partner.app.mail.first.hint')}</p>
      <Choice as="sheet" id="mail-to" label={t('partner.app.mail.first.to')} placeholder={t('partner.app.mail.first.choose')} options={page.people.map((p) => ({ value: p.id, label: p.name, detail: t(`partner.app.kind.${p.kind}`) }))} value={form.to} onChange={(to) => setForm({ ...form, to })} />
      <div role="radiogroup" aria-label={t('partner.app.mail.first.desk')}>
        <p class="cfield__label">{t('partner.app.mail.first.desk')}</p>
        {MAIL_DESKS.map((d) => (
          <label key={d} class="cfield--check pa-tick">
            <input type="radio" name="mail-desk" checked={form.desk === d} onChange={() => setForm({ ...form, desk: d })} />
            <span>
              {t(deskWord(d))} · <bdi dir="ltr">{page[d]}</bdi>
            </span>
          </label>
        ))}
      </div>
      <label class="cfield" for="mail-subject">
        <span class="cfield__label">{t('partner.app.mail.first.subject')}</span>
        <input id="mail-subject" class="cinput" maxLength={120} value={form.subject} onInput={(e) => setForm({ ...form, subject: e.currentTarget.value })} />
      </label>
      <label class="cfield" for="mail-text">
        <span class="cfield__label">{t('partner.app.mail.first.text')}</span>
        <textarea id="mail-text" class="cinput" rows={6} maxLength={4000} value={form.text} onInput={(e) => setForm({ ...form, text: e.currentTarget.value })} />
        <span class="chint">{t('partner.app.mail.answerHint', { address: page[form.desk] ?? '' })}</span>
      </label>
      {error ? <p class="cerr">{refusalSentence(error)}</p> : null}
      <button type="button" class="cbtn cbtn--primary" disabled={busy || Boolean(missing)} onClick={() => onSend({ ...form, subject: form.subject.trim(), text: form.text.trim() })}>
        <Icon name="send" size={16} /> {t('partner.app.mail.first.send')}
      </button>
      {missing ? <p class="chint">{t(missing)}</p> : null}
    </Sheet>
  );
}
