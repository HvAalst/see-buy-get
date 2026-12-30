import { readerLocale, t } from '../../../shared/i18n';
export { wordsFirst } from '../../../shared/learn/practice-words';
import type { PracticeAnswer, PracticeCall, PracticeLesson } from '../../../shared/learn/practice-boot';
import { examplePicture, examplePlace, exampleAt, practiceCountry, practiceCurrency } from '../../../shared/learn/practice-examples';
import type { BusinessView, PostedLoad } from '../api';
import type { SealView } from '../../../shared/seals';
import { PRACTICE_BUSINESS_ID } from './boot';

/**
 * 2026-12-25 — THE EXAMPLE WORLD OF THE BUSINESS APP'S PRACTICE ROUND ("Sending a load in the country"): what SeeBuyGet's server
 * would have said, for an example business (a shipper, checked, the reader its owner) with three places saved, a load that was
 * delivered (its consignment note to read, a problem to report on it) and a load whose goods were refused at the door and wait for
 * the sender's answer. A load posted in the round appears in the list and opens: a seal can be written on it and the instructions
 * for the driver changed. It answers the real Business app (shared/learn/practice-boot.ts puts it in the server's place), so each
 * answer has the shape the server's own has. Nothing here is kept beyond the page, and nothing is sent anywhere.
 *
 * The examples are in the money and the country of whoever practises (the address says them; a name never). Their codes are ones
 * no real load has. Where the phone is is never asked for, and no position is made up: an address typed in the round is answered by
 * the example world's address search, with an example place.
 */

/** The load that was delivered: its note to read, and a problem to report on it. */
export const DELIVERED = 'frt_practice_done';
export const DELIVERED_CODE = 'FRT-TRY1';
/** The load whose goods were refused at the door. */
export const REFUSED = 'frt_practice_refused';
export const REFUSED_CODE = 'FRT-TRY2';
/** The delivered load's note, as the archive keeps it. */
export const NOTE_ID = 'note_practice';
/** A seal number the round asks to be typed: no real seal has it. */
export const SEAL_NUMBER = 'TRY48213';
/** The three places the example business has saved: where goods are collected, where they go, and another place. */
export const SITE_FROM = 'site_practice_from';
export const SITE_TO = 'site_practice_to';
export const SITE_OTHER = 'site_practice_other';

/** What an example load was agreed at, in each money: a figure of the size a small load has there. Any other money: the first. */
const PRICE: Record<string, number> = { KES: 18000, ETB: 9000, UGX: 450000, TZS: 330000, RWF: 160000, EUR: 260, BGN: 500, RON: 1300 };
export const examplePrice = (currency: string): number => PRICE[currency] ?? PRICE.KES;

/** The countries the example catalogue lists: those every round may be read in. */
const COUNTRIES = ['KE', 'ET', 'UG', 'TZ', 'RW', 'NL', 'BG', 'RO'];

const refuse = (status: number, code: string, detail: string, params?: Record<string, unknown>): PracticeAnswer => ({ refuse: { status, code, detail, ...(params ? { params } : {}) } });

/** The country's name in the reader's language, as a country is said on the app's own rows. */
function countryName(code: string): string {
  try {
    return new Intl.DisplayNames([readerLocale() ?? 'en'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

type Site = { siteId: string; kind: 'port' | 'clearance' | 'delivery' | 'loading'; name: string; location: { lat: number; lng: number }; address?: string; from: 'pin' | 'address' };

const SEAL_CLASSES = ['I', 'S', 'H'];
const CLAIM_KINDS = ['damaged', 'short', 'not_received'];
const CHOICES = ['back', 'elsewhere', 'give_up'];

/** The lesson's world, for the country and the money the address named. */
export function businessWorld(asked: URLSearchParams): PracticeLesson['answer'] {
  const country = practiceCountry(asked);
  const currency = practiceCurrency(asked);
  const price = examplePrice(currency);
  const opened = Date.now();
  const spot = (east = 0, north = 0) => examplePlace(country, east, north);

  const business = (): BusinessView => ({
    entityId: PRACTICE_BUSINESS_ID,
    name: t('business.practice.world.business'),
    country,
    activities: ['shipper'],
    registrationNo: 'EX-0001',
    check: { state: 'verified', verifiedAt: exampleAt(-30 * 24 * 60, opened), missing: [] },
    createdAt: exampleAt(-60 * 24 * 60, opened),
    you: { memberId: 'mem_practice', name: t('business.practice.world.owner'), role: 'owner', state: 'joined', phoneEnds: '0000', invitedBy: '', invitedAt: exampleAt(-60 * 24 * 60, opened), joinedAt: exampleAt(-60 * 24 * 60, opened), you: true },
  });

  // What changes as the round goes: the places saved, the loads, each load's seals, the photographs sent, the loads numbered.
  const sites: Site[] = [
    { siteId: SITE_FROM, kind: 'delivery', name: t('business.practice.world.from'), location: spot(0, 0), from: 'pin' },
    { siteId: SITE_TO, kind: 'delivery', name: t('business.practice.world.to'), location: spot(6, 3), from: 'pin' },
    { siteId: SITE_OTHER, kind: 'delivery', name: t('business.practice.world.other'), location: spot(-4, 5), from: 'pin' },
  ];
  const seals = new Map<string, SealView[]>();
  let nextLoad = 3;
  let nextSeal = 1;
  let nextPhoto = 1;
  const driver = () => ({ driverName: t('business.practice.world.driver'), plate: 'EX 123', vehicleClass: 'van' });

  const loads: PostedLoad[] = [
    {
      freightId: DELIVERED,
      code: DELIVERED_CODE,
      description: t('business.practice.world.goodsDone'),
      pickupLabel: t('business.practice.world.from'),
      destLabel: t('business.practice.world.to'),
      weightKg: 200,
      packages: 10,
      packageLines: [{ count: 10, kind: 'bag', weightKg: 20 }],
      status: 'delivered',
      commitMode: 'negotiate',
      createdAt: exampleAt(-6 * 24 * 60, opened),
      openProposals: 0,
      agreedPrice: price,
      currency,
      pickedUpAt: exampleAt(-3 * 24 * 60, opened),
      deliveredAt: exampleAt(-2 * 24 * 60, opened),
      receiverName: t('business.practice.world.receiver'),
      carrier: driver(),
      canCancel: false,
      canRate: false,
      canClaim: true,
      claimant: 'sender',
      noteId: NOTE_ID,
      instructionsMode: 'none',
      labelsOpen: false,
    },
    {
      freightId: REFUSED,
      code: REFUSED_CODE,
      description: t('business.practice.world.goodsRefused'),
      pickupLabel: t('business.practice.world.from'),
      destLabel: t('business.practice.world.to'),
      weightKg: 160,
      packages: 4,
      packageLines: [{ count: 4, kind: 'crate', weightKg: 40 }],
      status: 'refused',
      commitMode: 'negotiate',
      createdAt: exampleAt(-5 * 24 * 60, opened),
      openProposals: 0,
      agreedPrice: price,
      currency,
      pickedUpAt: exampleAt(-2 * 24 * 60, opened),
      carrier: driver(),
      canCancel: false,
      canRate: false,
      refusal: { at: exampleAt(-90, opened), note: t('business.practice.world.refusedWhy'), decideBy: exampleAt(48 * 60 - 90, opened) },
      canDecideRefusal: true,
      instructionsMode: 'none',
      labelsOpen: false,
    },
  ];
  const find = (id: string): PostedLoad | undefined => loads.find((l) => l.freightId === id);

  /** A consignment note, drawn: says it is an example, and what it would hold. */
  const noteSvg = (row: PostedLoad): string =>
    examplePicture([t('business.practice.world.noteTitle'), row.code, row.description, t('business.practice.world.noteFrom', { place: row.pickupLabel ?? '' }), t('business.practice.world.noteTo', { place: row.destLabel }), t('business.practice.world.noteNot')], t('business.practice.world.noteTitle'), { width: 420, height: 260 });
  const paperSvg = (): string => examplePicture([t('business.practice.world.paper'), t('business.practice.world.paperNot')], t('business.practice.world.paper'), { width: 420, height: 160 });

  /** A load the business posted, as the server lists it, from the request the Post-a-load parts sent. */
  const posted = (b: Record<string, unknown>): PostedLoad => {
    const n = nextLoad++;
    const lines = Array.isArray(b.packageLines) ? (b.packageLines as NonNullable<PostedLoad['packageLines']>) : undefined;
    const text = typeof b.instructions === 'string' && b.instructions.trim() ? b.instructions.trim() : undefined;
    const contactName = typeof b.contactName === 'string' && b.contactName.trim() ? b.contactName.trim() : undefined;
    const contactPhone = typeof b.contactPhone === 'string' && b.contactPhone.trim() ? b.contactPhone.trim() : undefined;
    const deliveryWindow = typeof b.deliveryWindow === 'string' && b.deliveryWindow.trim() ? b.deliveryWindow.trim() : undefined;
    return {
      freightId: `frt_practice_${n}`,
      code: `FRT-TRY${n}`,
      description: String(b.description ?? '').trim(),
      pickupLabel: String(b.pickupLabel ?? ''),
      destLabel: String(b.destLabel ?? ''),
      weightKg: Number(b.weightKg),
      ...(lines ? { packageLines: lines, packages: lines.reduce((sum, l) => sum + l.count, 0) } : {}),
      status: 'available',
      commitMode: b.commitMode === 'instant' ? 'instant' : 'negotiate',
      createdAt: exampleAt(0),
      openProposals: 0,
      currency,
      canCancel: true,
      canRate: false,
      labelsOpen: true,
      instructionsMode: 'edit',
      ...(text || contactName || contactPhone || deliveryWindow ? { instructions: { text, contactName, contactPhone, deliveryWindow, at: exampleAt(0) } } : {}),
    };
  };

  return (call: PracticeCall): PracticeAnswer | null => {
    const { method } = call;
    const path = decodeURIComponent(call.path);
    const body = (call.body ?? {}) as Record<string, unknown>;

    // The live view is not opened in a round: nothing would come down it.
    if (path === '/v1/sbg/live') return refuse(403, 'FORBIDDEN', '');

    if (method === 'GET') {
      if (path === '/v1/sbg/business/me') return { data: business() };
      if (path === '/v1/sbg/business/mine') return { data: { items: [{ memberId: 'mem_practice', entityId: PRACTICE_BUSINESS_ID, name: t('business.practice.world.business'), country, role: 'owner', state: 'joined', invitedBy: '', checked: 'verified' }] } };
      if (path === '/v1/sbg/business/me/members') return { data: { items: [business().you] } };
      if (path === '/v1/sbg/business/me/contracts' || path === '/v1/sbg/business/me/clients') return { data: { items: [] } };
      if (path === `/v1/sbg/entities/${PRACTICE_BUSINESS_ID}/record`) return { data: { documents: [] } };
      if (path === `/v1/sbg/entities/${PRACTICE_BUSINESS_ID}/sites`) {
        const kind = call.query.get('kind');
        return { data: { sites: sites.filter((s) => !kind || s.kind === kind) } };
      }
      if (path === '/v1/sbg/country-catalogue') return { data: { items: COUNTRIES.map((code) => ({ code, name: countryName(code) })) } };
      if (path === '/v1/sbg/national-rules/asked') return { data: { fiscalCodes: [], noBsn: [], criminalRecord: [] } };
      // The address search: an example place of the country, never the phone's position.
      if (path === '/v1/sbg/geocode') return { data: { location: spot(2, 1), confidence: 'approx', matched: t('business.practice.world.town') } };
      if (path === '/v1/sbg/notifications/inbox') return { data: { items: [], unread: 0, total: 0 } };
      if (path === '/v1/sbg/dispatch/posted') return { data: { items: loads, older: 0 } };

      const note = /^\/v1\/sbg\/consignment-notes\/([^/]+)(\/links)?$/.exec(path);
      if (note) {
        if (note[1] !== NOTE_ID) return refuse(404, 'NOT_FOUND', t('business.practice.world.noLoad'));
        if (note[2]) return { data: { items: [] } };
        const row = find(DELIVERED)!;
        return {
          data: {
            docId: NOTE_ID,
            number: 'CMR-TRY-0001',
            path: 'board',
            freightId: DELIVERED,
            senderName: t('business.practice.world.business'),
            carrierName: t('business.practice.world.driver'),
            plate: 'EX 123',
            from: row.pickupLabel,
            to: row.destLabel,
            nature: row.description,
            grossKg: row.weightKg,
            status: 'delivered',
            country,
            takenOverAt: row.pickedUpAt,
            deliveredAt: row.deliveredAt,
            mediaRefs: [],
            versions: [
              { seq: 1, stage: 'taken_over', event: 'taken_over', at: row.pickedUpAt, sha256: '0'.repeat(64) },
              { seq: 2, stage: 'delivered', event: 'delivered', at: row.deliveredAt, sha256: '1'.repeat(64) },
            ],
            retention: { documentDays: 365, evidenceDays: 90, proof: 'permanent' },
            firstAt: row.pickedUpAt,
            lastAt: row.deliveredAt,
          },
        };
      }

      const part = /^\/v1\/sbg\/dispatch\/freight\/([^/]+)\/(.+)$/.exec(path);
      if (part) {
        const row = find(part[1]);
        if (!row) return refuse(404, 'NOT_FOUND', t('business.practice.world.noLoad'));
        const sub = part[2];
        // A page the server draws (the note, the labels, the packing list): here a drawing that says it is an example.
        if (sub === 'consignment-note.html') return { raw: { type: 'image/svg+xml', body: noteSvg(row) } };
        if (sub.endsWith('.html')) return { raw: { type: 'image/svg+xml', body: paperSvg() } };
        // A file for a label printer is made on a real load only.
        if (sub.endsWith('.zpl')) return refuse(409, 'INVALID_STATE', t('learn.practice.notPart'));
        if (sub === 'proposals') return { data: { items: [] } };
        if (sub === 'quote') return { data: { quote: null } };
        if (sub === 'seals') return { data: { freightId: row.freightId, seals: seals.get(row.freightId) ?? [], editable: row.status === 'available' } };
        if (sub === 'package-labels') return { data: { freightId: row.freightId, labels: row.packages ?? 1, packages: row.packages, codes: [] } };
        if (sub === 'commercial-invoice') return { data: { freightId: row.freightId, crossesBorder: false, earlier: [], collectable: true, mayWrite: true } };
        if (sub === 'border-manifest') return { data: { required: false, complete: true, missing: [], versions: 0 } };
        if (sub === 'clearing') return { data: { freightId: row.freightId, crosses: false, agents: [], sides: [], mayAppoint: false } };
      }
      return null;
    }

    if (method === 'POST' || method === 'PATCH' || method === 'DELETE') {
      // A photograph: its id is one the round made up; the picture itself never leaves the phone.
      if (path === '/v1/sbg/media') return { status: 201, data: { mediaId: `practice-photo-${nextPhoto++}` } };

      if (path === `/v1/sbg/entities/${PRACTICE_BUSINESS_ID}/sites` && method === 'POST') {
        const name = String(body.name ?? '').trim();
        const location = body.location as { lat: number; lng: number } | undefined;
        const address = typeof body.address === 'string' ? body.address.trim() : '';
        if (!name || (!location && !address)) return refuse(400, 'VALIDATION', t('business.practice.world.placeNeeded'));
        const site: Site = location ? { siteId: `site_practice_${sites.length + 1}`, kind: 'delivery', name, location, from: 'pin' } : { siteId: `site_practice_${sites.length + 1}`, kind: 'delivery', name, location: spot(sites.length * 2, sites.length), address, from: 'address' };
        sites.push(site);
        return { status: 201, data: site };
      }

      if (path === '/v1/sbg/dispatch/freight' && method === 'POST') {
        if (!String(body.description ?? '').trim() || !(Number(body.weightKg) > 0) || !body.pickupLabel || !body.destLabel) return refuse(400, 'VALIDATION', t('business.practice.world.loadNeeded'));
        const row = posted(body);
        loads.push(row);
        return { status: 201, data: { freightId: row.freightId, code: row.code, status: row.status } };
      }

      const part = /^\/v1\/sbg\/dispatch\/freight\/([^/]+)\/(.+)$/.exec(path);
      if (part) {
        const row = find(part[1]);
        if (!row) return refuse(404, 'NOT_FOUND', t('business.practice.world.noLoad'));
        const sub = part[2];

        if (sub === 'seals' && method === 'POST') {
          if (row.status !== 'available') return refuse(409, 'INVALID_STATE', t('business.practice.world.sealsClosed'));
          const photos = (body.photos ?? {}) as Record<string, unknown>;
          if (!String(body.number ?? '').trim() || !SEAL_CLASSES.includes(String(body.sealClass))) return refuse(400, 'VALIDATION', t('business.practice.world.sealNeeded'));
          if (!photos.loadedOpen || !photos.closedWithSeal || !photos.sealCloseUp) return refuse(400, 'VALIDATION', t('business.practice.world.photosNeeded'));
          const seal: SealView = {
            sealId: `seal_practice_${nextSeal++}`,
            number: String(body.number).trim(),
            sealClass: body.sealClass as SealView['sealClass'],
            ...(typeof body.maker === 'string' && body.maker.trim() ? { maker: body.maker.trim() } : {}),
            appliedBy: body.appliedBy === 'customs' ? 'customs' : 'sender',
            state: 'on',
            writtenAt: exampleAt(0),
          };
          seals.set(row.freightId, [...(seals.get(row.freightId) ?? []), seal]);
          return { status: 201, data: seal };
        }

        const taken = /^seals\/([^/]+)$/.exec(sub);
        if (taken && method === 'DELETE') {
          const all = seals.get(row.freightId) ?? [];
          if (row.status !== 'available' || !all.some((s) => s.sealId === taken[1])) return refuse(404, 'NOT_FOUND', t('business.practice.world.noSeal'));
          seals.set(row.freightId, all.filter((s) => s.sealId !== taken[1]));
          return { data: { removed: true } };
        }

        if (sub === 'labels' && method === 'POST') {
          if (!row.labelsOpen) return refuse(409, 'INVALID_STATE', t('learn.practice.notPart'));
          const on = body.on !== false;
          row.labelled = on && body.how === 'labels';
          if (on && (body.how === 'labels' || body.how === 'name' || body.how === 'own')) row.marking = body.how;
          else delete row.marking;
          return { data: { freightId: row.freightId, on } };
        }

        if (sub === 'instructions' && method === 'PATCH') {
          const text = typeof body.text === 'string' && body.text.trim() ? body.text.trim() : undefined;
          if (row.instructionsMode === 'edit') {
            const pick = (k: string) => (typeof body[k] === 'string' && (body[k] as string).trim() ? (body[k] as string).trim() : undefined);
            row.instructions = { text, contactName: pick('contactName'), contactPhone: pick('contactPhone'), deliveryWindow: pick('deliveryWindow'), at: exampleAt(0) };
            return { data: row.instructions };
          }
          if (row.instructionsMode === 'amend') {
            if (!text || text.length < 2) return refuse(400, 'VALIDATION', t('business.practice.world.noteNeeded'));
            row.instructions = { ...(row.instructions ?? {}), amendments: [...(row.instructions?.amendments ?? []), { text, at: exampleAt(0) }] };
            return { data: row.instructions };
          }
          return refuse(409, 'INVALID_STATE', t('learn.practice.notPart'));
        }

        if (sub === 'refusal' && method === 'POST') {
          const r = row.refusal;
          if (!r) return refuse(409, 'INVALID_STATE', t('learn.practice.notPart'));
          if (r.decision) return refuse(409, 'INVALID_STATE', t('business.practice.world.decided'));
          const choice = String(body.choice ?? '');
          if (!CHOICES.includes(choice)) return refuse(400, 'VALIDATION', t('learn.practice.notPart'));
          if (choice === 'elsewhere' && (!String(body.destLabel ?? '').trim() || !body.destLocation)) return refuse(400, 'VALIDATION', t('business.practice.world.placeNeeded'));
          const place = choice === 'back' ? (row.pickupLabel ?? '') : choice === 'elsewhere' ? String(body.destLabel).trim() : undefined;
          let returnLeg: { freightId: string; code: string } | undefined;
          // Back or elsewhere: the driver who has the goods carries them on as a load of its own, at the sender's cost.
          if (choice !== 'give_up') {
            const n = nextLoad++;
            returnLeg = { freightId: `frt_practice_${n}`, code: `FRT-TRY${n}` };
            loads.push({
              ...returnLeg,
              description: row.description,
              pickupLabel: row.destLabel,
              destLabel: place ?? '',
              weightKg: row.weightKg,
              ...(row.packageLines ? { packageLines: row.packageLines, packages: row.packages } : {}),
              status: 'claimed',
              commitMode: 'instant',
              createdAt: exampleAt(0),
              openProposals: 0,
              currency,
              carrier: driver(),
              returnOf: { freightId: row.freightId, code: row.code },
              canCancel: false,
              canRate: false,
              instructionsMode: 'none',
              labelsOpen: false,
            });
          }
          row.refusal = { ...r, decision: { choice: choice as 'back' | 'elsewhere' | 'give_up', at: exampleAt(0), ...(place ? { destLabel: place } : {}), ...(returnLeg ? { returnLeg } : {}) } };
          row.canDecideRefusal = false;
          return { status: 201, data: row.refusal };
        }

        if (sub === 'claim' && method === 'POST') {
          if (row.status !== 'delivered' || row.claim || !row.canClaim) return refuse(409, 'INVALID_STATE', t('business.practice.world.claimed'));
          const description = String(body.description ?? '').trim();
          if (!CLAIM_KINDS.includes(String(body.kind)) || description.length < 3) return refuse(400, 'VALIDATION', t('business.practice.world.claimNeeded'));
          row.claim = { state: 'open', kind: body.kind as NonNullable<PostedLoad['claim']>['kind'], description, raisedAt: exampleAt(0) };
          row.canClaim = false;
          return { status: 201, data: row.claim };
        }
      }
    }
    // Anything else of the app is not part of this round: a read is answered with nothing, a write is refused in words.
    return null;
  };
}

/** The Business app's lessons, by name. */
export function businessLesson(_lesson: string, asked: URLSearchParams): PracticeLesson {
  return { answer: businessWorld(asked), notPart: () => t('learn.practice.notPart') };
}
