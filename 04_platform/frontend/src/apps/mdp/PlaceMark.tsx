/**
 * A PLACE'S MARK: where a bag goes, by a colour AND a shape of its own (2026-12-03 — the owner is colour blind, as is
 * about one hub worker in twelve; two of the eight place colours were one colour to the most common kind). The same
 * mark stands by a bag in the lists and, large, on the panel that says which bag a parcel goes into — so the two are
 * matched by shape as well as colour. The bag's code is still what is read: the mark only helps find it.
 *
 * Eight shapes for the eight colours (mdp.css --place-0 … --place-7; swatchIndex in logic.ts picks one per place).
 */
const SHAPES = [
  // a dot
  'M8 1.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13Z',
  // a square
  'M2 2h12v12H2Z',
  // a triangle, point up
  'M8 1.5 15 14.5H1Z',
  // a diamond
  'M8 1 15 8 8 15 1 8Z',
  // a triangle, point down
  'M1 2h14L8 14.5Z',
  // a plus
  'M5.5 1h5v4.5H15v5h-4.5V15h-5v-4.5H1v-5h4.5Z',
  // a star
  'M8 1l2.1 4.6 5 .5-3.8 3.3 1.1 4.9L8 11.8l-4.4 2.5 1.1-4.9L.9 6.1l5-.5Z',
  // a hexagon
  'M4.5 1.5h7L15 8l-3.5 6.5h-7L1 8Z',
] as const;

export const MARK_SHAPES = SHAPES.length;

export function PlaceMark({ index, large }: { index: number; large?: boolean }) {
  return (
    <svg class={`swatch swatch--${index}${large ? ' place__mark' : ''}`} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d={SHAPES[index % SHAPES.length]} />
    </svg>
  );
}
