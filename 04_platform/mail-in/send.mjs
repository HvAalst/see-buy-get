/**
 * ON A LAPTOP, IN THE PLACE OF CLOUDFLARE: hand an email to the server that runs here, as the real program does (worker.js), so that the
 * email of a country can be tried without a domain. It needs no key: the sandbox has one of its own.
 *
 *   node send.mjs --to support@ethiopia.seebuyget.example --from selam@example.com --name "Selam Bekele" --subject "Where is my parcel?" --text "It should have come on Monday."
 *
 * --subject takes the whole subject of an email of ours, to answer it. --unconfirmed sends it as somebody whose domain says nothing.
 * --url is the server, http://localhost:3000 if not given. --raw <file> hands in an email saved from a mail program.
 */
import { readFileSync } from 'node:fs';
import { handIn } from './worker.js';

const given = {};
for (let i = 2; i < process.argv.length; i += 1) {
  const name = process.argv[i].replace(/^--/, '');
  if (name === 'unconfirmed' || name === 'automatic') given[name] = true;
  else given[name] = process.argv[(i += 1)];
}
if (!given.to || !given.from) {
  console.error('Say --to and --from. The top of this file has an example.');
  process.exit(1);
}

const domain = given.from.split('@')[1];
const word = (s) => `=?utf-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`;
const raw = given.raw
  ? readFileSync(given.raw)
  : Buffer.from(
      [
        `Authentication-Results: mx.cloudflare.net; ${given.unconfirmed ? 'spf=none; dkim=none; dmarc=none' : `spf=pass smtp.mailfrom=${domain}; dkim=pass header.d=${domain}; dmarc=pass`}`,
        `From: ${given.name ? `${word(given.name)} ` : ''}<${given.from}>`,
        `To: <${given.to}>`,
        `Subject: ${word(given.subject ?? 'A question')}`,
        `Date: ${new Date().toUTCString()}`,
        `Message-ID: <${Date.now()}.${Math.random().toString(36).slice(2)}@${domain}>`,
        ...(given.automatic ? ['Auto-Submitted: auto-replied'] : []),
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=utf-8',
        'Content-Transfer-Encoding: base64',
        '',
        Buffer.from(given.text ?? 'Hello, I have a question.', 'utf8').toString('base64'),
        '',
      ].join('\r\n'),
      'utf8',
    );

const answer = await handIn(raw, given.to, given.from, { SBG_URL: given.url ?? 'http://localhost:3000', MAIL_INCOMING_KEY: process.env.MAIL_INCOMING_KEY ?? 'sandbox-mail-in' });
console.log(answer.ok ? 'Taken.' : 'Turned away: nobody answers at that address.');
