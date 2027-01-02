import { t } from '../../../shared/i18n';
export { wordsFirst } from '../../../shared/learn/practice-words';
import type { PracticeAnswer, PracticeCall, PracticeLesson } from '../../../shared/learn/practice-boot';
import { PRACTICE_SHOP } from './boot';

/**
 * 2026-12-14 — THE EXAMPLE WORLD OF THE SHOP APP'S PRACTICE ROUNDS: what SeeBuyGet's server would have said, for an example
 * shop with two example parcels. It answers the real Shop app (shared/learn/practice-boot.ts puts it in the server's place),
 * so each answer has the shape the server's own has. Nothing here is kept beyond the page, and nothing is sent anywhere.
 *
 * The examples are in the money and the country of whoever practises (the address says them; a name never), and their
 * numbers are ones no real parcel has.
 */

/** A parcel booked in the Send app for this shop: cash at the counter, then its label. */
export const BOOKED_HERE = 'TRY001';
/** A parcel booked for another shop: looked up here, it is refused. */
export const BOOKED_ELSEWHERE = 'TRY002';

/** A plain counter price in each money, so the example reads as a real one does. Any other money: the first. */
const CASH: Record<string, number> = { KES: 350, ETB: 280, UGX: 9000, TZS: 6500, RWF: 3500, EUR: 6.5, BGN: 12, RON: 30 };

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** A label that cannot be taken for a real one: it says in words that it is an example. */
function exampleLabel(parcelId: string, goingTo: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 240" role="img" aria-label="${esc(t('agent.learn.world.label'))}">` +
    `<rect x="4" y="4" width="392" height="232" fill="none" stroke="currentColor" stroke-width="4" stroke-dasharray="14 8"/>` +
    `<text x="200" y="56" fill="currentColor" font-family="sans-serif" font-size="26" font-weight="700" text-anchor="middle">${esc(t('agent.learn.world.label'))}</text>` +
    `<text x="200" y="118" fill="currentColor" font-family="monospace" font-size="44" font-weight="700" text-anchor="middle">${esc(parcelId)}</text>` +
    `<text x="200" y="164" fill="currentColor" font-family="sans-serif" font-size="20" text-anchor="middle">${esc(goingTo)}</text>` +
    `<text x="200" y="208" fill="currentColor" font-family="sans-serif" font-size="16" text-anchor="middle">${esc(t('agent.learn.world.labelNot'))}</text>` +
    `</svg>`
  );
}

const refuse = (status: number, code: string, detail: string): PracticeAnswer => ({ refuse: { status, code, detail } });

/** The example shop's shelf: three columns of four places, as a small counter has; all free. */
const SHELF_COLUMNS = ['Red', 'Orange', 'Amber'];
const SHELF_ROWS = 4;
/** How long a booked parcel's place is held, as on the server: a day. */
const HELD_FOR_MS = 24 * 3_600_000;

/** The lesson's world, for the country and the money the address named. */
export function shopWorld(asked: URLSearchParams): PracticeLesson['answer'] {
  const country = /^[A-Z]{2}$/.test(asked.get('country') ?? '') ? asked.get('country')! : 'KE';
  const currency = /^[A-Z]{3}$/.test(asked.get('currency') ?? '') ? asked.get('currency')! : 'KES';
  const cash = CASH[currency] ?? CASH.KES;
  const takenIn = new Set<string>();
  const opened = Date.now();
  const shopPath = `/v1/sbg/agents/${encodeURIComponent(PRACTICE_SHOP)}`;

  return (call: PracticeCall): PracticeAnswer | null => {
    const { method, path } = call;
    const at = decodeURIComponent(path);

    if (method === 'GET') {
      if (path === shopPath || at === `/v1/sbg/agents/${PRACTICE_SHOP}`) {
        return {
          data: {
            agentId: 'practice',
            did: PRACTICE_SHOP,
            shopName: t('agent.learn.world.shop'),
            zone: `${country}-EXAMPLE`,
            country,
            openState: 'open',
            pricePerParcel: Math.round(cash * 10) / 100,
            status: 'ACTIVE',
            balance: cash * 20,
            currency,
            parcelPrice: Math.round(cash * 10) / 100,
            rating: null,
            locatedBy: 'pin',
            setUpLeft: [],
          },
        };
      }
      if (at.endsWith('/can-transact')) return { data: { ok: true, canTransact: true, balance: cash * 20, currency } };
      if (at.endsWith('/funding')) return { data: { open: null } };
      if (at === '/v1/sbg/custody-cap') return { data: { capped: false } };
      // Where the phone is read to be: the country of whoever practises, so a phone number starts as theirs does.
      if (at === '/v1/sbg/visitor') return { data: { country } };
      if (at.endsWith('/shelf')) {
        // The parcel booked for this shop holds a place until it is brought, as a real booking does.
        const waiting = !takenIn.has(BOOKED_HERE);
        const capacity = SHELF_COLUMNS.length * SHELF_ROWS;
        return {
          data: {
            grid: SHELF_COLUMNS.flatMap((color, c) => Array.from({ length: SHELF_ROWS }, (_, r) => ({ label: `${color}-${r + 1}`, color, row: r + 1, col: c + 1 }))),
            capacity,
            available: capacity - (waiting ? 1 : 0),
            held: waiting ? 1 : 0,
            expected: waiting ? [{ parcelId: BOOKED_HERE, from: 'sender', size: 'M', heldUntil: new Date(opened + HELD_FOR_MS).toISOString(), state: 'held', nextStop: t('agent.learn.world.destShop') }] : [],
          },
        };
      }
      // A label for a thermal printer is a file on the phone: not in a practice round.
      if (at.endsWith('/label.zpl')) return refuse(409, 'INVALID_STATE', t('learn.practice.notPart'));
      if (at === '/v1/sbg/notifications/inbox') return { data: { items: [], unread: 0, total: 0 } };
      const look = /^\/v1\/sbg\/parcels\/([^/]+)\/intake-preview$/.exec(at);
      if (look) {
        const id = look[1].toUpperCase();
        if (id === BOOKED_ELSEWHERE) return refuse(403, 'WRONG_PUDO', t('agent.learn.world.otherShop'));
        if (id !== BOOKED_HERE) return refuse(404, 'NOT_FOUND', '');
        const taken = takenIn.has(id);
        return {
          data: {
            parcelId: id,
            kind: 'peer_send',
            senderSaidNothingForbidden: true,
            status: taken ? 'At_PUDO' : 'Created',
            intakeReady: !taken,
            size: 'M',
            weightKg: 2,
            fragile: false,
            destZone: `${country}-EXAMPLE`,
            destShopName: t('agent.learn.world.destShop'),
            cashDue: cash,
            weighs: false,
            currency,
          },
        };
      }
      return null;
    }

    if (method === 'POST') {
      if (at === '/v1/sbg/media') return { status: 201, data: { mediaId: 'practice-photo' } };
      if (at.endsWith('/ping')) return { data: {} };
      // No payment came in a practice round, so none is looked for.
      if (/\/receipts(\/forget|\/picture)?$/.test(at)) return refuse(409, 'INVALID_STATE', t('learn.practice.notPart'));
      const intake = /^\/v1\/sbg\/parcels\/([^/]+)\/intake$/.exec(at);
      if (intake && intake[1].toUpperCase() === BOOKED_HERE) {
        takenIn.add(BOOKED_HERE);
        return { status: 201, data: { parcelId: BOOKED_HERE, status: 'At_PUDO', label: { svg: exampleLabel(BOOKED_HERE, t('agent.learn.world.destShop')) } } };
      }
    }
    return null;
  };
}

/** The Shop app's lessons, by name. Every one of them runs in the same example shop. */
export function shopLesson(_lesson: string, asked: URLSearchParams): PracticeLesson {
  return { answer: shopWorld(asked), notPart: () => t('learn.practice.notPart') };
}
