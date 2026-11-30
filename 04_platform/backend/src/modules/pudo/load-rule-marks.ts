import { ruleMarksOf, type RuleMark } from '../../foundation/national-rules/national-rules';
import { MANIFEST_RULE_OF, manifestPairBetween } from './border-manifest.types';
import { fiscalRuleMarks, ruleMarkLines as fiscalMarkLines } from './fiscal-codes';

/**
 * 2026-11-30 — THE NATIONAL RULES THAT WERE SET ASIDE WHEN A LOAD WAS ACCEPTED: kept on it and printed in box 13 of its
 * note, so nobody later reads a slip into a code or a manifest that is not there. Each rule that asks something of a
 * load adds its marks here; the general flow calls this once and knows no regulation by name.
 */
export function loadRuleMarks(pickupCountry: string | undefined, destCountry: string | undefined, now: number): RuleMark[] {
  const pair = manifestPairBetween(pickupCountry, destCountry);
  return [...fiscalRuleMarks(pickupCountry, destCountry, now), ...(pair ? ruleMarksOf([MANIFEST_RULE_OF[pair]], now) : [])];
}

const MANIFEST_SAID: Record<string, string> = { 'ke-border-manifest': 'Kenya to Ethiopia, the border manifest', 'et-border-manifest': 'Ethiopia to Kenya, the border manifest' };

/** Each mark as box 13 says it. */
export function loadRuleMarkLines(marks: readonly RuleMark[] | undefined, when: (iso: string) => string): string[] {
  const manifest = (marks ?? []).flatMap((m) =>
    MANIFEST_SAID[m.rule]
      ? [
          m.state === 'hold'
            ? `${MANIFEST_SAID[m.rule]}: SeeBuyGet had this rule on hold when the load was accepted (${when(m.at)}); no manifest was asked`
            : `${MANIFEST_SAID[m.rule]}: SeeBuyGet only warned for this rule when the load was accepted (${when(m.at)}); the load was not stopped for what its manifest lacked`,
        ]
      : [],
  );
  return [...fiscalMarkLines(marks, when), ...manifest];
}
