import { useT } from '../../../shared/i18n';
import { foldUnchanged, textDiff, wordDiff, type DiffLine, type WordPart } from '../textDiff';

/**
 * What changed, as track changes: lines added and taken out, and a changed line with its words struck and inserted.
 * `label` says what is compared where it is not one version with the next (the system's own text, 2026-12-08).
 */
export function TextChanges({ before, after, label }: { before: { title: string; body: string; number?: number }; after: { title: string; body: string }; label?: string }) {
  const t = useT();
  const lines = textDiff(before.body, after.body);
  // Every change with a line either side; the long unchanged stretches between them said as how many lines they are.
  const shown = foldUnchanged(lines.filter((l) => l.kind !== 'same' || l.text.trim()));
  return (
    <div class="tdiff" aria-label={label ?? t('tower.docs.compareLabel', { from: before.number ?? 0 })}>
      {before.title !== after.title ? (
        <p class="tdiff__line tdiff__line--changed" dir="auto">
          <del>{before.title}</del> <ins>{after.title}</ins>
        </p>
      ) : null}
      {shown.map((l, i) =>
        l.kind === 'fold' ? (
          <p key={i} class="tdiff__fold">
            {t('tower.docs.unchanged', { n: l.count })}
          </p>
        ) : (
          <DiffRow key={i} line={l} />
        ),
      )}
    </div>
  );
}

const Parts = ({ parts }: { parts: WordPart[] }) => <>{parts.map((p, i) => (p.kind === 'added' ? <ins key={i}>{p.text}</ins> : p.kind === 'removed' ? <del key={i}>{p.text}</del> : <span key={i}>{p.text}</span>))}</>;

function DiffRow({ line }: { line: DiffLine }) {
  if (line.kind === 'changed') {
    return (
      <p class="tdiff__line tdiff__line--changed" dir="auto">
        <Parts parts={line.parts} />
      </p>
    );
  }
  if (line.kind === 'added') return <p class="tdiff__line tdiff__line--added" dir="auto"><ins>{line.text}</ins></p>;
  if (line.kind === 'removed') return <p class="tdiff__line tdiff__line--removed" dir="auto"><del>{line.text}</del></p>;
  return <p class="tdiff__line" dir="auto">{line.text}</p>;
}

/** One sentence as it was and as it is: what was struck through, what is underlined. */
export function SentenceChange({ was, is }: { was: string; is: string }) {
  return (
    <p class="tdiff__line tdiff__line--changed" dir="auto">
      <Parts parts={wordDiff(was, is)} />
    </p>
  );
}
