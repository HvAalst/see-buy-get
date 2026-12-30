import type { ComponentChildren } from 'preact';
import { Icon, QrBlock, type IconName } from '../ui';
import './phoneDrawing.css';

/*
 * 2026-12-30 — A PHONE, DRAWN, for the two step-throughs about a payment code (the owner: "with their QR code needs a short training like pairing
 * tv screens"): the seller's (apps/vendor/seller/QrGuide.tsx) and the buyer's (apps/home/screens/PayCodeGuide.tsx). A frame with the name of
 * the app in it, and rows as an app has them. A row the reader can try is a button; the one meant is told by its thicker frame and its sign,
 * never by a colour.
 */

/** What the drawn code holds: nothing that pays anybody. */
export const DRAWN_CODE = 'SeeBuyGet';

export function DrawnPhone({ title, label, children }: { title: string; /** For whoever does not see the drawing. */ label?: string; children: ComponentChildren }) {
  return (
    <div class="payphone" role="group" aria-label={label ?? title}>
      <span class="payphone__title">{title}</span>
      {children}
    </div>
  );
}

export function PhoneRow({ icon, meant, onTap, children }: { icon: IconName; /** The one to tap in life. */ meant?: boolean; /** The reader tries it here. */ onTap?: () => void; children: ComponentChildren }) {
  const cls = `payphone__row${meant ? ' payphone__row--meant' : ''}`;
  const inside = (
    <>
      <Icon name={icon} size={18} />
      <span>{children}</span>
      {meant ? <Icon name="chevronRight" size={18} /> : null}
    </>
  );
  return onTap ? (
    <button type="button" class={cls} onClick={onTap}>
      {inside}
    </button>
  ) : (
    <span class={cls}>{inside}</span>
  );
}

export function PhoneCode({ value = DRAWN_CODE, size = 104, label }: { value?: string; size?: number; label: string }) {
  return (
    <span class="payphone__code">
      <QrBlock value={value} size={size} ecc="M" label={label} />
    </span>
  );
}

/** Two phones beside each other: whoever pays, and whoever shows the code. */
export const TwoPhones = ({ children }: { children: ComponentChildren }) => <div class="payphones">{children}</div>;
