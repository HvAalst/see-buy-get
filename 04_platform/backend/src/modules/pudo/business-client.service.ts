import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { cleanGln, glnProblem, glnRefusalSaid } from '../../foundation/gs1/gs1';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { BusinessClient } from './business-client.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/** Enough for a real forwarder's book; a ceiling, not a target. */
export const MAX_CLIENTS = 2000;

/**
 * B4 — AN EXPEDITOR'S CLIENTS: their own address book, theirs alone.
 *
 * Every read and write is scoped to the business that keeps it. Another business asking for a client id that is not
 * in its own book is told there is no such client — the same answer as for one that never existed.
 */
/** A GLN as typed, checked: its 13 digits, nothing for empty, refused in words otherwise. */
function glnOf(raw: string | undefined): string | undefined {
  if (!raw || !raw.trim()) return undefined;
  const gln = cleanGln(raw);
  if (!gln) throw refused('VALIDATION_FAILED', glnRefusalSaid(glnProblem(raw)!), { field: 'gln' });
  return gln;
}

@Injectable()
export class BusinessClientService {
  private readonly clients = new PersistentMap<string, BusinessClient>('business-clients', { sealed: true });

  list(entityId: string, opts: { archived?: boolean } = {}): BusinessClient[] {
    return [...this.clients.values()]
      .filter((c) => c.entityId === entityId && (opts.archived ? true : !c.archivedAt))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /** A client of THIS business that is still in use — what a booking for a client must name. */
  require(entityId: string, clientId: string): BusinessClient {
    const c = this.clients.get(clientId);
    if (!c || c.entityId !== entityId) throw refused('NOT_FOUND', said('refuse.businessClient.noSuchClientInYour'), { field: 'forClientId' });
    if (c.archivedAt) throw refused('INVALID_STATE', said('refuse.businessClient.isArchivedBringThemBack', { name: c.name }), { field: 'forClientId' });
    return c;
  }

  add(entityId: string, input: Partial<Pick<BusinessClient, 'name' | 'country' | 'address' | 'contactName' | 'contactPhone' | 'contactEmail' | 'gln'>>, by: string, now = Date.now()): BusinessClient {
    const name = input.name?.trim();
    const gln = glnOf(input.gln);
    if (!name) throw refused('FIELD_REQUIRED', said('refuse.businessClient.giveTheClientSName'), { field: 'name' });
    const country = this.country(input.country);
    if (this.list(entityId).some((c) => c.name.toLowerCase() === name.toLowerCase() && (c.country ?? '') === (country ?? ''))) {
      throw refused('CONFLICT', said('refuse.businessClient.isAlreadyInYourBook', { name }), { field: 'name' });
    }
    if (this.list(entityId, { archived: true }).length >= MAX_CLIENTS) throw refused('INVALID_STATE', said('refuse.businessClient.aBookHoldsClients', { MAX_CLIENTS }));
    const client: BusinessClient = {
      clientId: `cli_${randomBytes(8).toString('hex')}`,
      entityId,
      name: name.slice(0, 120),
      ...(country ? { country } : {}),
      ...this.contact(input),
      ...(gln ? { gln } : {}),
      createdBy: by,
      createdAt: new Date(now).toISOString(),
    };
    this.clients.set(client.clientId, client);
    return client;
  }

  update(entityId: string, clientId: string, patch: Partial<Pick<BusinessClient, 'name' | 'country' | 'address' | 'contactName' | 'contactPhone' | 'contactEmail' | 'gln'>>): BusinessClient {
    const c = this.clients.get(clientId);
    if (!c || c.entityId !== entityId) throw refused('NOT_FOUND', said('refuse.businessClient.noSuchClientInYour'));
    // 2026-11-09 — its GLN, checked before anything is changed; empty clears it.
    const gln = patch.gln !== undefined ? glnOf(patch.gln) : undefined;
    if (patch.gln !== undefined) {
      if (gln) c.gln = gln;
      else delete c.gln;
    }
    if (patch.name !== undefined) {
      const name = patch.name.trim();
      if (!name) throw refused('FIELD_REQUIRED', said('refuse.businessClient.aClientNeedsAName'), { field: 'name' });
      c.name = name.slice(0, 120);
    }
    if (patch.country !== undefined) {
      const country = this.country(patch.country);
      if (country) c.country = country;
      else delete c.country;
    }
    const contact = this.contact({ ...c, ...patch });
    for (const k of ['address', 'contactName', 'contactPhone', 'contactEmail'] as const) {
      if (contact[k]) c[k] = contact[k];
      else delete c[k];
    }
    this.clients.set(c.clientId, c);
    return c;
  }

  /** Archived, not deleted: what was sent for them keeps naming them. Bringing them back is the same call undone. */
  setArchived(entityId: string, clientId: string, archived: boolean, by: string, now = Date.now()): BusinessClient {
    const c = this.clients.get(clientId);
    if (!c || c.entityId !== entityId) throw refused('NOT_FOUND', said('refuse.businessClient.noSuchClientInYour'));
    if (archived) Object.assign(c, { archivedAt: new Date(now).toISOString(), archivedBy: by });
    else {
      delete c.archivedAt;
      delete c.archivedBy;
    }
    this.clients.set(c.clientId, c);
    return c;
  }

  private country(raw?: string): string | undefined {
    const code = raw?.trim().toUpperCase();
    if (!code) return undefined;
    if (!catalogueEntry(code)) throw refused('INVALID_INPUT', said('refuse.businessClient.isNotACountryIn', { code }), { field: 'country' });
    return code;
  }

  private contact(input: Partial<BusinessClient>): Pick<BusinessClient, 'address' | 'contactName' | 'contactPhone' | 'contactEmail'> {
    const clip = (v: string | undefined, n: number) => (v?.trim() ? v.trim().slice(0, n) : undefined);
    const email = clip(input.contactEmail, 120);
    if (email && !email.includes('@')) throw refused('EMAIL_INVALID', said('refuse.businessClient.thatEmailAddressDoesNot'), { field: 'contactEmail' });
    return {
      ...(clip(input.address, 200) ? { address: clip(input.address, 200) } : {}),
      ...(clip(input.contactName, 80) ? { contactName: clip(input.contactName, 80) } : {}),
      ...(clip(input.contactPhone, 32) ? { contactPhone: clip(input.contactPhone, 32) } : {}),
      ...(email ? { contactEmail: email } : {}),
    };
  }
}
