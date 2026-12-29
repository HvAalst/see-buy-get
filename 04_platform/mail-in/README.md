# Email to a country's own address

Each country can have two addresses of its own on our domain: `support@ethiopia.seebuyget.com` and
`finance@ethiopia.seebuyget.com`. Emails about the work in that country leave from them, and what people write to them is
answered in the Partner app by the partner that stands in for us there, or in the console by our own staff where there is none.

Sending goes through ZeptoMail, as all our email does. Receiving goes through Cloudflare, which keeps our domain: the small program in
this folder (`worker.js`) hands every email to our server, signed. It keeps nothing.

An address is used only after it was tried both ways. Until a country is switched on under **Connections → Email per country**, every
email leaves from our own sender, as before.

## Once, for the whole platform

1. Make a key on your own computer:

   ```bash
   openssl rand -hex 32
   ```

2. Put it in `/opt/seebuyget/.env` on the server as `MAIL_INCOMING_KEY=…`, and start the API on it:

   ```bash
   docker compose up -d
   ```

3. Keep the new `.env` in your password manager, as after every change to it.
4. In this folder, sign in to Cloudflare, deploy the program and give it the same key:

   ```bash
   npx wrangler login
   npx wrangler deploy
   npx wrangler secret put MAIL_INCOMING_KEY
   ```

   Does our own sender stand on a part of the domain (`no-reply@mail.seebuyget.com`)? Then also set `MAIL_COUNTRY_DOMAIN=seebuyget.com`
   in the server's `.env`.

## For each country

1. **Cloudflare, so that its email arrives.** Compute → Email Service → Email Routing → our domain → Settings → Subdomains: enter
   `ethiopia.seebuyget.com`. Cloudflare adds the records itself. If it asks to replace the `MX` records of `seebuyget.com` itself, stop:
   those are for our own mailboxes, and only the part for the country may change.
2. **ZeptoMail, so that its email leaves.** Add `ethiopia.seebuyget.com` as a domain of the Mail Agent. Put the records it shows into
   Cloudflare (DNS → Records), each as **DNS only**, and press Verify in ZeptoMail.
3. **This folder.** Add the two addresses to `addresses` in `wrangler.toml`, exactly as Connections in the console shows them, and run
   `npx wrangler deploy`.
4. **The console.** Connections → Email per country → the country → *Send the test*. Two emails arrive at your own address. Reply to both.
   When both replies have arrived, the console says so.
5. *Switch on.*

Cloudflare allows 30 domains for email in all, ours included: 29 countries. Before the thirtieth, the addresses have to be arranged
another way.

## When something is wrong

- **A test does not arrive**: ZeptoMail has not verified the country's part of the domain (step 2).
- **A reply does not arrive in the console**: the address is missing in `wrangler.toml`, the key here and on the server is not the same, or
  the part of the domain is not added at Cloudflare. `npx wrangler tail` shows every email as it comes in, and why one was not taken.
- **The server was away**: nothing is lost. Cloudflare tells the sender's mail server to try again later.

## On a laptop

`node send.mjs` stands in for Cloudflare: it hands an email to the server that runs there. The top of the file has an example. In the
sandbox the domain is `seebuyget.example`, and the emails we send stand at `http://localhost:3000/v1/mail/outbox`.
