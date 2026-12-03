import { useT } from '../i18n';
import type { ScanKind } from '../scan';
import { stickerScanned, type StickerShown } from '../sticker';
import { Icon } from './Icon';
import { ScanField } from './ScanField';

/**
 * 2026-12-03 — A STICKER SCANNED, OR ITS NUMBER TYPED WITH ITS CHECK CODE (the owner: "a QR and a code that needs to
 * match"). The box shows the number only; a scan keeps the QR code's text aside (the secret in it is never put in the
 * box), and typing in the box drops it again, as the number may now be another one. A number typed asks for the check
 * code printed under the QR code — or, where five wrong ones closed typing for it, says to scan.
 */
export interface StickerFieldProps {
  id: string;
  label: string;
  expect: ScanKind;
  shown: StickerShown;
  onShown: (shown: StickerShown) => void;
  check: string;
  onCheck: (check: string) => void;
  /** Fired when a value arrives by camera, with what it showed. */
  onScan?: (shown: StickerShown) => void;
  placeholder?: string;
  /** Typing closed for this sticker (five wrong check codes): the QR code only. */
  closed?: boolean;
  disabled?: boolean;
  /** Said under the check code instead of the general hint (a bag's, a vehicle's). */
  checkHint?: string;
}

export function StickerField({ id, label, expect, shown, onShown, check, onCheck, onScan, placeholder, closed, disabled, checkHint }: StickerFieldProps) {
  const t = useT();
  return (
    <>
      <ScanField
        id={id}
        label={label}
        value={shown.code}
        upper
        expect={expect}
        placeholder={placeholder}
        onValue={(v) => onShown(stickerScanned(v))}
        onScan={onScan ? (v) => onScan(stickerScanned(v)) : undefined}
      />
      {shown.qr ? (
        <p class="hint">
          <Icon name="check" size={16} /> {t('common.sticker.scanned')}
        </p>
      ) : shown.code ? (
        closed ? (
          <p class="hint">{t('common.sticker.closed')}</p>
        ) : (
          <div class="field">
            <label class="field__label" for={`${id}-check`}>
              {t('common.sticker.checkLabel')}
            </label>
            <input
              id={`${id}-check`}
              class="input input--mono"
              value={check}
              maxLength={7}
              autocapitalize="characters"
              autocomplete="off"
              spellcheck={false}
              disabled={disabled}
              onInput={(e) => onCheck(e.currentTarget.value.toUpperCase())}
            />
            <span class="hint">{checkHint ?? t('common.sticker.checkHint')}</span>
          </div>
        )
      ) : null}
    </>
  );
}
