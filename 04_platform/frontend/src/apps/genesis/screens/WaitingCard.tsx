import { formatDate, formatMoney, useT } from '../../../shared/i18n';
import { Card } from '../../../shared/ui';
import type { WaitingTerms } from '../types';

type Translate = ReturnType<typeof useT>;

/** Who is reading: the person who sends it (booking, or their sent parcel), or anybody else (its receiver, its public page). */
export type WaitingReader = 'sender' | 'other';

/**
 * 2026-12-18 — WHAT WAITING AT THE SHOP COSTS, IN WORDS (the owner: "make sure it is communicated to senders and receivers that waiting
 * costs money where we didn't tell them"). Every figure is the server's (WaitingTerms), from the one place each is kept; nothing is typed
 * here. While it waits free: until when. Past it: what it has cost so far. Then what a day costs, paid at the counter by whoever collects
 * it, for at most so many days and never more than the delivery cost; and what happens when nobody comes — to its sender, what they pay.
 */
export function waitingLines(w: WaitingTerms, reader: WaitingReader, t: Translate): string[] {
  const rate = formatMoney(w.perDay, w.currency);
  const lines: string[] = [];
  if (w.owed) {
    lines.push(t('send.waiting.soFar', { amount: formatMoney(w.owed, w.currency), days: w.days ?? 1 }));
    lines.push(t('send.waiting.perDayMore', { rate, max: w.maxDays }));
  } else {
    lines.push(w.freeUntil ? t('send.waiting.freeUntil', { when: formatDate(w.freeUntil, { dateStyle: 'medium', timeStyle: 'short' }) }) : t('send.waiting.free', { days: w.freeDays }));
    lines.push(t('send.waiting.after', { rate, max: w.maxDays }));
  }
  if (w.backToSender) lines.push(reader === 'sender' ? t(w.senderPaysDays ? 'send.waiting.backPaysDays' : 'send.waiting.backPaysWay') : t('send.waiting.backToItsSender'));
  return lines;
}

/** …as a card, under its own title. Nothing where the server sent no terms (a day costs nothing there). */
export function WaitingCard({ waiting, reader }: { waiting?: WaitingTerms; reader: WaitingReader }) {
  const t = useT();
  if (!waiting) return null;
  return (
    <Card title={t('send.waiting.title')}>
      {waitingLines(waiting, reader, t).map((line) => (
        <p key={line} class="card__note" data-waiting-line>
          {line}
        </p>
      ))}
    </Card>
  );
}
