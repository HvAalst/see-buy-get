import { useEffect, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { formatDate, useT, type Translate } from '../../../shared/i18n';
import { Icon, Sheet } from '../../../shared/ui';
import { ctag } from '../../../shared/ui/ctag';
import { Choice } from '../../../shared/ui/Choice';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { deskWord, firstMissing, lastLine, MAIL_DESKS, mayAnswer, mayClose, mayPassOn, sorted, writtenWith, type MailFirst, type PartnerMailPage, type PartnerMailPart, type PartnerMailView } from '../mail';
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
export function MailSheet({ page, mail, begun = '', busy, error, acts, onClose }: { page: PartnerMailPage; mail: PartnerMailView | null; /** What was typed before it was opened from an email being written. */ begun?: string; busy: boolean; error: SbgError | null; acts: MailActs; onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const [passing, setPassing] = useState(false);
  const [why, setWhy] = useState('');
  useEffect(() => {
    setText(begun);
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

/** How many emails stand under each other before the rest is asked for, and how much of a long conversation. */
const ROWS_SHOWN = 3;
const PARTS_SHOWN = 3;

/** One conversation to look up while an email is being written: it opens in its place, and nothing that was typed is lost. */
function LookedUp({ m, open, onToggle, onAnswer, t }: { m: PartnerMailView; open: boolean; onToggle: () => void; /** Absent where it is not this partner's to answer. */ onAnswer?: () => void; t: Translate }) {
  const [whole, setWhole] = useState(false);
  const parts = whole ? m.parts : m.parts.slice(-PARTS_SHOWN);
  return (
    <div class="pa-earlier__one">
      <button type="button" class="crow" aria-expanded={open} onClick={onToggle}>
        <span class="crow__body">
          <span class="crow__top">
            <span class="crow__name">
              <bdi>{m.subject}</bdi>
            </span>
            {m.status === 'open' && m.yours && m.late ? <span class={ctag('danger')}>{t('partner.app.mail.late')}</span> : null}
          </span>
          <span class="crow__sub">
            <bdi>{m.name}</bdi> · {mailTime(m.at)}
          </span>
          {open ? null : (
            <span class="crow__sub">
              <bdi>{lastLine(m)}</bdi>
            </span>
          )}
        </span>
        <span class="crow__tail">
          <Icon name={open ? 'chevronUp' : 'chevronDown'} size={18} />
        </span>
      </button>
      {open ? (
        <>
          {parts.length < m.parts.length ? (
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setWhole(true)}>
              {t('partner.app.mail.first.whole')}
            </button>
          ) : null}
          <div class="pa-mail" role="group" aria-label={m.subject}>
            {parts.map((p) => (
              <Part key={`${p.who}-${p.at}`} p={p} name={m.name} t={t} />
            ))}
          </div>
          {onAnswer ? (
            <button type="button" class="cbtn cbtn--ghost" onClick={onAnswer}>
              <Icon name="mail" size={16} /> {t('partner.app.mail.first.answerThis')}
            </button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/**
 * 2026-12-29 — WHAT THE EMAIL IS ABOUT, BESIDE IT (the owner, of this slide-up: "the original message should also appear here because now
 * when you want to look it up, the message is hidden behind the slide up"). Nobody chosen yet: whoever waits for an answer, because that is
 * what somebody who opens this often came for. Chosen: what was written with them, the newest already open.
 */
function LookUp({ page, name, onAnswer, t }: { page: PartnerMailPage; name?: string; onAnswer: (m: PartnerMailView) => void; t: Translate }) {
  const theirs = writtenWith(page.items, name);
  const waiting = sorted(page.items).waiting;
  const rows = theirs.length ? theirs : waiting;
  const [opened, setOpened] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    setOpened(theirs[0]?.reference ?? null);
    setAll(false);
  }, [name]);
  if (!rows.length) return name ? <p class="chint">{t('partner.app.mail.first.noneWith', { name })}</p> : null;
  const shown = all ? rows : rows.slice(0, ROWS_SHOWN);
  return (
    <section class="pa-earlier" data-look={theirs.length ? 'theirs' : 'waiting'}>
      {name && !theirs.length ? <p class="chint">{t('partner.app.mail.first.noneWith', { name })}</p> : null}
      <p class="cfield__label">{theirs.length ? t('partner.app.mail.first.with', { name: name ?? '' }) : t('partner.app.mail.waiting', { n: waiting.length })}</p>
      {theirs.length ? null : <p class="chint">{t('partner.app.mail.first.look')}</p>}
      <div class="crows crows--full">
        {shown.map((m) => (
          <LookedUp key={m.reference} m={m} open={opened === m.reference} onToggle={() => setOpened(opened === m.reference ? null : m.reference)} onAnswer={mayAnswer(page, m) ? () => onAnswer(m) : undefined} t={t} />
        ))}
      </div>
      {shown.length < rows.length ? (
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setAll(true)}>
          {t('partner.app.mail.first.all', { n: rows.length })}
        </button>
      ) : null}
    </section>
  );
}

/** An email to somebody the partner pays: who, what was written with them before, from which address, and the words. */
export function FirstSheet({ open, page, busy, error, onClose, onSend, onAnswer }: { open: boolean; page: PartnerMailPage; busy: boolean; error: SbgError | null; onClose: () => void; onSend: (f: MailFirst) => void; /** It was about an email that is there already: answered there, with what was typed so far. */ onAnswer: (m: PartnerMailView, typed: string) => void }) {
  const t = useT();
  const [form, setForm] = useState<MailFirst>(blank);
  useEffect(() => {
    if (open) setForm(blank);
  }, [open]);
  const missing = firstMissing(form);
  return (
    <Sheet open={open} onClose={onClose} title={t('partner.app.mail.first')}>
      <div class="pa-first">
        <div class="pa-first__to">
          <p class="chint">{t('partner.app.mail.first.hint')}</p>
          <Choice as="sheet" id="mail-to" label={t('partner.app.mail.first.to')} placeholder={t('partner.app.mail.first.choose')} options={page.people.map((p) => ({ value: p.id, label: p.name, detail: t(`partner.app.kind.${p.kind}`) }))} value={form.to} onChange={(to) => setForm({ ...form, to })} />
        </div>
        <div class="pa-first__look">
          <LookUp page={page} name={page.people.find((p) => p.id === form.to)?.name} onAnswer={(m) => onAnswer(m, form.text)} t={t} />
        </div>
        <div class="pa-first__words">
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
            <span class="chint">{t('partner.app.mail.first.from', { address: page[form.desk] ?? '' })}</span>
          </label>
          {error ? <p class="cerr">{refusalSentence(error)}</p> : null}
          <button type="button" class="cbtn cbtn--primary" disabled={busy || Boolean(missing)} onClick={() => onSend({ ...form, subject: form.subject.trim(), text: form.text.trim() })}>
            <Icon name="send" size={16} /> {t('partner.app.mail.first.send')}
          </button>
          {missing ? <p class="chint">{t(missing)}</p> : null}
        </div>
      </div>
    </Sheet>
  );
}
