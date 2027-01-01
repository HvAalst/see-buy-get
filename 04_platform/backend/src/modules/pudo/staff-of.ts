import { auditActor } from '../../foundation/auth/acting';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { GlosError } from '../../foundation/http/glos-error';
import { isSandbox } from '../../foundation/runtime/sandbox';
import { refused } from './notice-words/refuse';
import { said, type Said } from './notice-words/say';

/**
 * WHICH MEMBER OF STAFF — by name for the record, and by the key their sessions answer to for telling two apart.
 *
 * The shared operator key cannot say who holds it, so outside a sandbox a decision that needs two people refuses it.
 * On a laptop the typed name stands in, so a demo can play both people.
 *
 * One place, because every two-person decision asks the same question: checking a business, moving an account.
 */
export function staffOf(actor: IntrospectionResult | undefined, typed?: string): { name: string; key: string } {
  if (!isSandbox() && !actor?.actorName) {
    throw new GlosError('FORBIDDEN', 'A decision that needs two people needs a named sign-in — the shared operator key cannot say who is at the keyboard');
  }
  const name = auditActor(actor as IntrospectionResult, typed);
  return { name, key: actor?.actorName && actor.revocationKey ? actor.revocationKey : `typed:${name}` };
}

/**
 * 2027-01-01 — THE DOORS SOMEBODY WAS LET IN THROUGH WITH ONE PRESS: what they said yes with is asked step by step now (join-desk.types.ts), so
 * outside a sandbox these only send papers back. A console open since before is told where to go.
 */
export function throughTheSteps(approve: boolean): void {
  if (approve && !isSandbox()) throw refused('INVALID_STATE', said('refuse.joinDesk.throughTheSteps'));
}

/**
 * 2026-12-06 — ONE MEMBER OF STAFF, BY THEIR OWN SIGN-IN (the owner: "fix as recommended", the second). An act one person
 * does alone, whose name goes on a record read later — a driver's badge photo history: deciding on a badge photo, taking one
 * off or putting it back, looking up a number to call, looking into ID numbers typed at counters. Outside a sandbox the
 * shared operator key is refused here too, as beside it the name is only typed, and anybody can type any name. On a laptop
 * the typed name stands in, as for staffOf. The refusal is the door's own, said in the reader's language.
 */
export function namedStaff(actor: IntrospectionResult | undefined, typed: string | undefined, refusal: Said): string {
  if (!isSandbox() && !actor?.actorName) throw refused('FORBIDDEN', refusal);
  return auditActor(actor as IntrospectionResult, typed);
}
