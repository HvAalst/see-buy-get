/**
 * 2026-12-30 — A SIZE AS A PICTURE (the owner's recommendation: "a size picked from pictures"): the box itself, drawn to scale beside a
 * phone, which everybody who sells with one knows the size of. All three are drawn at the same scale, so the larger box is larger.
 */
export function SizePicture({ cm: [l, w, h] }: { cm: readonly [number, number, number] }) {
  // Seen a little from above and from the right: the depth goes away at a slant, at a third of its length.
  const dx = w * 0.32;
  const dy = w * 0.22;
  const x = 16;
  const y = 60 - h;
  return (
    <svg class="sizepic" viewBox="0 0 94 63" aria-hidden="true" focusable="false">
      <rect class="sizepic__phone" x="3" y="45" width="7.5" height="15" rx="1.4" />
      <path class="sizepic__top" d={`M${x} ${y}l${dx} ${-dy}h${l}l${-dx} ${dy}z`} />
      <path class="sizepic__side" d={`M${x + l} ${y}l${dx} ${-dy}v${h}l${-dx} ${dy}z`} />
      <rect class="sizepic__front" x={x} y={y} width={l} height={h} />
      <path class="sizepic__tape" d={`M${x + l / 2} ${y}l${dx} ${-dy}M${x + l / 2} ${y}v${Math.min(5, h / 2)}`} />
    </svg>
  );
}
