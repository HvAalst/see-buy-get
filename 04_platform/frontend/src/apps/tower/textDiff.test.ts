import { describe, expect, it } from 'vitest';
import { diffCounts, textDiff, wordDiff } from './textDiff';

/* What changed between two versions of a document, as the console shows it: track changes. */
describe('what changed between two versions', () => {
  it('shows a line changed as one line, the words taken out and put in marked', () => {
    const lines = textDiff('## Who\n\n- You agree with SeeBuyGet.\n- Unchanged.', '## Who\n\n- You agree with SeeBuyGet Kenya.\n- Unchanged.');
    expect(lines.map((l) => l.kind)).toEqual(['same', 'same', 'changed', 'same']);
    const changed = lines[2] as { kind: 'changed'; parts: Array<{ kind: string; text: string }> };
    expect(changed.parts).toEqual([
      { kind: 'same', text: '- You agree with ' },
      { kind: 'removed', text: 'SeeBuyGet.' },
      { kind: 'added', text: 'SeeBuyGet Kenya.' },
    ]);
  });

  it('says lines added and taken out as themselves, and counts them', () => {
    const lines = textDiff('a\nb\nc', 'a\nc\nd\ne');
    expect(lines).toEqual([
      { kind: 'same', text: 'a' },
      { kind: 'removed', text: 'b' },
      { kind: 'same', text: 'c' },
      { kind: 'added', text: 'd' },
      { kind: 'added', text: 'e' },
    ]);
    expect(diffCounts(lines)).toEqual({ added: 2, removed: 1, changed: 0 });
  });

  it('keeps the spaces, so a changed line still reads as written', () => {
    expect(wordDiff('kept 90 days', 'kept 180 days').map((p) => p.text).join('')).toBe('kept 90180 days');
  });
});

describe('folding what did not change', () => {
  // 2027-01-01 — what whoever publishes the terms had to read: two sentences word through word.
  it('a line written anew is the old one struck and the new one put in; a line with a change in it stays one line, wherever it stands', () => {
    const lines = textDiff('## Who\n\n- In a country where none stands yet, you agree with the group.\n- A parcel waits 3 days at no charge.', '## Who\n\n- A partner of ours carries parcels in its own name.\n- It pays within 7 days.\n- A parcel waits 5 days at no charge.');
    expect(lines.map((l) => l.kind)).toEqual(['same', 'same', 'removed', 'added', 'added', 'changed']);
    const changed = lines[5] as { kind: 'changed'; parts: Array<{ kind: string; text: string }> };
    expect(changed.parts.filter((p) => p.kind !== 'same')).toEqual([{ kind: 'removed', text: '3' }, { kind: 'added', text: '5' }]);
  });

  it('words changed side by side are struck and put in together; an empty line more or less is no change', () => {
    expect(wordDiff('It is paid by the shop today.', 'It is kept for a store today.')).toEqual([
      { kind: 'same', text: 'It is ' },
      { kind: 'removed', text: 'paid by the shop' },
      { kind: 'added', text: 'kept for a store' },
      { kind: 'same', text: ' today.' },
    ]);
    expect(diffCounts(textDiff('One.\nTwo.', 'One.\n\nTwo.\n\nThree.'))).toEqual({ added: 1, removed: 0, changed: 0 });
    // Nothing lost on the way: read without what was struck it is the new line, without what was put in the old one.
    const [was, is] = ['The shop keeps it for three days, and then sends it back.', 'A shop or a hub keeps it three days; then it goes back.'];
    const parts = wordDiff(was, is);
    expect([parts.filter((p) => p.kind !== 'added').map((p) => p.text).join(''), parts.filter((p) => p.kind !== 'removed').map((p) => p.text).join('')]).toEqual([was, is]);
  });

  it('keeps every change with a line either side, and says the stretches between as how many lines', async () => {
    const { foldUnchanged } = await import('./textDiff');
    const before = Array.from({ length: 12 }, (_, i) => `line ${i}`).join('\n');
    const after = before.replace('line 9', 'line nine');
    const folded = foldUnchanged(textDiff(before, after));
    expect(folded[0]).toEqual({ kind: 'fold', count: 8 });
    expect(folded.map((l) => l.kind)).toEqual(['fold', 'same', 'changed', 'same', 'fold']);
    expect(folded[4]).toEqual({ kind: 'fold', count: 1 });
    // Nothing changed: every line, as it reads.
    expect(foldUnchanged(textDiff('a\nb', 'a\nb'))).toHaveLength(2);
  });
});
