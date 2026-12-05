import type { SbgError } from '../../lib/sbg';
import { useFiscalAsked } from '../fiscalAsked';
import { useT } from '../i18n';
import { bsnRefused, looksLikeBsn, noBsnIn } from '../idNumbers';
import { Abbreviated } from './Abbr';
import { CheckGate } from './CheckGate';

/**
 * Where the note stands: `app` — the phone apps' look (screens.css `hint`, the shared tick); `console` — the console's and
 * the Business app's (console.css `chint`, the console's own tick), so a screen drawn in that look keeps it.
 */
export type NoteLook = 'app' | 'console';

/**
 * 2026-12-05 — UNDER EVERY FIELD WHERE AN ID NUMBER IS TYPED (the owner: "In the Netherlands it is recommended not to share
 * bsn as it is used for identity fraud"). Where the registration is in a country whose law keeps the citizen service number
 * out, a line says to type the card's or passport's own number, never the BSN. And once the server has refused a number as
 * a BSN — or the person has said so already — a tick: "This is the number of a card or passport from another country",
 * which the screen sends as `foreignDocument`. `country` is the registration's, where the screen knows it; with none, only
 * the tick after a refusal. `plain`: the front door, which loads the short forms' words only with its help (english.ts) —
 * the sentence says the term in full anyway.
 */
export function IdNumberNote({
  country,
  typed,
  error,
  foreign,
  onForeign,
  plain = false,
  look = 'app',
}: {
  country?: string | null;
  /** What is in the field now: a number shaped like a BSN, where the BSN is kept out, asks at once (the server's own test). */
  typed?: string;
  error?: SbgError | null;
  foreign: boolean;
  onForeign: (yes: boolean) => void;
  plain?: boolean;
  look?: NoteLook;
}) {
  const t = useT();
  useFiscalAsked();
  const noBsn = noBsnIn(country);
  const asked = foreign || bsnRefused(error) || (noBsn && looksLikeBsn(typed));
  if (!noBsn && !asked) return null;
  const line = plain ? t('common.idNumber.noBsn') : <Abbreviated text={t('common.idNumber.noBsn')} />;
  return (
    <>
      {noBsn ? <p class={look === 'console' ? 'chint' : 'hint'}>{line}</p> : null}
      {asked && look === 'console' ? (
        <label class="cfield cfield--check">
          <input type="checkbox" checked={foreign} onChange={(e) => onForeign(e.currentTarget.checked)} />
          <span>{t('common.idNumber.foreign')}</span>
        </label>
      ) : null}
      {asked && look !== 'console' ? (
        <CheckGate items={[{ key: 'foreign', label: t('common.idNumber.foreign') }]} checked={foreign ? ['foreign'] : []} onChange={(keys) => onForeign(keys.length > 0)} />
      ) : null}
    </>
  );
}

/**
 * 2026-12-05 — BESIDE EVERY PHOTO OF AN ID: where the registration is in such a country, cover the citizen service number
 * before the photo is taken (the government's free KopieID app does it). Staff send back a photo where it can be read.
 */
export function BsnCoverNote({ country, plain = false, look = 'app' }: { country?: string | null; plain?: boolean; look?: NoteLook }) {
  const t = useT();
  useFiscalAsked();
  if (!noBsnIn(country)) return null;
  return <p class={look === 'console' ? 'chint' : 'hint'}>{plain ? t('common.idNumber.coverBsn') : <Abbreviated text={t('common.idNumber.coverBsn')} />}</p>;
}
