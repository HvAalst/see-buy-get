import { Icon, type IconName } from '../ui';

/**
 * 2026-12-23 — ONE THING BESIDE THE MESSAGE FIELD, AS ITS SIGN: the camera, the gallery, the microphone (the owner: "Take a photo and
 * Choose from the gallery should follow common practice"). Every chat a phone comes with draws them so, in a row under or beside the
 * field, without words; the words are there for a screen reader and for a pointer that rests on it.
 */
export function ChatIcon({ icon, label, busy = false, disabled = false, onClick }: { icon: IconName; label: string; busy?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" class="chatbox__ic" aria-label={label} title={label} aria-busy={busy} disabled={disabled || busy} onClick={onClick}>
      <Icon name={icon} size={24} />
    </button>
  );
}
