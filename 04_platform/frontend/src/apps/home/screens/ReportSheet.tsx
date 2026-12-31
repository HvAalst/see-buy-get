import { useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { looksLikeEmail } from '../../../shared/account/recovery';
import { Button, Icon, Sheet } from '../../../shared/ui';
import { Choice } from '../../../shared/ui/Choice';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { REPORT_WHY, type ReportDoor, type ReportWhy } from '../order';
import './report.css';

/**
 * 2026-12-31 — "IS SOMETHING WRONG WITH THIS? TELL US" (the owner: "build the photo check"): on the page of an order link and under what stands
 * for sale on our own page. What it is about, why, and what they saw where they want to say it; one of us looks. Nobody has to say who they
 * are: an address only for whoever wants to hear what we decide, and it goes with the answer. The seller never reads who told us.
 */
export function ReportSheet({ things, report, onClose }: { /** What it can be about: with one there is nothing to choose. */ things: ReadonlyArray<{ code: string; what: string }>; report: ReportDoor; onClose: () => void }) {
  const t = useT();
  const [code, setCode] = useState(things.length === 1 ? things[0]!.code : '');
  const [why, setWhy] = useState<ReportWhy | ''>('');
  const [words, setWords] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const address = email.trim();
  const half = Boolean(address) && !looksLikeEmail(address);

  const send = async () => {
    if (busy || !code || !why || half) return;
    setBusy(true);
    setError(null);
    const r = await report({ code, why, ...(words.trim() ? { words: words.trim() } : {}), ...(address ? { email: address } : {}) });
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error));
    setDone(true);
  };

  if (done)
    return (
      <div class="tellus">
        <Sheet open onClose={onClose} title={t('order.report.done')}>
          <div class="fieldform" data-report-done>
            <p class="t-body" role="status">
              {t(address ? 'order.report.doneMail' : 'order.report.doneNote')}
            </p>
            <Button chevron={false} onClick={onClose}>
              {t('common.close')}
            </Button>
          </div>
        </Sheet>
      </div>
    );
  return (
    <div class="tellus">
      <Sheet open onClose={onClose} title={t('order.report.title')}>
        <form
          class="fieldform"
          data-report
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          {things.length > 1 ? <Choice id="report-which" label={t('order.report.which')} as="chips" value={code} onChange={setCode} options={things.map((g) => ({ value: g.code, label: g.what }))} /> : <p class="t-body"><b><bdi>{things[0]?.what}</bdi></b></p>}
          <Choice id="report-why" label={t('order.report.why')} as="chips" value={why} onChange={(v) => setWhy(v as ReportWhy)} options={REPORT_WHY.map((w) => ({ value: w, label: t(`order.report.${w}`) }))} />
          <div class="field">
            <label class="field__label" for="report-words">
              {t('order.report.words')}
            </label>
            <textarea id="report-words" class="input" rows={3} maxLength={500} value={words} onInput={(e) => setWords(e.currentTarget.value)} />
          </div>
          <div class="field">
            <label class="field__label" for="report-email">
              {t('order.report.email')}
            </label>
            <input id="report-email" class="input" type="email" dir="ltr" maxLength={200} autocomplete="email" value={email} onInput={(e) => setEmail(e.currentTarget.value)} aria-describedby="report-email-hint" />
            <p class="hint" id="report-email-hint">
              {t(half ? 'order.report.badEmail' : 'order.report.emailHint')}
            </p>
          </div>
          <p class="t-body">{t('order.report.note')}</p>
          {error ? (
            <p class="t-body tellus__said" role="alert">
              <Icon name="warning" size={20} /> <span>{error}</span>
            </p>
          ) : null}
          <Button type="submit" chevron={false} busy={busy} disabled={!code || !why || half}>
            {t('order.report.send')}
          </Button>
        </form>
      </Sheet>
    </div>
  );
}
