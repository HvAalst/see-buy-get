import type { ComponentChildren } from 'preact';
import type { SbgError } from '../../../lib/sbg';

/**
 * 2026-12-25 — A RECORD IS TAKEN IN STEPS, one subject at a time (TradeRegister.tsx). The form of an export by sea was twenty
 * fields on one page and the one by air some thirty; each is now the same questions, asked a screenful at a time, with what is
 * still missing named when somebody goes on.
 *
 * Each way of travelling is a hook that holds what was typed and gives its steps. The hooks run in the page and not in the sheet:
 * a sheet closed by a thumb unmounts what is in it, and half an air waybill typed twice is the reason a person stops.
 */
export interface TradeStep {
  key: string;
  title: string;
  /** What is still missing on it, by the names the fields carry. */
  missing: string[];
  body: ComponentChildren;
}

/** What the first step holds, the same for every way of travelling. */
export interface TradeBasics {
  goods: string;
  from: string;
  to: string;
}

export interface TradeForm {
  steps: TradeStep[];
  /** Whether anything was typed in it. */
  touched: boolean;
  send: (basics: TradeBasics) => Promise<{ id?: string; error?: SbgError | null }>;
  reset: () => void;
  /** 2026-12-26 — what was typed, what it starts as, and putting it back: kept while it is not sent (shared/keptForm.ts). */
  typed: unknown;
  blank: unknown;
  put: (typed: never) => void;
}

/** The names whose check does not hold, in the order they are asked. */
export const missingOf = (checks: ReadonlyArray<readonly [name: string, ok: unknown]>): string[] => checks.filter(([, ok]) => !ok).map(([name]) => name);
