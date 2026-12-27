import { AskModel } from '../modules/pudo/ask-model';
import { ClaudeGateway } from '../modules/pudo/claude.gateway';
import { FIGURE_BRIEF, FIGURE_REPLY_SCHEMA, figureAskText, pickOf } from '../modules/pudo/figure-ask';
import { EXAMPLES_ASKED_AT, FIGURE_EXAMPLES, type FigureExample } from '../modules/pudo/figure-ask.examples';
import type { FigurePick } from '../modules/pudo/figure-ask';
import { BUILT_IN_FIGURES, periodOf } from '../modules/pudo/figures';

/**
 * 2026-12-27 — THE AI TRIED ON QUESTIONS WE KNOW THE ANSWER TO, before the console relies on it: `npm run figure-asks`, or on the server
 * `node dist/spec/figure-asks.js`. Needs the server's own ASK_AI settings; writes nothing, and asks each question once. Under nine in ten, the
 * AI is not switched on for the console, or its brief is mended first (figure-ask.ts).
 */
const ENOUGH = 0.9;

function right(e: FigureExample, got: FigurePick | null): boolean {
  if (!got) return false;
  if (e.else) return got.outcome === e.else;
  if (got.outcome !== 'figure' || got.figureId !== e.figure) return false;
  return !e.from || periodOf(got.period.kind, got.period.at, got.period.from, got.period.to, EXAMPLES_ASKED_AT)?.from === e.from;
}

async function main(): Promise<void> {
  const model = new AskModel(new ClaudeGateway());
  if (model.state() !== 'on') {
    console.error('No AI to ask: ASK_AI=on, and ASK_AI_URL, ASK_AI_KEY and ASK_AI_MODEL, are not all set here.');
    process.exit(1);
  }
  let good = 0;
  for (const e of FIGURE_EXAMPLES) {
    const got = await model.put(
      { system: FIGURE_BRIEF, text: figureAskText(e.asks, BUILT_IN_FIGURES, EXAMPLES_ASKED_AT), schema: FIGURE_REPLY_SCHEMA, about: 'a question it is tried on' },
      (text) => pickOf(text, BUILT_IN_FIGURES, EXAMPLES_ASKED_AT),
    );
    const ok = right(e, got);
    good += ok ? 1 : 0;
    console.log(`${ok ? 'right' : 'WRONG'}  ${e.asks}${ok ? '' : `\n       meant ${e.figure ?? e.else}${e.from ? ` from ${e.from}` : ''}, got ${JSON.stringify(got)}`}`);
  }
  const share = good / FIGURE_EXAMPLES.length;
  console.log(`\n${good} of ${FIGURE_EXAMPLES.length} right. ${share >= ENOUGH ? 'Good enough to switch on.' : 'Not good enough: nine in ten is the least.'}`);
  process.exit(share >= ENOUGH ? 0 : 1);
}

void main();
