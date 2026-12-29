import type { MessageKey } from '../../shared/i18n';
import type { Membership } from './api';

/**
 * 2026-11-20 — THE PARTNER APP'S SECTIONS (the payments plan, 3c): what the partner owes — in all and every step, newest
 * first — and what it owes each hand. Both top-level, so Back from either is home. 2026-12-26 — `pay` and `prices`: a carrier's, where
 * SeeBuyGet only matches (carrier.ts `sectionsOf`). 2026-12-29 — `bank`: its own account for SeeBuyGet money (bank.ts); `mail`: the email
 * of its country, where it answers it (mail.ts).
 */
export type Section = 'home' | 'hands' | 'money' | 'pay' | 'prices' | 'bank' | 'mail';

/** A phone's width, under which the door's card is the whole screen (partner.css). */
export const PHONE_MAX = 560;

/**
 * WHICH PARTNER OPENS BY ITSELF: none while an invitation waits to be answered; the one opened last, if the person is still
 * in it; the only one, if there is one. Otherwise the list.
 */
export function openOnArrival(items: Membership[], last: string | null): string | null {
  if (items.some((m) => m.state === 'invited')) return null;
  const joined = items.filter((m) => m.state === 'joined');
  if (last && joined.some((m) => m.entityId === last)) return last;
  return joined.length === 1 ? joined[0].entityId : null;
}

export function phoneReady(phone: string): boolean {
  return phone.replace(/\D/g, '').length >= 9;
}

/** 2026-12-26 — the form of the landing page, and the place of it on the page (`/partner/#apply`). */
export const APPLY_AT = 'apply';
export interface ApplyForm {
  company: string;
  country: string;
  contact: string;
  email: string;
  phone: string;
  about: string;
  /** Empty when a person fills it in: the server drops what a form-filling machine sends. */
  website: string;
}
export const blankApply = (country: string): ApplyForm => ({ company: '', country, contact: '', email: '', phone: '', about: '', website: '' });

/** The first thing the form still needs, in words — or null when it can be sent. The server asks the same of it. */
export function applyReady(f: ApplyForm): MessageKey | null {
  if (f.company.trim().length < 2) return 'partner.land.form.needCompany';
  if (!f.country) return 'partner.land.form.needCountry';
  if (f.contact.trim().length < 2) return 'partner.land.form.needContact';
  if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return 'partner.land.form.needEmail';
  if (!phoneReady(f.phone)) return 'partner.land.form.needPhone';
  if (f.about.trim().length < 20) return 'partner.land.form.needAbout';
  return null;
}

export function digitsReady(value: string, length: number): boolean {
  return new RegExp(`^\\d{${length}}$`).test(value);
}
