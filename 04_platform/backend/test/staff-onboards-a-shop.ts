import type { Test } from 'supertest';
import { GAZETTEER, nearestPlace } from '../src/modules/pudo/geo-gazetteer';

/**
 * 2026-12-09 — STAFF PUT A SHOP ON THE NETWORK; THE SHOP SETS ITS OWN HOURS, SHELF AND MAP PIN (the owner, S5: SeeBuyGet staff do
 * not act for a company). POST /v1/sbg/agents refuses all three from staff (SbgController.register), so a suite that onboards a
 * shop hands the whole form here: staff send the rest, with an address where no pin may be sent, and the shop — signed in as
 * itself — drops its pin, sets its hours and shapes its shelf, as it does in the Shop app. Answers as the registration did, with
 * what the shop set, so a suite reads `.body.did` (and the rest) as before. Refused anywhere, it throws with what was said.
 */
export async function staffOnboardsShop(
  ask: () => { post(url: string): Test },
  staff: Record<string, string>,
  form: Record<string, unknown>,
): Promise<{ status: number; body: Record<string, any> }> {
  const { openingHours, shelf, location, ...rest } = form as { openingHours?: unknown; shelf?: unknown; location?: { lat: number; lng: number }; [k: string]: unknown };
  // 2026-12-09 (w2-shop) — an address that finds no place is refused at the door (never a stand-in position): where the form has
  // none, staff type the town nearest the pin the shop then drops, in the shop's country — or that country's first known town.
  const country = String(rest.country || 'KE').toUpperCase();
  const town = (location ? nearestPlace(location, 20_000, country)?.name : undefined) ?? GAZETTEER.find((p) => p.country === country)?.name ?? 'Nairobi';
  const address = rest.physicalAddress ? {} : { physicalAddress: town };
  const reg = await ask().post('/v1/sbg/agents').set(staff).send({ ...rest, ...address });
  if (reg.status !== 201) throw new Error(`staff could not put the shop on the network: ${reg.status} ${JSON.stringify(reg.body)}`);
  const did = reg.body.did as string;
  const minted = await ask().post('/v1/auth/token').send({ role: 'agent', did });
  const shop = { Authorization: `Bearer ${minted.body.access_token}` };
  const own = async (path: string, body: unknown) => {
    const r = await ask().post(`/v1/sbg/agents/${encodeURIComponent(did)}/${path}`).set(shop).send(body as object);
    if (r.status !== 201) throw new Error(`the shop could not set its ${path}: ${r.status} ${JSON.stringify(r.body)}`);
  };
  // 2026-12-09 (w2-shop) — a shop is approved only on its own pin (AgentService.decideKyc): a form with none has the shop confirm the
  // place its address found, as it would by pressing "This is my shop" on its map — so every suite's shop can be approved as before.
  await own('location', location ?? reg.body.location);
  if (openingHours) await own('hours', { openingHours });
  if (shelf) await own('shelf', shelf);
  // 2026-12-23 — what its invoices must carry comes before its papers where its country asks it (self-billing.service.ts needed): the shop
  // answers as its app asks it, here with the address it stands at and no VAT number.
  const details = `/v1/sbg/self-billing/shop/${encodeURIComponent(did)}`;
  const view = await (ask() as unknown as { get(url: string): Test }).get(details).set(shop);
  if (view.body?.details?.needed) {
    const r = await ask().post(`${details}/details`).set(shop).send({ vatNumber: '' });
    if (r.status !== 201 || r.body.needed) throw new Error(`the shop could not give its invoice details: ${r.status} ${JSON.stringify(r.body)}`);
  }
  return { status: 201, body: { ...reg.body, location: location ?? reg.body.location, locatedBy: 'pin', ...(openingHours ? { openingHours } : {}), ...(shelf ? { shelf } : {}) } };
}
