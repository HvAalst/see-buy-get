/**
 * 2026-12-29 — EMAIL TO A COUNTRY'S OWN ADDRESS, HANDED TO OUR SERVER (support@ethiopia.seebuyget.com; the README beside this says how
 * it is put in place). It runs at Cloudflare, which receives the email of our domain. It reads nothing and keeps nothing: the email goes
 * on as the bytes it arrived in, with who it is for and who sent it, signed with a key that only this program and our server know.
 *
 * WHAT HAPPENS WHEN IT DOES NOT WORK. For an address nobody answers, or an email over 10 MB, the sender is told so by their own mail
 * program. When our server is not there, or does not take it, this fails on purpose: Cloudflare then tells the sender's mail server to
 * try again later, and mail servers do that for days. So an update of our server loses no email.
 *
 * No packages: what runs here is what stands here.
 */

/** As our server has it (backend/src/foundation/mail/mail-incoming.ts, INCOMING_MOST_BYTES). */
const MOST_BYTES = 10_000_000;

export default {
  /**
   * @param {{ from: string, to: string, raw: ReadableStream, rawSize: number, setReject(reason: string): void }} message
   * @param {{ SBG_URL: string, MAIL_INCOMING_KEY: string }} env
   */
  async email(message, env) {
    if (!env.SBG_URL || !env.MAIL_INCOMING_KEY) throw new Error('SBG_URL and MAIL_INCOMING_KEY are not both set');
    if (message.rawSize > MOST_BYTES) {
      message.setReject('This email is larger than 10 MB. Please send it again without the attachments.');
      return;
    }
    const raw = await new Response(message.raw).arrayBuffer();
    const answer = await handIn(raw, message.to, message.from, env);
    if (answer.ok === false && answer.refuse === 'nobody') message.setReject('There is no such address at SeeBuyGet.');
  },
};

/** Hand it in. Anything but a clear answer is an error: the sender's server tries again. */
export async function handIn(raw, to, from, env, now = Date.now()) {
  const res = await fetch(`${env.SBG_URL.replace(/\/+$/, '')}/v1/mail/incoming`, {
    method: 'POST',
    // A redirect would turn this into a question without the email in it.
    redirect: 'manual',
    headers: { 'content-type': 'message/rfc822', ...(await signed(raw, to, from, env.MAIL_INCOMING_KEY, now)) },
    body: raw,
  });
  if (res.status !== 200) throw new Error(`Our server did not take the email: ${res.status}`);
  return res.json();
}

/** What stands beside the email, and the signature over all of it. The addresses are written so that every letter of them fits in a header. */
export async function signed(raw, to, from, key, now = Date.now()) {
  const [at, forWhom, byWhom] = [String(now), encodeURIComponent(to), encodeURIComponent(from)];
  const head = new TextEncoder().encode(`${at}\n${forWhom}\n${byWhom}\n`);
  const all = new Uint8Array(head.length + raw.byteLength);
  all.set(head);
  all.set(new Uint8Array(raw), head.length);
  const secret = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sign = new Uint8Array(await crypto.subtle.sign('HMAC', secret, all));
  return { 'x-sbg-mail-at': at, 'x-sbg-mail-to': forWhom, 'x-sbg-mail-from': byWhom, 'x-sbg-mail-sign': [...sign].map((b) => b.toString(16).padStart(2, '0')).join('') };
}
