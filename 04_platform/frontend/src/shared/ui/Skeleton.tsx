/**
 * 2026-12-10 — NOTHING LOOKS FROZEN (the owner: the front page's native feel, part 2).
 *
 * While a list is on its way, the shape of what is coming stands where it will be — a few plain cards, their lines drawn
 * as soft bars that breathe slowly — as every app on a phone does, so a screen that is waiting never reads as a screen
 * that is stuck or empty. The cards are only a picture: what a screen reader says is the sentence, in the reader's
 * language ("Looking for clearing agents…"), said once as the wait begins. On a phone set to reduce motion the bars stay
 * still (ui.css).
 */
export function SkeletonCards({ label, count = 3 }: { label: string; count?: number }) {
  return (
    <div class="skel" role="status" aria-live="polite" aria-busy="true">
      <span class="sr-only">{label}</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} class="skel__card" aria-hidden="true">
          <span class="skel__line skel__line--head" />
          <span class="skel__line" />
          <span class="skel__line skel__line--short" />
        </div>
      ))}
    </div>
  );
}
