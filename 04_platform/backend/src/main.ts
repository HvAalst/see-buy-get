import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { GlosValidationPipe } from './foundation/http/validation.pipe';
import { AppModule } from './app.module';
import { applyBodyLimits } from './body-limits';
import { isSandbox } from './foundation/runtime/sandbox';
import { reviewCodeState } from './foundation/runtime/review-code';
import { standInState } from './foundation/runtime/standin-code';
import { applyEdge } from './edge';
import { readIncomingMailRaw } from './foundation/mail/mail-incoming.raw';
import { readProviderEventsRaw } from './foundation/mail/provider-events.raw';
import { readSignedReportsRaw } from './foundation/sms/sms-reports.raw';
import { flushPersistentMaps } from './foundation/store/persistent-map';
import { claimTheStore, type StoreClaim } from './foundation/store/one-writer';

async function bootstrap() {
  // ONE SERVER WRITES THE STORE (one-writer.ts): claimed before a single record is loaded, or this one does not start.
  let claim: StoreClaim | undefined;
  try {
    claim = claimTheStore();
  } catch (err) {
    Logger.error((err as Error).message, 'Bootstrap');
    process.exit(1);
  }
  process.once('exit', () => claim?.release());

  const app = await NestFactory.create(AppModule);

  /*
   * WHO IS CALLING, behind a proxy. Deployed behind Cloudflare or nginx every request arrives from the proxy, so the
   * rate limits and the staff network fence (GLOS_STAFF_NETWORKS) would see one address for the whole world.
   * GLOS_TRUST_PROXY says how many hops to trust ("1"), or which ("loopback, 10.0.0.0/8"); unset trusts none.
   */
  const trustProxy = process.env.GLOS_TRUST_PROXY?.trim();
  if (!trustProxy && !isSandbox()) {
    // Said at boot, because the other way to find out is everybody being shut out at once: the limits on how often
    // one caller may try a sign-in count by address, and behind a proxy there is one address.
    Logger.warn('GLOS_TRUST_PROXY is not set. If this server is behind a proxy or a load balancer, every caller looks like one address: the per-caller limits on sign-in will count everybody together, and the staff network fence will see only the proxy.', 'Bootstrap');
  }
  // The review code is said at boot: a live server confirming new accounts with 000000 is not to be found out by accident.
  const review = reviewCodeState();
  const standIn = standInState();
  if (standIn?.ended) Logger.warn(`Stand-in codes ENDED on ${standIn.until} (UTC): the ${standIn.numbers} number(s) and ${standIn.addresses} address(es) named in GLOS_STANDIN_CODES get no code that way any more. Set a later GLOS_STANDIN_CODES_UNTIL, or remove both lines.`, 'Bootstrap');
  else if (standIn) Logger.warn(`Stand-in codes are ON until the end of ${standIn.until} (UTC) for ${standIn.numbers} number(s) and ${standIn.addresses} address(es) named in GLOS_STANDIN_CODES: while no text (or mail) can leave, their codes are the ones set there. Remove GLOS_STANDIN_CODES to turn them off.`, 'Bootstrap');
  if (review) Logger.warn(`The review code is ON until the end of ${review.until} (UTC): where no text or mail can leave, a NEW account's phone code and recovery-email code are 000000. It never signs in to an account that exists. Remove GLOS_REVIEW_CODE_UNTIL to turn it off.`, 'Bootstrap');
  if (trustProxy) {
    (app.getHttpAdapter().getInstance() as { set: (k: string, v: unknown) => void }).set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy === 'true' ? true : trustProxy);
  }

  // The mail provider's notices (a bounce) are believed by a signature over their BYTES: that one address is read
  // raw, before any parser below turns a body into an object and throws the bytes away.
  readProviderEventsRaw(app);
  // 2026-12-29 — and an email that arrived at a country's own address, handed in by our own program: the same, over the whole email.
  readIncomingMailRaw(app);
  // 2026-11-16 — and where WhatsApp and Telegram report what became of a code: believed by a signature over its bytes too.
  readSignedReportsRaw(app);
  // How large a request may be, route by route, worked out from the files each route takes — a company paper of 8 MB
  // gets the body it needs, everything else 2 MB — and a body over it is refused in our own shape, MEDIA_TOO_LARGE with
  // the size and the most, so the phone can say it (2026-11-02, the owner: "it needs to show or tell"). See body-limits.ts.
  applyBodyLimits(app);

  // Global input validation — every DTO is validated at the edge.
  // 2026-11-27 — Nest's own refusal of a form, with a plain sentence beside it for an app asking in another language.
  app.useGlobalPipes(new GlosValidationPipe({ whitelist: true, transform: true }));

  // All SeeBuyGet APIs are versioned under /v1 (APIG-010, APIG-015).
  app.setGlobalPrefix('v1');

  // Which websites are answered, and the docs page at /v1/docs (on a laptop only): see edge.ts.
  applyEdge(app);

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  Logger.log(`GLOS backend listening on http://localhost:${port}/v1`, 'Bootstrap');

  /*
   * A STOP THAT LOSES NOTHING. A deploy and a reboot both stop this process on purpose, with SIGTERM. A value changed
   * in place is written on a two-second backstop (see PersistentMap), so a process that simply died took up to two
   * seconds of such changes with it, every time. Told to stop: take no new request, answer the ones in hand, write
   * every map, go. The timer is for a connection that never ends — what is in memory is written either way.
   */
  let stopping = false;
  const stop = (signal: string) => {
    if (stopping) return;
    stopping = true;
    Logger.log(`${signal}: answering what is in hand, then writing what is in memory to disk`, 'Bootstrap');
    const written = () => {
      flushPersistentMaps();
      claim?.release();
      process.exit(0);
    };
    setTimeout(written, 8000).unref();
    void app
      .close()
      .catch(() => undefined)
      .then(written);
  };
  process.once('SIGTERM', () => stop('SIGTERM'));
  process.once('SIGINT', () => stop('SIGINT'));
}

void bootstrap();
