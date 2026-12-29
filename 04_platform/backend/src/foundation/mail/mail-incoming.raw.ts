import { raw } from 'express';
import { INCOMING_MOST_BYTES } from './mail-incoming';

/** Where an email that arrived at a country's address is handed in (mail-incoming.ts; 04_platform/mail-in/). */
export const INCOMING_MAIL_PATH = '/v1/mail/incoming';

/** Read as the bytes it arrived in, before any parser: its signature is over them (as provider-events.raw.ts, and for the same reason). */
export function readIncomingMailRaw(app: { use: (...args: never[]) => unknown }): void {
  (app.use as (path: string, handler: unknown) => unknown)(INCOMING_MAIL_PATH, raw({ type: () => true, limit: INCOMING_MOST_BYTES }));
}
