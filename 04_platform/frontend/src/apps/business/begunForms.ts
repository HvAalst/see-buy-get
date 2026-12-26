import type { SbgClient } from '../../lib/sbg';
import { begunAt, type BegunStore } from '../../shared/begunForms';
import { practiceRun } from '../../shared/learn/practice-boot';

/**
 * 2026-12-26 — WHAT SOMEBODY BEGAN IN THE BUSINESS APP AND DID NOT SEND YET, KEPT BY OUR SERVER AND NOWHERE ELSE (shared/begunForms.ts). This
 * app keeps nothing of a business on a device (keeps-no-data.test.ts), so a form a phone closed halfway was gone. A practice round has
 * an example business, and nothing in it is kept.
 */
export const begunForms = (sbg: SbgClient): BegunStore | null => (practiceRun() ? null : begunAt(sbg, 'business'));
