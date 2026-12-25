import { describe, expect, it } from 'vitest';
import { t } from '../../../shared/i18n';
import type { PracticeAnswer, PracticeCall } from '../../../shared/learn/practice-boot';
import { stepAfter } from '../../../shared/learn/PracticeCoach';
import '../english';
import { PRACTICE_BUSINESS_ID } from './boot';
import { loadsSteps } from './coach';
import { DELIVERED, DELIVERED_CODE, NOTE_ID, REFUSED, REFUSED_CODE, SEAL_NUMBER, SITE_FROM, SITE_OTHER, SITE_TO, businessWorld, examplePrice } from './world';

/*
 * 2026-12-25 — THE EXAMPLE BUSINESS OF THE BUSINESS APP'S PRACTICE ROUND: what it answers the real app, in the shapes the server's own
 * answers have. (./practice-runs.test.ts runs the app itself against it.)
 */

const call = (method: string, path: string, body?: unknown, query = ''): PracticeCall => ({ method, path, query: new URLSearchParams(query), body });
const data = <T>(a: PracticeAnswer | null | undefined): T => (a as { data: T }).data;
const FREIGHT = '/v1/sbg/dispatch/freight';
const SITES = `/v1/sbg/entities/${PRACTICE_BUSINESS_ID}/sites`;
type Row = Record<string, unknown> & { freightId: string; code: string };
const list = (world: ReturnType<typeof businessWorld>) => data<{ items: Row[] }>(world(call('GET', '/v1/sbg/dispatch/posted'))).items;

/** What the Post-a-load parts send: two of the business's own places, and what it is. */
const body = (over: Record<string, unknown> = {}) => ({
  description: 'Example paint, five tins',
  pickupLabel: t('business.practice.world.from'),
  pickupLocation: { lat: -1.2, lng: 36.8 },
  destLabel: t('business.practice.world.to'),
  destLocation: { lat: -1.3, lng: 36.9 },
  weightKg: 100,
  packageLines: [{ count: 5, kind: 'box', weightKg: 20 }],
  commitMode: 'negotiate',
  ...over,
});
const photos = { loadedOpen: 'practice-photo-1', closedWithSeal: 'practice-photo-2', sealCloseUp: 'practice-photo-3' };

describe('the example business', () => {
  it('is a checked shipper in the country and money of whoever practises, Kenya’s where the address says neither, its reader the owner', () => {
    const world = businessWorld(new URLSearchParams('country=ET&currency=ETB'));
    expect(data(world(call('GET', '/v1/sbg/business/me')))).toMatchObject({
      entityId: PRACTICE_BUSINESS_ID,
      name: t('business.practice.world.business'),
      country: 'ET',
      activities: ['shipper'],
      check: { state: 'verified', missing: [] },
      you: { role: 'owner', state: 'joined', you: true, name: t('business.practice.world.owner') },
    });
    const items = list(world);
    expect(items.every((l) => l.currency === 'ETB' && l.agreedPrice === examplePrice('ETB'))).toBe(true);
    const plain = businessWorld(new URLSearchParams(''));
    expect(data<Record<string, unknown>>(plain(call('GET', '/v1/sbg/business/me')))).toMatchObject({ country: 'KE' });
    expect(list(plain)[0]).toMatchObject({ currency: 'KES', agreedPrice: examplePrice('KES') });
    // Nothing comes down the live view in a round; an unknown read is answered with nothing, an unknown act is the round's to refuse.
    expect(world(call('GET', '/v1/sbg/live'))?.refuse?.status).toBe(403);
    expect(world(call('GET', '/v1/sbg/business/me/anything'))).toBeNull();
    expect(world(call('POST', '/v1/sbg/business/me/check', {}))).toBeNull();
    expect(world(call('POST', `${FREIGHT}/${DELIVERED}/cancel`, { reason: 'x' }))).toBeNull();
  });

  it('has two loads: one delivered, with its note kept, and one refused at the door, waiting for the sender’s answer', () => {
    const world = businessWorld(new URLSearchParams('country=KE&currency=KES'));
    const [a, b] = list(world);
    const delivered = [a, b].find((l) => l.freightId === DELIVERED)!;
    const refused = [a, b].find((l) => l.freightId === REFUSED)!;
    expect(delivered).toMatchObject({ code: DELIVERED_CODE, status: 'delivered', noteId: NOTE_ID, canClaim: true, receiverName: t('business.practice.world.receiver') });
    expect(refused).toMatchObject({ code: REFUSED_CODE, status: 'refused', canDecideRefusal: true, refusal: { note: t('business.practice.world.refusedWhy') } });
    // The refusal has 48 hours: by when the sender says where the goods go.
    const at = Date.parse((refused.refusal as { at: string }).at);
    expect(Date.parse((refused.refusal as { decideBy: string }).decideBy) - at).toBe(48 * 3600_000);
    // The delivered load's note as the archive keeps it, and its links (none yet).
    expect(data(world(call('GET', `/v1/sbg/consignment-notes/${NOTE_ID}`)))).toMatchObject({ docId: NOTE_ID, freightId: DELIVERED, status: 'delivered' });
    expect(data(world(call('GET', `/v1/sbg/consignment-notes/${NOTE_ID}/links`)))).toEqual({ items: [] });
    expect(world(call('GET', '/v1/sbg/consignment-notes/note_real'))?.refuse?.status).toBe(404);
  });

  it('draws the consignment note as a picture that says it is an example, and nothing in it runs', () => {
    const world = businessWorld(new URLSearchParams(''));
    const note = world(call('GET', `${FREIGHT}/${DELIVERED}/consignment-note.html`));
    expect(note?.raw?.type).toBe('image/svg+xml');
    expect(note?.raw?.body).toContain(t('business.practice.world.noteNot'));
    expect(note?.raw?.body).toContain(DELIVERED_CODE);
    expect(note?.raw?.body).not.toMatch(/<script|href=|on[a-z]+=|<image|<foreignObject/i);
    // Another page the screens may open (the labels, the packing list) is drawn as one that is not part of the round.
    expect(world(call('GET', `${FREIGHT}/${DELIVERED}/package-labels.html`))?.raw?.body).toContain(t('business.practice.world.paperNot'));
    expect(world(call('GET', `${FREIGHT}/${DELIVERED}/package-labels.zpl`))?.refuse).toMatchObject({ status: 409, detail: t('learn.practice.notPart') });
    expect(world(call('GET', `${FREIGHT}/frt_real/consignment-note.html`))?.refuse?.status).toBe(404);
  });

  it('answers every read the screens of a load make: no prices, nothing to clear, no seals, no invoice needed', () => {
    const world = businessWorld(new URLSearchParams(''));
    const at = (sub: string) => data<Record<string, unknown>>(world(call('GET', `${FREIGHT}/${DELIVERED}/${sub}`)));
    expect(at('proposals')).toEqual({ items: [] });
    expect(at('quote')).toEqual({ quote: null });
    expect(at('seals')).toMatchObject({ seals: [], editable: false });
    expect(at('package-labels')).toMatchObject({ freightId: DELIVERED, labels: 10, codes: [] });
    expect(at('commercial-invoice')).toMatchObject({ crossesBorder: false, earlier: [], collectable: true });
    expect(at('border-manifest')).toMatchObject({ required: false });
    expect(at('clearing')).toMatchObject({ crosses: false, agents: [] });
    expect(data(world(call('GET', '/v1/sbg/business/me/contracts')))).toEqual({ items: [] });
    expect(data(world(call('GET', '/v1/sbg/business/me/clients')))).toEqual({ items: [] });
    expect(data(world(call('GET', '/v1/sbg/national-rules/asked')))).toMatchObject({ fiscalCodes: [] });
    expect(data<{ items: Array<{ code: string; name: string }> }>(world(call('GET', '/v1/sbg/country-catalogue'))).items.map((c) => c.code)).toContain('KE');
  });
});

describe('posting a load', () => {
  it('lists the business’s saved places, and saves another by a pin or by an address (an example place of its country), never the phone’s', () => {
    const world = businessWorld(new URLSearchParams('country=NL&currency=EUR'));
    const sites = () => data<{ sites: Array<{ siteId: string; name: string; location: { lat: number; lng: number }; from: string; address?: string }> }>(world(call('GET', SITES, undefined, 'kind=delivery'))).sites;
    expect(sites().map((s) => s.siteId)).toEqual([SITE_FROM, SITE_TO, SITE_OTHER]);
    expect(data<{ sites: unknown[] }>(world(call('GET', SITES, undefined, 'kind=port'))).sites).toEqual([]);
    const found = data<{ location: { lat: number; lng: number }; confidence: string; matched: string }>(world(call('GET', '/v1/sbg/geocode', undefined, 'q=Main%20street')));
    // In the Netherlands, not in Nairobi: the example place of the country the address names.
    expect(found.location.lat).toBeGreaterThan(51);
    expect(found.confidence).not.toBe('fallback');
    const pinned = data<{ siteId: string; from: string }>(world(call('POST', SITES, { kind: 'delivery', name: 'Pinned gate', location: { lat: 52.2, lng: 5.3 } })));
    expect(pinned.from).toBe('pin');
    const typed = data<{ siteId: string; from: string; address: string; location: { lat: number } }>(world(call('POST', SITES, { kind: 'delivery', name: 'Typed yard', address: '1 Example Road' })));
    expect(typed).toMatchObject({ from: 'address', address: '1 Example Road' });
    expect(typed.location.lat).toBeGreaterThan(51);
    expect(sites().map((s) => s.name)).toContain('Typed yard');
    expect(world(call('POST', SITES, { kind: 'delivery', name: '   ' }))?.refuse).toMatchObject({ status: 400, code: 'VALIDATION', detail: t('business.practice.world.placeNeeded') });
  });

  it('puts the posted load in the list at once, with the code the server gives, and opens with its seals, labels and instructions open to the sender', () => {
    const world = businessWorld(new URLSearchParams('country=KE&currency=KES'));
    expect(list(world)).toHaveLength(2);
    const sent = world(call('POST', FREIGHT, body({ instructions: 'Knock twice', contactName: 'Example caller' })));
    expect(sent?.status).toBe(201);
    const made = data<{ freightId: string; code: string; status: string }>(sent);
    expect(made.code).toMatch(/^FRT-TRY\d+$/);
    expect(made.status).toBe('available');
    const items = list(world);
    expect(items).toHaveLength(3);
    const row = items.find((l) => l.freightId === made.freightId)!;
    expect(row).toMatchObject({ description: 'Example paint, five tins', status: 'available', openProposals: 0, canCancel: true, labelsOpen: true, instructionsMode: 'edit', packages: 5, currency: 'KES', commitMode: 'negotiate' });
    expect(row.instructions).toMatchObject({ text: 'Knock twice', contactName: 'Example caller' });
    // A second one is another load; a request with nothing to say is refused in words.
    const second = data<{ code: string }>(world(call('POST', FREIGHT, body())));
    expect(second.code).not.toBe(made.code);
    expect(world(call('POST', FREIGHT, body({ description: '  ' })))?.refuse).toMatchObject({ status: 400, detail: t('business.practice.world.loadNeeded') });
    expect(list(world)).toHaveLength(4);
    // Its reads: no prices yet, seals that may be written, a label to choose.
    expect(data(world(call('GET', `${FREIGHT}/${made.freightId}/seals`)))).toMatchObject({ seals: [], editable: true });
    expect(world(call('POST', `${FREIGHT}/${made.freightId}/labels`, { on: true, how: 'labels' }))?.data).toMatchObject({ on: true });
    expect(list(world).find((l) => l.freightId === made.freightId)).toMatchObject({ labelled: true, marking: 'labels' });
  });
});

describe('a seal, and what the driver is told', () => {
  const posted = (world: ReturnType<typeof businessWorld>) => data<{ freightId: string }>(world(call('POST', FREIGHT, body()))).freightId;

  it('writes a seal on a load not yet taken over, with its three photographs, and takes it off again; refused without them, and on a load already moving', () => {
    const world = businessWorld(new URLSearchParams(''));
    const id = posted(world);
    const seal = { number: SEAL_NUMBER, sealClass: 'S', maker: 'Example maker', appliedBy: 'sender', photos };
    expect(world(call('POST', `${FREIGHT}/${id}/seals`, { ...seal, photos: { ...photos, sealCloseUp: '' } }))?.refuse).toMatchObject({ status: 400, detail: t('business.practice.world.photosNeeded') });
    expect(world(call('POST', `${FREIGHT}/${id}/seals`, { ...seal, number: ' ' }))?.refuse).toMatchObject({ status: 400, detail: t('business.practice.world.sealNeeded') });
    const written = world(call('POST', `${FREIGHT}/${id}/seals`, seal));
    expect(written?.status).toBe(201);
    const view = data<{ sealId: string; number: string; state: string; sealClass: string }>(written);
    expect(view).toMatchObject({ number: SEAL_NUMBER, state: 'on', sealClass: 'S' });
    expect(data<{ seals: unknown[] }>(world(call('GET', `${FREIGHT}/${id}/seals`))).seals).toEqual([expect.objectContaining({ sealId: view.sealId })]);
    expect(world(call('DELETE', `${FREIGHT}/${id}/seals/${view.sealId}`))?.data).toEqual({ removed: true });
    expect(data<{ seals: unknown[] }>(world(call('GET', `${FREIGHT}/${id}/seals`))).seals).toEqual([]);
    expect(world(call('DELETE', `${FREIGHT}/${id}/seals/${view.sealId}`))?.refuse?.status).toBe(404);
    // The refused load has been taken over long ago: its seals are not the sender’s to write.
    expect(world(call('POST', `${FREIGHT}/${REFUSED}/seals`, seal))?.refuse).toMatchObject({ status: 409, detail: t('business.practice.world.sealsClosed') });
    expect(world(call('POST', `${FREIGHT}/frt_real/seals`, seal))?.refuse?.status).toBe(404);
  });

  it('keeps what the sender tells the driver on the load it was changed on, and only there', () => {
    const world = businessWorld(new URLSearchParams(''));
    const id = posted(world);
    const changed = world(call('PATCH', `${FREIGHT}/${id}/instructions`, { text: 'Ring at the gate', contactName: 'Example caller', contactPhone: '', deliveryWindow: '8 to 10' }));
    expect(changed?.data).toMatchObject({ text: 'Ring at the gate', contactName: 'Example caller', deliveryWindow: '8 to 10' });
    const row = list(world).find((l) => l.freightId === id)!;
    expect(row.instructions).toMatchObject({ text: 'Ring at the gate' });
    expect((row.instructions as Record<string, unknown>).contactPhone).toBeUndefined();
    // A load that is over takes no instructions.
    expect(world(call('PATCH', `${FREIGHT}/${DELIVERED}/instructions`, { text: 'Too late' }))?.refuse?.status).toBe(409);
    expect(list(world).find((l) => l.freightId === DELIVERED)!.instructions).toBeUndefined();
  });
});

describe('goods refused at the door, and a problem with goods delivered', () => {
  it('keeps the sender’s answer: back, or to another place (the driver carries them on as a load of its own), or given up; answered once', () => {
    for (const choice of ['back', 'elsewhere', 'give_up'] as const) {
      const world = businessWorld(new URLSearchParams(''));
      const answer = world(call('POST', `${FREIGHT}/${REFUSED}/refusal`, choice === 'elsewhere' ? { choice, destLabel: 'Example depot', destLocation: { lat: -1.2, lng: 36.8 } } : { choice }));
      expect(answer?.status).toBe(201);
      const row = list(world).find((l) => l.freightId === REFUSED)!;
      expect(row).toMatchObject({ status: 'refused', canDecideRefusal: false, refusal: { decision: { choice } } });
      const leg = list(world).find((l) => (l.returnOf as { freightId?: string } | undefined)?.freightId === REFUSED);
      if (choice === 'give_up') expect(leg).toBeUndefined();
      else {
        expect(leg).toMatchObject({ status: 'claimed', returnOf: { code: REFUSED_CODE }, carrier: { driverName: t('business.practice.world.driver') } });
        const decision = (row.refusal as { decision: { returnLeg: { freightId: string; code: string }; destLabel: string } }).decision;
        expect(decision.returnLeg).toEqual({ freightId: leg!.freightId, code: leg!.code });
        expect(decision.destLabel).toBe(choice === 'back' ? t('business.practice.world.from') : 'Example depot');
      }
      expect(world(call('POST', `${FREIGHT}/${REFUSED}/refusal`, { choice: 'back' }))?.refuse).toMatchObject({ status: 409, detail: t('business.practice.world.decided') });
    }
    const world = businessWorld(new URLSearchParams(''));
    expect(world(call('POST', `${FREIGHT}/${REFUSED}/refusal`, { choice: 'elsewhere' }))?.refuse?.status).toBe(400);
    expect(world(call('POST', `${FREIGHT}/${REFUSED}/refusal`, { choice: 'sell' }))?.refuse?.status).toBe(400);
    // A load that was not refused has nothing to answer.
    expect(world(call('POST', `${FREIGHT}/${DELIVERED}/refusal`, { choice: 'back' }))?.refuse?.status).toBe(409);
  });

  it('takes a claim on the delivered load, once, with what was found said in a few words', () => {
    const world = businessWorld(new URLSearchParams(''));
    expect(world(call('POST', `${FREIGHT}/${DELIVERED}/claim`, { kind: 'damaged', description: 'a' }))?.refuse).toMatchObject({ status: 400, detail: t('business.practice.world.claimNeeded') });
    expect(world(call('POST', `${FREIGHT}/${DELIVERED}/claim`, { kind: 'lost', description: 'Two sacks torn' }))?.refuse?.status).toBe(400);
    const sent = world(call('POST', `${FREIGHT}/${DELIVERED}/claim`, { kind: 'damaged', description: 'Two sacks torn' }));
    expect(sent?.status).toBe(201);
    expect(list(world).find((l) => l.freightId === DELIVERED)).toMatchObject({ canClaim: false, claim: { state: 'open', kind: 'damaged', description: 'Two sacks torn' } });
    expect(world(call('POST', `${FREIGHT}/${DELIVERED}/claim`, { kind: 'short', description: 'Another one' }))?.refuse).toMatchObject({ status: 409, detail: t('business.practice.world.claimed') });
    // Only a load that was delivered has one.
    expect(world(call('POST', `${FREIGHT}/${REFUSED}/claim`, { kind: 'damaged', description: 'Two sacks torn' }))?.refuse?.status).toBe(409);
  });

  it('takes a photograph by an id of its own each time, and none of it is kept', () => {
    const world = businessWorld(new URLSearchParams(''));
    const one = data<{ mediaId: string }>(world(call('POST', '/v1/sbg/media', { kind: 'seal', dataUrl: 'data:image/png;base64,AA==' })));
    const two = data<{ mediaId: string }>(world(call('POST', '/v1/sbg/media', { kind: 'seal', dataUrl: 'data:image/png;base64,AA==' })));
    expect(one.mediaId).not.toBe(two.mediaId);
  });
});

describe('the steps of the round', () => {
  it('pass by themselves only once the app asked what each is about; reading is the reader’s tap', () => {
    const steps = loadsSteps();
    expect(steps.map((s) => s.id)).toEqual(['open', 'post', 'note', 'seal', 'instructions', 'refused', 'after', 'claim']);
    expect(steps.filter((s) => !s.done).map((s) => s.id)).toEqual(['after']);
    const asked = [call('GET', '/v1/sbg/dispatch/posted')];
    expect(stepAfter(steps, 0, asked)).toBe(1);
    // The note of the load posted in the round is not the delivered load’s note.
    const own = [...asked, call('POST', FREIGHT, body()), call('GET', `${FREIGHT}/frt_practice_3/consignment-note.html`)];
    expect(stepAfter(steps, 0, own)).toBe(2);
    expect(stepAfter(steps, 2, [...own, call('GET', `${FREIGHT}/${DELIVERED}/consignment-note.html`)])).toBe(3);
    // A seal, the instructions, and the answer to the refused goods, each on a load of its own.
    const seal = call('POST', `${FREIGHT}/frt_practice_3/seals`, {});
    const instr = call('PATCH', `${FREIGHT}/frt_practice_3/instructions`, {});
    expect(stepAfter(steps, 3, [seal])).toBe(4);
    expect(stepAfter(steps, 4, [seal, instr])).toBe(5);
    expect(stepAfter(steps, 5, [seal, instr, call('POST', `${FREIGHT}/frt_practice_3/refusal`, {})])).toBe(5);
    expect(stepAfter(steps, 5, [seal, instr, call('POST', `${FREIGHT}/${REFUSED}/refusal`, { choice: 'back' })])).toBe(6);
    // Reading waits at its step; the claim is on the delivered load only.
    expect(stepAfter(steps, 7, [call('POST', `${FREIGHT}/${REFUSED}/claim`, {})])).toBe(7);
    expect(stepAfter(steps, 7, [call('POST', `${FREIGHT}/${DELIVERED}/claim`, {})])).toBe(8);
    // Every step says something in the reader’s words, with every name of a button filled in.
    for (const s of steps) {
      const said = s.say(t);
      expect(said).not.toMatch(/^business\.practice\./);
      expect(said).not.toMatch(/\{\w+\}/);
    }
  });
});
