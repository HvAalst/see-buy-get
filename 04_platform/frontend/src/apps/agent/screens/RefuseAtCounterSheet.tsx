import { useState } from 'preact/hooks';
import { Button, Choice, PhotoField, Sheet, type PhotoFieldProps } from '../../../shared/ui';
import { useT, type MessageKey } from '../../../shared/i18n';

/**
 * 2026-12-13 — A BOOKED PARCEL REFUSED AT THE COUNTER (the counter reviewed by common practice: a refusal is recorded, with a
 * photo, and the sender told why). The shop says why from a list, photographs the parcel as it is, and for "something else"
 * says it in a few words. Its sender is told by the shop's name; the booking stays open, so it can be put right and handed in
 * again. The same reasons as the server's (COUNTER_REFUSAL_REASONS).
 */
export type CounterRefusalReason = 'forbidden_goods' | 'poorly_packed' | 'damaged' | 'too_big' | 'no_papers' | 'label_unreadable' | 'other';

export const COUNTER_REFUSAL_REASONS: ReadonlyArray<{ value: CounterRefusalReason; labelKey: MessageKey }> = [
  { value: 'forbidden_goods', labelKey: 'agent.refuse.r.forbiddenGoods' },
  { value: 'poorly_packed', labelKey: 'agent.refuse.r.poorlyPacked' },
  { value: 'damaged', labelKey: 'agent.refuse.r.damaged' },
  { value: 'too_big', labelKey: 'agent.refuse.r.tooBig' },
  { value: 'no_papers', labelKey: 'agent.refuse.r.noPapers' },
  { value: 'label_unreadable', labelKey: 'agent.refuse.r.labelUnreadable' },
  { value: 'other', labelKey: 'agent.refuse.r.other' },
];

export const REFUSE_NOTE_MAX = 200;

/** Ready to send: a reason, a photo, and for "something else" a few words. */
export function refuseReady(reason: CounterRefusalReason | '', photoRef: string, note: string): boolean {
  return Boolean(reason) && Boolean(photoRef) && (reason !== 'other' || note.trim().length > 0);
}

export function RefuseAtCounterSheet({
  open,
  parcelId,
  busy,
  upload,
  onRefuse,
  onClose,
}: {
  open: boolean;
  parcelId: string;
  busy?: boolean;
  upload: PhotoFieldProps['upload'];
  onRefuse: (reason: CounterRefusalReason, photoRef: string, note?: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [reason, setReason] = useState<CounterRefusalReason | ''>('');
  const [photoRef, setPhotoRef] = useState('');
  const [note, setNote] = useState('');
  const ready = refuseReady(reason, photoRef, note);
  return (
    <Sheet open={open} onClose={onClose} title={t('agent.refuse.title', { parcel: parcelId })}>
      <p class="t-body">{t('agent.refuse.lede')}</p>
      <Choice
        id="refuse-why"
        label={t('agent.refuse.why')}
        options={COUNTER_REFUSAL_REASONS.map((r) => ({ value: r.value, label: t(r.labelKey) }))}
        value={reason}
        onChange={(v) => setReason(v as CounterRefusalReason)}
      />
      {reason === 'other' ? (
        <div class="field">
          <label class="field__label" for="refuse-note">
            {t('agent.refuse.noteLabel')}
          </label>
          <input id="refuse-note" class="input" maxLength={REFUSE_NOTE_MAX} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
        </div>
      ) : null}
      <PhotoField id="refuse-photo" value={photoRef} label={t('agent.refuse.photo')} upload={upload} onCapture={setPhotoRef} />
      <Button chevron={false} busy={busy} disabled={!ready} onClick={() => reason && onRefuse(reason, photoRef, reason === 'other' ? note.trim() : undefined)}>
        {t('agent.refuse.confirm')}
      </Button>
      {reason && !photoRef ? <p class="hint">{t('agent.refuse.photoFirst')}</p> : null}
    </Sheet>
  );
}
