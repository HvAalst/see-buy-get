import type { CodeWay } from '../../../shared/account/CodeWays';
import { readDeviceKey, saveDeviceKey } from '../../../shared/account/pin';
import { secretBody } from '../../../shared/account/unlock';
import type { Agreement } from '../../../shared/documents/documents';
import {
  createNotificationsApi,
  createSeededClient,
  narrow,
  publicRequest,
  purgeTokens,
  tokenKeyFor,
  type NotificationsApi,
  type Result,
  type SeededAppClient,
} from '../../../lib/sbg';
import { createMediaApi } from '../../../lib/sbg/personas/media';
import type { components } from '../../../lib/sbg/schema';
import { vendorConfig } from '../api';
import type { NetworkPoint } from '../types';

/**
 * 2026-12-30 — THE STORE APP FOR SOMEBODY WHO SELLS IN A CHAT (backend sale.types.ts says what that is). They are a person with a phone
 * number and a PIN, not a shop with an email and a password: they sign in as themselves, and that sign-in opens their store
 * (`identity/switch`). What it opens reads and does only what a seller does (`/v1/sbg/seller/me…`).
 *
 * On the phone stays who sells here and the number they signed in with, so coming back is one PIN. Never a token, never the PIN.
 */

type S = components['schemas'];
export type SellerView = S['SellerView'];
export type SaleLinkView = S['SaleLinkView'];
export type SaleOrderView = S['SaleOrderView'];
export type SellerSales = S['SellerSales'];
export type SaleLinkInput = S['SaleLinkDto'];
export type SellerPayWay = S['SellerPayWaySet'];

/* --------------------------------------------------------------- before a token -- */

export function requestOtp(phone: string, via?: CodeWay): Promise<Result<{ sent: boolean; code?: string }>> {
  return publicRequest(vendorConfig(), '/v1/sbg/auth/phone/request', { body: { phone, ...(via ? { via } : {}) } });
}

export function verifyOtp(phone: string, code: string): Promise<Result<{ verified: boolean }>> {
  return publicRequest(vendorConfig(), '/v1/sbg/auth/phone/verify', { body: { phone, code } });
}

export interface PersonAuth {
  personId: string;
  hasPin: boolean;
  token: { access_token: string; expires_in?: number };
}

export function pinLogin(phone: string, pin: string): Promise<Result<PersonAuth>> {
  return publicRequest<PersonAuth>(vendorConfig(), '/v1/sbg/identity/login', { body: { phone, ...secretBody(pin), device: readDeviceKey(phone) } });
}

/** A forgotten PIN replaced: the number confirmed by its code, and the recovery email where the server asks for it. */
export async function enroll(phone: string, pin: string, recovery?: { email: string; code: string }, agreement?: Agreement | null): Promise<Result<PersonAuth>> {
  const r = await publicRequest<PersonAuth & { device?: string }>(vendorConfig(), '/v1/sbg/identity/enroll', { body: { phone, pin, device: readDeviceKey(phone), ...(recovery ? { email: recovery.email, emailCode: recovery.code } : {}), ...(agreement ? { agreement } : {}) } });
  // The code was typed on this device: it is handed the key the PIN is asked with from now on.
  saveDeviceKey(phone, r.data?.device);
  return r;
}

/** From the person to their store: a session that carries both, so their account and their store are one sign-in. */
export function openStore(personToken: string): Promise<Result<{ entityDid: string; token: { access_token: string; expires_in?: number } }>> {
  return publicRequest(vendorConfig(), '/v1/sbg/identity/switch', { body: { role: 'vendor' }, bearer: personToken });
}

/* ------------------------------------------------------------------- signed in -- */

export interface SellerApi {
  /** The shops of the map as this seller sees them: in a country open to testers only, the public map has none (2026-12-31). */
  points(): Promise<Result<NetworkPoint[]>>;
  me(): Promise<Result<SellerView>>;
  sales(): Promise<Result<SellerSales>>;
  /** The photo of their ID, and the name they sell under where they changed it: our staff look at both. */
  sendIdPhoto(photoRef: string, name?: string): Promise<Result<SellerView>>;
  /** `pin` where there was one before: the server asks it for a change. */
  setPayWay(body: { payTo?: string; code?: string; pin?: string }): Promise<Result<SellerView>>;
  makeLink(body: SaleLinkInput): Promise<Result<SaleLinkView>>;
  closeLink(linkId: string): Promise<Result<SaleLinkView>>;
  /** On their page for everybody, or only for who gets the link. */
  linkOnPage(linkId: string, onPage: boolean): Promise<Result<SaleLinkView>>;
  money(orderId: string, here: boolean): Promise<Result<SaleOrderView>>;
  cancel(orderId: string): Promise<Result<SaleOrderView>>;
  back(orderId: string, way: 'home' | 'here'): Promise<Result<SaleOrderView>>;
  uploadMedia(kind: 'goods' | 'kyc_id', dataUrl: string, thumbDataUrl?: string): Promise<Result<{ mediaId: string }>>;
  mediaBlob(mediaId: string, variant?: 'full' | 'thumb'): Promise<Result<Blob>>;
}

export interface SellerClient {
  api: SellerApi;
  client: SeededAppClient;
  notifications: NotificationsApi;
}

const TOKEN_PREFIX = 'sbg:seller:';

export function createSellerClient(did: string): SellerClient {
  const client = createSeededClient(vendorConfig(), tokenKeyFor(TOKEN_PREFIX, did));
  const { sbg } = client;
  const media = createMediaApi(sbg);
  const typed = <T>(r: Promise<Result<unknown>>): Promise<Result<T>> => r.then((x) => ({ ...x, data: x.data == null ? null : narrow<T>(x.data) }) as Result<T>);
  return {
    client,
    notifications: createNotificationsApi(sbg),
    api: {
      points: () => typed(sbg.request((c) => c.GET('/v1/sbg/network/points/mine'))),
      me: () => typed(sbg.request((c) => c.GET('/v1/sbg/seller/me', {}))),
      sales: () => typed(sbg.request((c) => c.GET('/v1/sbg/seller/me/sales', {}))),
      sendIdPhoto: (photoRef, name) => typed(sbg.request((c) => c.POST('/v1/sbg/seller/me/id-photo', { body: { photoRef, ...(name ? { name } : {}) } }))),
      setPayWay: (body) => typed(sbg.request((c) => c.PUT('/v1/sbg/seller/me/pay-way', { body }))),
      makeLink: (body) => typed(sbg.request((c) => c.POST('/v1/sbg/seller/me/links', { body }))),
      closeLink: (linkId) => typed(sbg.request((c) => c.POST('/v1/sbg/seller/me/links/{linkId}/close', { params: { path: { linkId } } }))),
      linkOnPage: (linkId, onPage) => typed(sbg.request((c) => c.POST('/v1/sbg/seller/me/links/{linkId}/page', { params: { path: { linkId } }, body: { onPage } }))),
      money: (orderId, here) => typed(sbg.request((c) => c.POST('/v1/sbg/seller/me/orders/{orderId}/money', { params: { path: { orderId } }, body: { here } }))),
      cancel: (orderId) => typed(sbg.request((c) => c.POST('/v1/sbg/seller/me/orders/{orderId}/cancel', { params: { path: { orderId } } }))),
      back: (orderId, way) => typed(sbg.request((c) => c.POST('/v1/sbg/seller/me/orders/{orderId}/back', { params: { path: { orderId } }, body: { way } }))),
      uploadMedia: (kind, dataUrl, thumbDataUrl) => typed(media.uploadMedia(kind, dataUrl, thumbDataUrl) as Promise<Result<unknown>>),
      mediaBlob: (id, variant) => typed(media.mediaBlob(id, variant) as unknown as Promise<Result<unknown>>),
    },
  };
}

export const purgeSellerTokens = (keepDid: string | null): void => purgeTokens(TOKEN_PREFIX, keepDid);

/* --------------------------------------------------------------- who sells here -- */

const DID_KEY = 'glos-seller-did';
const PHONE_KEY = 'glos-seller-phone';
/** The Store app's own "somebody is signed in here", which the front page reads (shared/signedInHere.ts): a seller's store is one. */
const STORE_KEY = 'glos-vendor-id';

function kept(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}
function keep(key: string, value: string | null): void {
  try {
    if (value == null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, value);
  } catch {
    /* nothing can be kept here: the next visit asks for the number again */
  }
}

export const readSeller = (): string | null => kept(DID_KEY);
export const readSellerPhone = (): string | null => kept(PHONE_KEY);
/** Whether the Store app opens on a seller's part here: somebody who sells in a chat signed up or in on this phone last. */
export const sellsHere = (): boolean => Boolean(readSeller() || readSellerPhone());
export function rememberSeller(did: string, phone: string, vendorId?: string): void {
  keep(DID_KEY, did);
  keep(PHONE_KEY, phone);
  if (vendorId) keep(STORE_KEY, vendorId);
}
/** Signed out: the number stays, so signing back in is one PIN. */
export function signedOutSeller(): void {
  keep(DID_KEY, null);
  keep(STORE_KEY, null);
}
export function forgetSeller(): void {
  signedOutSeller();
  keep(PHONE_KEY, null);
}
