import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { SbgError } from '../../../lib/sbg';
import { CodeWayChoice, OtherWays, rememberedWay, type CodeWay } from '../../../shared/account/CodeWays';
import { formatDate, useT } from '../../../shared/i18n';
import { Button, CodeBoxes, Icon, OpenInMaps, PhoneField, type IconName } from '../../../shared/ui';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import { ShopWeek } from '../../../shared/ui/ShopWeek';
import { homeConfig } from '../api';
import { CONTACT_PATH } from '../help';
import { normalizePhone, phoneLooksValid } from '../logic';
import { shopWhere, type OrderDoors, type OrderShop } from '../order';
import { SELLING_PAGE, pathIn, splitLocale } from '../sitePaths';

/*
 * 2026-12-30 — what the two halves of the page of an order link share (OrderForm.tsx before the order, OrderMine.tsx after it): a day and a
 * time as they are said, what is said in a frame of its own, the shop, and the phone number with its code.
 */

/** "Saturday 2 January": the day somebody goes to a shop is known by its name. */
export const dayOf = (iso: string): string => formatDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });
export const timeOf = (iso: string): string => formatDate(iso, { timeStyle: 'short' });
export const momentOf = (iso: string): string => formatDate(iso, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

/** A thing said in a frame of its own, with a sign before its words. */
export function Said({ icon, title, alert, children }: { icon: IconName; title?: string; alert?: boolean; children?: ComponentChildren }) {
  return (
    <div class="ord__said" role={alert ? 'alert' : 'status'}>
      <Icon name={icon} size={24} />
      <div>
        {title ? <p class="ord__saidt">{title}</p> : null}
        {children}
      </div>
    </div>
  );
}

/** What the address carries from a page opened from our Store page to the next one: the way back stays. */
export const FROM_STORE = 'from=store';
/** Was this page opened from our Store page (/store/), by itself or by way of another of the seller's? */
export function fromStorePage(): boolean {
  if (new URLSearchParams(location.search).get('from') === 'store') return true;
  try {
    const before = new URL(document.referrer);
    return before.origin === location.origin && SELLING_PAGE.test(splitLocale(before.pathname).rest);
  } catch {
    return false; // opened from nowhere we know: a chat, or an address typed
  }
}

/**
 * 2026-12-31 — THE WAY BACK TO OUR STORE PAGE (the owner: "from the example store of hana, there is no back button to the main sbg/store page").
 * On the example always, and at a seller's for whoever came from there. A buyer who came from the seller's own chat is not led to other sellers.
 */
export function BackToStore({ example }: { example: boolean }) {
  const t = useT();
  if (!example && !fromStorePage()) return null;
  return (
    <p class="ord__back">
      <a class="land__link" href={pathIn(splitLocale(location.pathname).locale, '/store/')}>
        <Icon name="arrowLeft" size={20} />
        {t('order.page.toStore')}
      </a>
    </p>
  );
}

/** Our own form, with what it is about chosen. */
export function WriteToUs({ topic }: { topic: 'parcel' | 'money' }) {
  const t = useT();
  return (
    <a class="land__link" href={`${CONTACT_PATH}?topic=${topic}`}>
      <Icon name="chat" size={20} />
      {t('order.write')}
    </a>
  );
}

/** The shop: its name, where it is, when it is open, and the way there. */
export function ShopCard({ shop, route }: { shop: OrderShop; route?: boolean }) {
  const t = useT();
  return (
    <div class="ord__card">
      <p class="ord__shopname">
        <Icon name="home" size={22} />
        <span><bdi>{shop.shopName}</bdi></span>
      </p>
      <p class="land__p">
        <bdi>{shopWhere(shop)}</bdi>
      </p>
      <ShopWeek card={{ week: shop.week, clock: shop.clock, closedDays: shop.closures }} fold />
      {route && shop.location ? <OpenInMaps point={shop.location} label={t('order.facts.route')} /> : null}
    </div>
  );
}

/** A number, and the code sent to it: what is typed, and what became of it. */
export interface PhoneCode {
  phone: string;
  setPhone: (phone: string) => void;
  via: CodeWay;
  setVia: (via: CodeWay) => void;
  sentAt?: number;
  otp: string;
  setOtp: (otp: string) => void;
  /** The code itself, where no text goes out. */
  issued?: string;
  sending: boolean;
  valid: boolean;
  /** Sends a code; the refusal, where there is one. */
  send: (via?: CodeWay) => Promise<SbgError | null>;
  /** Another number: the code of the first is no use. */
  forget: () => void;
}
export function usePhoneCode(doors: OrderDoors, code: string, first: { phone?: string; via?: CodeWay; sentAt?: number }): PhoneCode {
  const example = doors.example;
  const [phone, setPhone] = useState(example?.phone ?? first.phone ?? '');
  const [via, setVia] = useState<CodeWay>(first.via ?? (example ? 'sms' : rememberedWay()));
  const [sentAt, setSentAt] = useState<number | undefined>(first.sentAt);
  const [otp, setOtp] = useState('');
  const [issued, setIssued] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const send = async (way: CodeWay = via) => {
    if (busy.current) return null;
    busy.current = true;
    setSending(true);
    const r = await doors.sendCode(code, normalizePhone(phone), way);
    busy.current = false;
    setSending(false);
    if (r.error) return r.error;
    setVia(way);
    setOtp(example?.otp ?? '');
    setIssued(example?.otp ?? r.data.code);
    setSentAt(Date.now());
    return null;
  };
  return { phone, setPhone, via, setVia, sentAt, otp, setOtp, issued, sending, valid: phoneLooksValid(phone), send, forget: () => setSentAt(undefined) };
}

/** The box for the number, and by which app the code comes where the country offers one. */
export function PhoneBox({ doors, p, country, hint }: { doors: OrderDoors; p: PhoneCode; /** Where the order is collected. */ country?: string; hint?: string }) {
  const t = useT();
  const example = doors.example;
  return (
    <>
      <div class="field">
        <label class="field__label" for="ord-phone">
          {t('home.join.phone.label')}
        </label>
        {/* The example asks nobody for a number: the box is filled in, and no country is looked up for it. */}
        {example ? <input id="ord-phone" class="input" type="tel" dir="ltr" readOnly value={p.phone} aria-describedby="ord-phone-hint" /> : <PhoneField id="ord-phone" value={p.phone} onInput={p.setPhone} country={country} enterKeyHint="send" />}
        {example ?? hint ? (
          <p class="land__fine" id="ord-phone-hint">
            {example ? t('order.example.phone') : hint}
          </p>
        ) : null}
      </div>
      {example ? null : <CodeWayChoice config={homeConfig()} phone={p.phone} value={p.via} onChange={p.setVia} />}
    </>
  );
}

/** The six digits, and a new code where none came. */
export function CodeBox({ doors, p, busy, onRefused }: { doors: OrderDoors; p: PhoneCode; busy: boolean; onRefused: (sentence: string) => void }) {
  const t = useT();
  const again = async (way?: CodeWay) => {
    const no = await p.send(way);
    if (no) onRefused(refusalSentence(no));
    return no ? null : way;
  };
  return (
    <>
      <p class="land__p" role="status">
        {t('order.you.sent')}{' '}
        <b>
          <bdi dir="ltr">{p.phone}</bdi>
        </b>
      </p>
      <div class="field">
        <span class="field__label">{t('order.you.code')}</span>
        <CodeBoxes id="ord-otp" length={6} label={t('order.you.code')} value={p.otp} onInput={p.setOtp} disabled={busy} />
        {p.issued ? <p class="land__fine">{t('home.join.code.sandbox', { code: p.issued })}</p> : null}
      </div>
      {doors.example ? null : (
        <div class="ord__acts">
          <Button variant="link" icon="refresh" busy={p.sending} onClick={() => void again()}>
            {t('account.device.again')}
          </Button>
          <OtherWays config={homeConfig()} phone={p.phone} sentAt={p.sentAt} sentVia={p.via} busy={p.sending} onSend={again} />
        </div>
      )}
    </>
  );
}
