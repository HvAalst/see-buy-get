import { useEffect, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { dayShort } from '../../../shared/carrierPay';
import { readerLocale, useT, type MessageKey, type Translate } from '../../../shared/i18n';
import { paperForUpload } from '../../../shared/media';
import { cash } from '../../../shared/money';
import { Icon, Sheet } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Choice } from '../../../shared/ui/Choice';
import { PhoneField } from '../../../shared/ui/PhoneField';
import { refusalSentence, uploadFailureSentence } from '../../../shared/ui/ErrorNote';
import { usePageCamera } from '../../../shared/ui/usePageCamera';
import { checkFile, readAsDataUrl, typeOf, UPLOAD_LIMITS, uploadHint, UploadRefusal } from '../../../shared/upload';
import type { PartnerClient } from '../api';
import { blankColumns, columnsOf, giveMissing, signMissing, matchWord, meaningsOf, meaningWord, needsNote, neverABankFile, type BankColumns, type BankFileRead, type BankLineView, type ColumnForm, type GiveAccount, type LineMeaning, type PartnerAccountView, type Signed as SignedBy } from '../bank';

/** 2026-12-29 — the slide-ups of Bank: the account given, a file looked at before it is kept, one line explained, where a bank hides its file. */

/** An amount with its sign before it, in a line that reads from right to left too. */
export const Signed = ({ amount, currency }: { amount: number; currency: string }) => <bdi dir="ltr">{`${amount > 0 ? '+' : '−'} ${cash(Math.abs(amount), currency)}`}</bdi>;
/** What somebody wrote, in whatever language they wrote it: its marks stay with it. */
export const Quoted = ({ text }: { text: string }) => <bdi>“{text}”</bdi>;

const blank: GiveAccount = { bankName: '', holder: '', number: '', letter: '' };

/**
 * The account, with what its bank says of it. The number is typed once and never shown whole again. 2027-01-01: the proof stands in a box
 * of its own, with how to get it (the owner: "should be more accentuated … any statement can be converted to pdf by themselves"); what the
 * company agrees to is read on the next sheet, over this one, so what was typed here is never lost.
 */
export function GiveAccountSheet({ open, account, payAt, busy, error, onClose, onNext }: { open: boolean; account: PartnerAccountView; /** Where its shops and drivers are paid from, by name. */ payAt?: string; busy: boolean; error: SbgError | null; onClose: () => void; onNext: (f: GiveAccount) => void }) {
  const t = useT();
  const [form, setForm] = useState<GiveAccount>(blank);
  const [reading, setReading] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [named, setNamed] = useState('');
  useEffect(() => {
    if (!open) return;
    setForm(blank);
    setRefused(null);
    setNamed('');
  }, [open]);
  const read = async (file: File) => {
    setRefused(null);
    setReading(true);
    try {
      const letter = await paperForUpload(file);
      setForm((f) => ({ ...f, letter }));
      setNamed(file.name);
    } catch (err) {
      setRefused(uploadFailureSentence(err));
    } finally {
      setReading(false);
    }
  };
  const camera = usePageCamera((file) => void read(file), { title: t('partner.app.bank.give.letter') });
  const pick = (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) void read(file);
  };
  const missing = giveMissing(form);
  const field = (key: 'bankName' | 'holder' | 'number', label: string, hint?: string) => (
    <label class="cfield" for={`bank-${key}`}>
      <span class="cfield__label">{label}</span>
      <input id={`bank-${key}`} class="cinput" autoComplete="off" maxLength={key === 'number' ? 42 : key === 'holder' ? 120 : 80} value={form[key]} dir={key === 'number' ? 'ltr' : undefined} onInput={(e) => setForm({ ...form, [key]: e.currentTarget.value })} />
      {hint ? <span class="chint">{hint}</span> : null}
    </label>
  );
  return (
    <Sheet open={open} onClose={onClose} title={t(account.current ? 'partner.app.bank.giveOther' : 'partner.app.bank.give')}>
      {camera.view}
      {account.current ? <p class="chint">{t('partner.app.bank.otherHint')}</p> : null}
      {field('bankName', t('partner.app.bank.give.bank'), payAt ? t('partner.app.bank.give.bankAt', { provider: payAt }) : undefined)}
      {field('holder', t('partner.app.bank.give.holder'), t('partner.app.bank.give.holderHint'))}
      {field('number', t('partner.app.bank.give.number'), t('partner.app.bank.give.numberHint', { currency: account.currency }))}
      <section class="pa-proof" aria-labelledby="bank-proof">
        <h3 class="pa-proof__t" id="bank-proof">
          <Icon name={form.letter ? 'check' : 'paper'} size={22} /> {t('partner.app.bank.give.letter')}
        </h3>
        <ul class="pa-list">
          <li>{t('partner.app.bank.give.way.statement')}</li>
          <li>{t('partner.app.bank.give.way.letter')}</li>
        </ul>
        <p>{t('partner.app.bank.give.letterHint')}</p>
        <div class="pa-acts">
          <label class="cbtn cbtn--ghost twr-quote__file" aria-disabled={reading ? 'true' : undefined}>
            <Icon name="paper" size={16} /> {t('partner.app.bank.give.file')}
            <input type="file" data-upload="document" accept="application/pdf,image/*" disabled={reading} onChange={pick} />
          </label>
          <label class="cbtn cbtn--ghost twr-quote__file" aria-disabled={reading ? 'true' : undefined}>
            <Icon name="camera" size={16} /> {t('partner.app.bank.give.photo')}
            <input type="file" data-upload="document" accept="image/*" capture="environment" disabled={reading} onClick={camera.tap} onChange={pick} />
          </label>
        </div>
        {form.letter ? (
          <p class="pa-proof__in" role="status">
            <Icon name="check" size={16} /> {t('partner.app.bank.give.added', { name: named })}
          </p>
        ) : (
          <p class="chint">{uploadHint('document')}</p>
        )}
        {refused ? (
          <p class="cerr" role="alert">
            {refused}
          </p>
        ) : null}
      </section>
      {error ? (
        <p class="cerr" role="alert">
          {refusalSentence(error)}
        </p>
      ) : null}
      <button type="button" class="cbtn cbtn--primary" disabled={busy || reading || Boolean(missing)} onClick={() => onNext(form)}>
        {t('partner.app.bank.give.next')}
      </button>
      {missing ? <p class="chint">{t(missing)}</p> : null}
    </Sheet>
  );
}

/** A day with its year, and the time: what somebody agreed to is kept with both. */
export const signedAt = (at: string | number): string => new Date(at).toLocaleString(readerLocale(), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const POINTS: readonly MessageKey[] = ['partner.app.bank.agree.1', 'partner.app.bank.agree.2', 'partner.app.bank.agree.3', 'partner.app.bank.agree.4'];

/** What the company agrees to, read and signed by somebody: their name, the number they sign in with, and the time. */
export function AgreeSheet({ form, company, country, busy, error, onClose, onAgree }: { /** What was filled in on the sheet under this one: null while it is not open. */ form: GiveAccount | null; company: string; /** The country the number field starts on. */ country?: string; busy: boolean; error: SbgError | null; onClose: () => void; onAgree: (s: SignedBy) => void }) {
  const t = useT();
  const [by, setBy] = useState<SignedBy>({ name: '', phone: '', read: false });
  const open = Boolean(form);
  // The name and the number stay when they go back to put something right; that they read it is said again.
  useEffect(() => setBy((b) => ({ ...b, read: false })), [open]);
  const missing = signMissing(by);
  return (
    <Sheet open={open} onClose={onClose} title={t('partner.app.bank.agree.title')}>
      {form ? <p class="pa-contact__name">{t('partner.app.bank.name', { bank: form.bankName.trim(), ends: form.number.replace(/[^A-Za-z0-9]/g, '').slice(-4) })}</p> : null}
      <p>{t('partner.app.bank.agree.lede', { company })}</p>
      <ol class="pa-steps">
        {POINTS.map((k) => (
          <li key={k}>{t(k)}</li>
        ))}
      </ol>
      {/* No cursor in them when the sheet opens: on a phone the keyboard would stand over what has to be read first (Sheet.tsx). */}
      <div data-waits>
        <label class="cfield" for="agree-name">
          <span class="cfield__label">{t('partner.app.bank.agree.name')}</span>
          <input id="agree-name" class="cinput" autoComplete="name" maxLength={120} value={by.name} onInput={(e) => setBy({ ...by, name: e.currentTarget.value })} />
        </label>
        <div class="cfield">
          <label class="cfield__label" for="agree-phone">
            {t('partner.app.bank.agree.phone')}
          </label>
          <PhoneField id="agree-phone" inputClass="cinput" value={by.phone} country={country} onInput={(phone) => setBy((b) => ({ ...b, phone }))} />
          <span class="chint">{t('partner.app.bank.agree.phoneHint')}</span>
        </div>
      </div>
      <label class="cfield--check pa-agree">
        <input type="checkbox" checked={by.read} onChange={(e) => setBy({ ...by, read: e.currentTarget.checked })} />
        <span>{t('partner.app.bank.agree.read')}</span>
      </label>
      <p class="chint">
        <Icon name="clock" size={14} /> {t('partner.app.bank.agree.kept', { at: signedAt(Date.now()) })}
      </p>
      {error ? (
        <p class="cerr" role="alert">
          {refusalSentence(error)}
        </p>
      ) : null}
      <button type="button" class="cbtn cbtn--primary" disabled={busy || Boolean(missing)} onClick={() => onAgree(by)}>
        {t('partner.app.bank.agree.yes')}
      </button>
      {missing ? <p class="chint">{t(missing)}</p> : null}
    </Sheet>
  );
}

/** Sent: what happens with it now, and when they hear of it. */
export function SentSheet({ open, account, onClose }: { open: boolean; account: PartnerAccountView; onClose: () => void }) {
  const t = useT();
  const given = account.waiting;
  return (
    <Sheet open={open} onClose={onClose} title={t('partner.app.bank.sent.title')}>
      {given ? <p class="pa-contact__name">{t('partner.app.bank.name', { bank: given.bankName, ends: given.ends })}</p> : null}
      <ol class="pa-steps">
        <li>{t('partner.app.bank.sent.1')}</li>
        <li>{t('partner.app.bank.sent.2')}</li>
        <li>{t('partner.app.bank.sent.3')}</li>
      </ol>
      {account.current ? <p>{t('partner.app.bank.sent.old')}</p> : null}
      {given?.agreedBy && given.agreedAt ? <p class="chint">{t('partner.app.bank.agreedBy', { name: given.agreedBy, at: signedAt(given.agreedAt) })}</p> : null}
      <button type="button" class="cbtn cbtn--primary" onClick={onClose}>
        <Icon name="close" size={16} /> {t('common.close')}
      </button>
    </Sheet>
  );
}

/** Which column is which, in a bank's table nobody has seen: asked once, and remembered for its next file. */
function Columns({ question, form, onForm, t }: { question: NonNullable<BankFileRead['question']>; form: ColumnForm; onForm: (f: ColumnForm) => void; t: Translate }) {
  // Each column by its own heading, with what stands under it: nobody knows "column 3".
  const options = question.headings.map((h, i) => ({ value: String(i), label: h || `${i + 1}`, detail: question.examples.map((r) => r[i]).filter(Boolean).slice(0, 3).join(' · ') }));
  const pick = (key: 'day' | 'amount' | 'in' | 'out' | 'text', label: string) => <Choice as="sheet" id={`bank-col-${key}`} label={label} options={options} value={form[key]} placeholder={t('partner.app.bank.column.choose')} onChange={(v) => onForm({ ...form, [key]: v })} />;
  return (
    <>
      <p class="chint">{t('partner.app.bank.column.lede')}</p>
      {pick('day', t('partner.app.bank.column.day'))}
      {form.two ? (
        <>
          {pick('in', t('partner.app.bank.column.in'))}
          {pick('out', t('partner.app.bank.column.out'))}
        </>
      ) : (
        pick('amount', t('partner.app.bank.column.amount'))
      )}
      <label class="cfield--check">
        <input type="checkbox" checked={form.two} onChange={(e) => onForm({ ...form, two: e.currentTarget.checked })} />
        <span>{t('partner.app.bank.column.two')}</span>
      </label>
      {pick('text', t('partner.app.bank.column.text'))}
    </>
  );
}

/** A file, read by the server and shown before it is kept: how many lines, how many new, and the first of them as we read them. */
export function FileSheet({ file, client, currency, onClose, onKept }: { file: File | null; client: PartnerClient | null; currency: string; onClose: () => void; onKept: () => Promise<void> }) {
  const t = useT();
  const [data, setData] = useState('');
  const [read, setRead] = useState<BankFileRead | null>(null);
  const [columns, setColumns] = useState<ColumnForm>(blankColumns);
  const [used, setUsed] = useState<BankColumns | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ask = async (body: { file: string; columns?: BankColumns; keep?: boolean }) => {
    setBusy(true);
    setProblem(null);
    const r = await client?.bankFile({ name: file?.name ?? 'bank', ...body });
    setBusy(false);
    if (r?.error) setProblem(refusalSentence(r.error));
    return r?.data ?? null;
  };
  useEffect(() => {
    setRead(null);
    setData('');
    setColumns(blankColumns);
    setUsed(undefined);
    setProblem(null);
    if (!file) return undefined;
    // Another file, or the sheet closed, while this one is read: what comes back late is not shown.
    let here = true;
    void (async () => {
      const refused = neverABankFile(typeOf(file)) ? new UploadRefusal('wrong-type', { kind: 'bank' }) : checkFile(file, 'bank', UPLOAD_LIMITS.bankFile);
      try {
        if (refused) throw refused;
        const body = await readAsDataUrl(file);
        if (!here) return;
        setData(body);
        const got = await ask({ file: body });
        if (here && got) setRead(got);
      } catch (err) {
        if (here) setProblem(uploadFailureSentence(err));
      }
    })();
    return () => {
      here = false;
    };
  }, [file]);
  const withColumns = read?.question ? columnsOf(columns, read.question.heading) : null;
  const next = async () => {
    if (!withColumns) return;
    const got = await ask({ file: data, columns: withColumns });
    if (!got) return;
    setUsed(withColumns);
    setRead(got);
  };
  const keep = async () => {
    const got = await ask({ file: data, ...(used ? { columns: used } : {}), keep: true });
    if (!got) return;
    await onKept();
    onClose();
  };
  return (
    <Sheet open={Boolean(file)} onClose={onClose} title={t('partner.app.bank.file')}>
      <p class="chint">{file?.name}</p>
      {problem ? (
        <p class="cerr" role="alert">
          {problem}
        </p>
      ) : null}
      {busy && !read ? (
        <p class="chint" role="status">
          {t('partner.app.bank.file.reading')}
        </p>
      ) : null}
      {read?.question ? (
        <>
          <Columns question={read.question} form={columns} onForm={setColumns} t={t} />
          <button type="button" class="cbtn cbtn--primary" disabled={busy || !withColumns} onClick={() => void next()}>
            {t('partner.app.bank.column.next')}
          </button>
        </>
      ) : read ? (
        <>
          <p class="pa-contact__name">{read.from && read.to ? t('partner.app.bank.days', { from: dayShort(read.from), to: dayShort(read.to) }) : null}</p>
          <p>
            {t('partner.app.bank.file.says', { n: read.lines ?? 0, fresh: read.fresh ?? 0 })} {read.known ? t('partner.app.bank.file.known', { n: read.known }) : null}
          </p>
          <p class="chint">{t('partner.app.bank.file.sums', { in: cash(read.in ?? 0, currency), out: cash(-(read.out ?? 0), currency) })}</p>
          {read.unread ? <p class="cerr">{t('partner.app.bank.file.unread', { n: read.unread })}</p> : null}
          {read.first?.length ? (
            <>
              <p class="cfield__label">{t('partner.app.bank.file.looks')}</p>
              <div class="crows crows--full">
                {read.first.map((l) => (
                  <div class="crow crow--static" key={l.lineId}>
                    <span class="crow__body">
                      <span class="crow__name">{l.who ?? l.text}</span>
                      <span class="crow__sub">
                        {dayShort(l.day)}
                        {l.match ? ` · ${t(matchWord(l.match), { name: l.match.name ?? '', reference: l.match.reference })}` : null}
                      </span>
                    </span>
                    <span class="crow__tail">
                      <Signed amount={l.amount} currency={currency} />
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : null}
          {read.fresh ? (
            <button type="button" class="cbtn cbtn--primary" disabled={busy} onClick={() => void keep()}>
              {t('partner.app.bank.file.keep', { n: read.fresh })}
            </button>
          ) : (
            <p class="chint">{t('partner.app.bank.file.nothingNew')}</p>
          )}
          <p class="chint">{t('partner.app.bank.file.notKept')}</p>
        </>
      ) : null}
    </Sheet>
  );
}

/** What one line is, said by the partner; asked about by our staff, their question stands above it. */
export function ExplainSheet({ line, currency, busy, error, onClose, onSay }: { line: BankLineView | null; currency: string; busy: boolean; error: SbgError | null; onClose: () => void; onSay: (l: BankLineView, as: LineMeaning, note: string) => void }) {
  const t = useT();
  const [as, setAs] = useState<LineMeaning | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => {
    setAs(line?.as ?? null);
    setNote(line?.note ?? '');
  }, [line?.lineId]);
  const wants = as ? needsNote(as) : false;
  return (
    <Sheet open={Boolean(line)} onClose={onClose} title={t('partner.app.bank.what')}>
      {line ? (
        <>
          <p class="pa-contact__name">
            <Signed amount={line.amount} currency={currency} />
          </p>
          <p class="chint">
            {dayShort(line.day)} · {[line.who, line.text].filter(Boolean).join(' · ')}
          </p>
          {line.asked && line.state === 'open' ? (
            <p class="cerr">
              {t('partner.app.bank.asks')} <Quoted text={line.asked.question} />
            </p>
          ) : null}
          <div role="radiogroup" aria-label={t('partner.app.bank.what')}>
            {meaningsOf(line).map((m) => (
              <label key={m} class="cfield--check pa-tick">
                <input type="radio" name="bank-meaning" checked={as === m} onChange={() => setAs(m)} />
                <span>{t(meaningWord(m, line.amount))}</span>
              </label>
            ))}
          </div>
          <label class="cfield" for="bank-note">
            <span class="cfield__label">{t(wants ? 'partner.app.bank.noteNeeded' : 'partner.app.bank.note')}</span>
            <input id="bank-note" class="cinput" maxLength={300} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
          </label>
          {error ? <p class="cerr">{refusalSentence(error)}</p> : null}
          <button type="button" class="cbtn cbtn--primary" disabled={busy || !as || (wants && !note.trim())} onClick={() => as && onSay(line, as, note.trim())}>
            {t('partner.app.bank.save')}
          </button>
        </>
      ) : null}
    </Sheet>
  );
}

/** Where a bank hides its file: four steps that fit every bank's site. */
export function HowToGetIt({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  return (
    <Sheet open={open} onClose={onClose} title={t('partner.app.bank.how')}>
      <ol class="pa-steps">
        <li>{t('partner.app.bank.how.1')}</li>
        <li>{t('partner.app.bank.how.2')}</li>
        <li>{t('partner.app.bank.how.3')}</li>
        <li>
          <Abbreviated text={t('partner.app.bank.how.4')} />
        </li>
      </ol>
      <p class="chint">{t('partner.app.bank.how.none')}</p>
      <button type="button" class="cbtn cbtn--ghost" onClick={onClose}>
        <Icon name="check" size={14} /> {t('common.done')}
      </button>
    </Sheet>
  );
}
