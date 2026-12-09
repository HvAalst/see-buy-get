import type { Test } from 'supertest';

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
  const { openingHours, shelf, location, ...rest } = form as { openingHours?: unknown; shelf?: unknown; location?: unknown; [k: string]: unknown };
  const address = rest.physicalAddress ? {} : { physicalAddress: String(rest.landmark || rest.shopName || 'by the market') };
  const reg = await ask().post('/v1/sbg/agents').set(staff).send({ ...rest, ...address });
  if (reg.status !== 201) throw new Error(`staff could not put the shop on the network: ${reg.status} ${JSON.stringify(reg.body)}`);
  const did = reg.body.did as string;
  const minted = await ask().post('/v1/auth/token').send({ role: 'agent', did });
  const shop = { Authorization: `Bearer ${minted.body.access_token}` };
  const own = async (path: string, body: unknown) => {
    const r = await ask().post(`/v1/sbg/agents/${encodeURIComponent(did)}/${path}`).set(shop).send(body as object);
    if (r.status !== 201) throw new Error(`the shop could not set its ${path}: ${r.status} ${JSON.stringify(r.body)}`);
  };
  if (location) await own('location', location);
  if (openingHours) await own('hours', { openingHours });
  if (shelf) await own('shelf', shelf);
  return { status: 201, body: { ...reg.body, ...(location ? { location } : {}), ...(openingHours ? { openingHours } : {}), ...(shelf ? { shelf } : {}) } };
}
