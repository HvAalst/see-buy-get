import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 2026-12-23 — A LINK HAS AN ICON (the owner: "Keep that as a rule that a link needs an icon"). `<Button variant="link">` asks for
 * one by type; this reads what the type cannot see: a link drawn as a plain tag in the button's dress, and an underlined link that
 * stands on a line of its own. A link inside a sentence is words only.
 */
const SRC = join(__dirname, '..');
const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .map((f) => f.replace(/\\/g, '/'))
  .filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'));

/** Every `<a …>` or `<button …>` whose opening names this class, with what stands before it and all it holds. */
function tags(src: string, cls: RegExp): Array<{ line: number; before: string; whole: string }> {
  const out: Array<{ line: number; before: string; whole: string }> = [];
  for (const m of src.matchAll(/<(a|button)\s/g)) {
    const end = src.indexOf(`</${m[1]}>`, m.index);
    if (end < 0) continue;
    const whole = src.slice(m.index, end);
    if (!cls.test(whole)) continue;
    out.push({ line: src.slice(0, m.index).split('\n').length, before: src.slice(0, m.index), whole });
  }
  return out;
}

const DRESSED = /class=(?:"[^"]*\bbtn--link\b|\{[^\n]*\bbtn--link\b|\{buttonClass\})/;
const UNDERLINED = /class="linkbtn\b/;
/** Words stand before it on the line: it is in a sentence. */
const inSentence = (before: string) => /(\{' (?:· )?'\}\s*|[^\s>] )$/.test(before);

describe('a link has a sign before its words', () => {
  it('where a link is drawn as a tag in the button’s dress', () => {
    let seen = 0;
    const bare: string[] = [];
    for (const f of files) {
      for (const t of tags(readFileSync(join(SRC, f), 'utf8'), DRESSED)) {
        seen += 1;
        if (!t.whole.includes('<Icon')) bare.push(`${f}:${t.line}`);
      }
    }
    expect(seen).toBeGreaterThan(20);
    expect(bare).toEqual([]);
  });

  it('where an underlined link stands on a line of its own', () => {
    let alone = 0;
    const bare: string[] = [];
    for (const f of files) {
      for (const t of tags(readFileSync(join(SRC, f), 'utf8'), UNDERLINED)) {
        if (inSentence(t.before)) continue;
        alone += 1;
        if (!t.whole.includes('<Icon')) bare.push(`${f}:${t.line}`);
      }
    }
    expect(alone).toBeGreaterThan(3);
    expect(bare).toEqual([]);
  });

  // The driver's board, the practice strip and the foot of the front page each drew a link their own way, and none had a sign.
  it('where a screen draws an underlined link of its own', () => {
    const sheets = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.css'));
    const own = new Set<string>();
    for (const f of sheets)
      for (const m of readFileSync(join(SRC, f), 'utf8').matchAll(/^\.([\w-]+) \{([^}]*)\}/gm)) if (/text-decoration: underline;/.test(m[2])) own.add(m[1]);
    own.delete('linkbtn'); // read above
    own.delete('sharedin__link'); // the address inside a message somebody shared: words in their sentence
    expect(own).toContain('practice__stop');
    expect(own).toContain('pub__install');
    const bare: string[] = [];
    for (const cls of own)
      for (const f of files)
        for (const t of tags(readFileSync(join(SRC, f), 'utf8'), new RegExp(`class="[^"]*\\b${cls}[ "]`))) if (!t.whole.includes('<Icon')) bare.push(`${f}:${t.line} .${cls}`);
    expect(bare).toEqual([]);
  });

  it('and the shared button asks for one by type', () => {
    const src = readFileSync(join(SRC, 'shared/ui/Button.tsx'), 'utf8');
    expect(src).toContain("type Dress = { variant?: ButtonVariant; icon: IconName } | { variant?: 'primary' | 'outline'; icon?: undefined };");
  });
});
