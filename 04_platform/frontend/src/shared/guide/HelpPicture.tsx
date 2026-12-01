/**
 * A DRAWING IN A HELP ARTICLE (2026-12-01 — the owner, of the shelves: "in the help page we may want to put an
 * explanatory 3d image as well").
 *
 * Drawn here, as lines, and not a photograph or a file: it weighs a few hundred bytes, is sharp on any screen, and is
 * there with no signal. It carries NO WORDS — only the letters and numbers a shop writes on its own shelf — so one
 * drawing serves every language; what it shows is said in the caption under it, one of its article's own words (help.<id>.picture), translated like any.
 */
export type HelpPictureKind = 'shelf';

/** The first four columns' colours: the rail a letter stands on, and the tint of the places under it. */
const COLUMNS = [
  { letter: 'A', rail: '#e5484d', tint: '#fde2e1', back: '#f6c9c7' },
  { letter: 'B', rail: '#f08c3a', tint: '#fde6d2', back: '#f6d2b4' },
  { letter: 'C', rail: '#f2c230', tint: '#fdf1cc', back: '#f5e3a6' },
  { letter: 'D', rail: '#3fae6a', tint: '#d9f2e0', back: '#bfe6cb' },
];
const ROWS = 3;
const LEFT = 52; // where the first column starts, after the post that carries the row numbers
const TOP = 66; // where the first row starts, under the rail that carries the letters
const W = 62;
const H = 50;
const DEPTH = { x: 34, y: -22 };
const NAVY = '#1c2a4a';

/** Where a parcel stands in the drawing: column and row from 0. The last one is the place the caption names. */
const PARCELS: Array<[number, number]> = [[0, 0], [1, 1], [2, 0], [3, 2]];

/** A parcel: a box seen from the front, a little from above and from the right. */
function Parcel({ x, y }: { x: number; y: number }) {
  const w = 30;
  const h = 22;
  return (
    <g>
      <polygon points={`${x},${y} ${x + 8},${y - 6} ${x + w + 8},${y - 6} ${x + w},${y}`} fill="#e3bd8c" stroke="#8a6238" stroke-width="1" />
      <polygon points={`${x + w},${y} ${x + w + 8},${y - 6} ${x + w + 8},${y + h - 6} ${x + w},${y + h}`} fill="#b98a55" stroke="#8a6238" stroke-width="1" />
      <rect x={x} y={y} width={w} height={h} fill="#d3a570" stroke="#8a6238" stroke-width="1" />
      <line x1={x + w / 2} y1={y} x2={x + w / 2} y2={y + h} stroke="#f3e2c7" stroke-width="3" />
    </g>
  );
}

function Shelf() {
  const right = LEFT + W * COLUMNS.length;
  const bottom = TOP + H * ROWS;
  const railTop = TOP - 20;
  const [dc, dr] = PARCELS[PARCELS.length - 1];
  return (
    <svg class="guide__pic" viewBox="0 0 352 262" role="presentation" focusable="false">
      <rect x="0" y="0" width="352" height="262" rx="12" fill="#f6f4ef" />
      {/* The top and the right side: what makes it a cupboard and not a table of squares. */}
      <polygon points={`30,${railTop} ${right},${railTop} ${right + DEPTH.x},${railTop + DEPTH.y} ${30 + DEPTH.x},${railTop + DEPTH.y}`} fill="#e9e3d6" stroke={NAVY} stroke-width="1.5" stroke-linejoin="round" />
      <polygon points={`${right},${railTop} ${right + DEPTH.x},${railTop + DEPTH.y} ${right + DEPTH.x},${bottom + DEPTH.y} ${right},${bottom}`} fill="#d8d0bf" stroke={NAVY} stroke-width="1.5" stroke-linejoin="round" />
      {/* The post on the left, with each row's number. */}
      <rect x="30" y={railTop} width={LEFT - 30} height={bottom - railTop} fill="#ffffff" stroke={NAVY} stroke-width="1.5" />
      {Array.from({ length: ROWS }, (_, r) => (
        <text key={r} x={(30 + LEFT) / 2} y={TOP + H * r + H / 2 + 6} text-anchor="middle" font-size="17" font-weight="800" fill={NAVY}>
          {r + 1}
        </text>
      ))}
      {COLUMNS.map((col, c) => {
        const x = LEFT + W * c;
        return (
          <g key={col.letter}>
            {/* The rail over a column: its colour, and its letter. */}
            <rect x={x} y={railTop} width={W} height={20} fill={col.rail} stroke={NAVY} stroke-width="1.5" />
            <text x={x + W / 2} y={railTop + 15.5} text-anchor="middle" font-size="15" font-weight="800" fill="#ffffff" stroke={NAVY} stroke-width="0.4">
              {col.letter}
            </text>
            {Array.from({ length: ROWS }, (_, r) => {
              const y = TOP + H * r;
              const inset = 10;
              return (
                <g key={r}>
                  {/* A place: its back wall further in, so it reads as a hollow. */}
                  <rect x={x} y={y} width={W} height={H} fill={col.tint} stroke={NAVY} stroke-width="1.5" />
                  <rect x={x + inset} y={y + inset - 4} width={W - inset * 2} height={H - inset * 2} fill={col.back} />
                  <line x1={x} y1={y + H} x2={x + inset} y2={y + H - inset - 4} stroke={NAVY} stroke-width="0.6" opacity="0.45" />
                  <line x1={x + W} y1={y + H} x2={x + W - inset} y2={y + H - inset - 4} stroke={NAVY} stroke-width="0.6" opacity="0.45" />
                  <line x1={x} y1={y} x2={x + inset} y2={y + inset - 4} stroke={NAVY} stroke-width="0.6" opacity="0.45" />
                  <line x1={x + W} y1={y} x2={x + W - inset} y2={y + inset - 4} stroke={NAVY} stroke-width="0.6" opacity="0.45" />
                </g>
              );
            })}
          </g>
        );
      })}
      {PARCELS.map(([c, r]) => (
        <Parcel key={`${c}-${r}`} x={LEFT + W * c + 13} y={TOP + H * r + H - 25} />
      ))}
      {/* The place the caption names: ringed, and called by its letter and row. */}
      <rect x={LEFT + W * dc} y={TOP + H * dr} width={W} height={H} fill="none" stroke={NAVY} stroke-width="4" />
      <line x1={LEFT + W * dc + W / 2} y1={bottom} x2={LEFT + W * dc + W / 2} y2={bottom + 12} stroke={NAVY} stroke-width="2" />
      <rect x={LEFT + W * dc + W / 2 - 24} y={bottom + 12} width="48" height="26" rx="13" fill={NAVY} />
      <text x={LEFT + W * dc + W / 2} y={bottom + 31} text-anchor="middle" font-size="16" font-weight="800" fill="#ffffff">
        {COLUMNS[dc].letter}{dr + 1}
      </text>
    </svg>
  );
}

/** A help article's drawing, with what it shows said under it. */
export function HelpPicture({ kind, caption }: { kind: HelpPictureKind; caption: string }) {
  return (
    <figure class="guide__fig">
      {kind === 'shelf' ? <Shelf /> : null}
      <figcaption class="guide__cap">{caption}</figcaption>
    </figure>
  );
}
