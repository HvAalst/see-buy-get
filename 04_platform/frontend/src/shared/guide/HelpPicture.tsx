import type { ComponentChildren } from 'preact';
import { DRAWING, PALETTE, SHELF, between } from '../palette';

/**
 * A DRAWING IN A HELP ARTICLE (2026-12-01 — the owner, of the shelves: "in the help page we may want to put an
 * explanatory 3d image as well").
 *
 * Drawn here, as lines, and not a photograph or a file: it weighs a few hundred bytes, is sharp on any screen, and is
 * there with no signal. It carries NO WORDS — only letters and numbers as they stand on the thing itself (a shelf's
 * columns and rows, a seal's number, a container's) — so one drawing serves every language; what it shows is said in the
 * caption under it, one of its article's own words (help.<id>.picture), translated like any.
 *
 * THE STANDARD FOR A NEW ONE (the owner, 2026-12-01: "If that means setting a new standard, then so it is"): one drawing
 * an article at most, of the thing a hand touches; the same ground, navy line and yellow for what is read; what is to be
 * photographed marked by the camera's four corners (PhotoCorners), what is to be read shown close up in a ring (CloseUp).
 */
export type HelpPictureKind = 'shelf' | 'bag-seal' | 'load-seal';

/** The first four columns' colours: the rail a letter stands on, the tint of the places under it, and their back wall a shade deeper. */
const COLUMNS = [
  { letter: 'A', rail: SHELF.Red.ink, tint: SHELF.Red.tint, back: between(SHELF.Red.tint, SHELF.Red.ink, 0.15) },
  { letter: 'B', rail: SHELF.Orange.ink, tint: SHELF.Orange.tint, back: between(SHELF.Orange.tint, SHELF.Orange.ink, 0.15) },
  { letter: 'C', rail: SHELF.Amber.ink, tint: SHELF.Amber.tint, back: between(SHELF.Amber.tint, SHELF.Amber.ink, 0.15) },
  { letter: 'D', rail: SHELF.Green.ink, tint: SHELF.Green.tint, back: between(SHELF.Green.tint, SHELF.Green.ink, 0.15) },
];
const ROWS = 3;
const LEFT = 52; // where the first column starts, after the post that carries the row numbers
const TOP = 66; // where the first row starts, under the rail that carries the letters
const W = 62;
const H = 50;
const DEPTH = { x: 34, y: -22 };
const NAVY = PALETTE.navy;

/** Where a parcel stands in the drawing: column and row from 0. The last one is the place the caption names. */
const PARCELS: Array<[number, number]> = [[0, 0], [1, 1], [2, 0], [3, 2]];

/** A parcel: a box seen from the front, a little from above and from the right. */
function Parcel({ x, y }: { x: number; y: number }) {
  const w = 30;
  const h = 22;
  return (
    <g>
      <polygon points={`${x},${y} ${x + 8},${y - 6} ${x + w + 8},${y - 6} ${x + w},${y}`} fill={DRAWING.boxTop} stroke={DRAWING.boxEdge} stroke-width="1" />
      <polygon points={`${x + w},${y} ${x + w + 8},${y - 6} ${x + w + 8},${y + h - 6} ${x + w},${y + h}`} fill={DRAWING.boxSide} stroke={DRAWING.boxEdge} stroke-width="1" />
      <rect x={x} y={y} width={w} height={h} fill={DRAWING.boxFront} stroke={DRAWING.boxEdge} stroke-width="1" />
      <line x1={x + w / 2} y1={y} x2={x + w / 2} y2={y + h} stroke={DRAWING.boxTape} stroke-width="3" />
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
      <rect x="0" y="0" width="352" height="262" rx="12" fill={DRAWING.ground} />
      {/* The top and the right side: what makes it a cupboard and not a table of squares. */}
      <polygon points={`30,${railTop} ${right},${railTop} ${right + DEPTH.x},${railTop + DEPTH.y} ${30 + DEPTH.x},${railTop + DEPTH.y}`} fill={DRAWING.shelfTop} stroke={NAVY} stroke-width="1.5" stroke-linejoin="round" />
      <polygon points={`${right},${railTop} ${right + DEPTH.x},${railTop + DEPTH.y} ${right + DEPTH.x},${bottom + DEPTH.y} ${right},${bottom}`} fill={DRAWING.shelfSide} stroke={NAVY} stroke-width="1.5" stroke-linejoin="round" />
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

/** The four corners of a photograph: what the camera is to hold in view. */
function PhotoCorners({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const arm = 16;
  const corner = (cx: number, cy: number, dx: number, dy: number) => `M${cx + dx * arm},${cy} L${cx},${cy} L${cx},${cy + dy * arm}`;
  return (
    <path
      d={[corner(x, y, 1, 1), corner(x + w, y, -1, 1), corner(x, y + h, 1, -1), corner(x + w, y + h, -1, -1)].join(' ')}
      fill="none"
      stroke={NAVY}
      stroke-width="3"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  );
}

/** A thing seen close up: a ring, joined by a line to where it is on the drawing. */
function CloseUp({ from, cx, cy, r, children }: { from: [number, number]; cx: number; cy: number; r: number; children: ComponentChildren }) {
  return (
    <g>
      <line x1={from[0]} y1={from[1]} x2={cx - r * 0.82} y2={cy + r * 0.3} stroke={NAVY} stroke-width="1.5" stroke-dasharray="4 3" />
      <circle cx={from[0]} cy={from[1]} r="9" fill="none" stroke={NAVY} stroke-width="2" />
      <circle cx={cx} cy={cy} r={r} fill="#ffffff" stroke={NAVY} stroke-width="3" />
      {children}
    </g>
  );
}

/** A seal's tag with its number, as it is printed on the seal: the digits a person types. */
function SealTag({ x, y, number }: { x: number; y: number; number: string }) {
  return (
    <g>
      <rect x={x} y={y} width="92" height="30" rx="5" fill={DRAWING.tag} stroke={NAVY} stroke-width="2" />
      <text x={x + 46} y={y + 21} text-anchor="middle" font-size="17" font-weight="800" fill={NAVY} font-family="ui-monospace, Menlo, Consolas, monospace" letter-spacing="1.5">
        {number}
      </text>
    </g>
  );
}

/** A bag closed with a coded seal through both zip pulls; the seal close up; the photograph's corners round the bag. */
function BagSeal() {
  return (
    <svg class="guide__pic" viewBox="0 0 352 232" role="presentation" focusable="false">
      <rect x="0" y="0" width="352" height="232" rx="12" fill={DRAWING.ground} />
      <ellipse cx="108" cy="204" rx="74" ry="9" fill={DRAWING.shadow} />
      {/* The bag: its front, its side in shade, and the fold of its top. */}
      <path d="M44,86 Q40,150 52,200 L160,200 Q174,150 168,86 Z" fill={DRAWING.sackFront} stroke={NAVY} stroke-width="2" stroke-linejoin="round" />
      <path d="M168,86 L186,74 Q192,140 178,190 L160,200 Q174,150 168,86 Z" fill={DRAWING.sackSide} stroke={NAVY} stroke-width="2" stroke-linejoin="round" />
      <path d="M44,86 L62,74 L186,74 L168,86 Z" fill={DRAWING.sackTop} stroke={NAVY} stroke-width="2" stroke-linejoin="round" />
      {/* The zip along the top, closed: its two pulls meet in the middle. */}
      <line x1="56" y1="80" x2="174" y2="80" stroke={NAVY} stroke-width="2" stroke-dasharray="3 2" />
      <rect x="100" y="75" width="12" height="10" rx="2" fill="#ffffff" stroke={NAVY} stroke-width="1.5" />
      <rect x="116" y="75" width="12" height="10" rx="2" fill="#ffffff" stroke={NAVY} stroke-width="1.5" />
      {/* The seal: one loop through both pulls, pulled tight, its tag hanging down the front. */}
      <path d="M106,84 Q114,98 122,84" fill="none" stroke={PALETTE.dang} stroke-width="3" stroke-linecap="round" />
      <rect x="107" y="93" width="14" height="9" rx="2" fill={DRAWING.tag} stroke={NAVY} stroke-width="1.2" />
      <path d="M70,120 Q104,134 142,120 M66,150 Q104,166 148,150" fill="none" stroke={NAVY} stroke-width="1" opacity="0.35" />
      <PhotoCorners x={26} y={56} w={176} h={160} />
      <CloseUp from={[114, 92]} cx={272} cy={112} r={66}>
        {/* Close up: both pulls, the loop through them, and the number on its tag. */}
        <rect x="236" y="62" width="26" height="20" rx="4" fill="#ffffff" stroke={NAVY} stroke-width="2" />
        <rect x="282" y="62" width="26" height="20" rx="4" fill="#ffffff" stroke={NAVY} stroke-width="2" />
        <circle cx="249" cy="72" r="4" fill="none" stroke={NAVY} stroke-width="1.5" />
        <circle cx="295" cy="72" r="4" fill="none" stroke={NAVY} stroke-width="1.5" />
        <path d="M249,72 Q272,122 295,72" fill="none" stroke={PALETTE.dang} stroke-width="5" stroke-linecap="round" />
        <SealTag x={226} y={112} number="482615" />
      </CloseUp>
    </svg>
  );
}

/** A container's doors closed and sealed, its number over them; the seal close up; the photograph's corners round the doors. */
function LoadSeal() {
  const ribs = [0, 1, 2, 3, 4, 5];
  return (
    <svg class="guide__pic" viewBox="0 0 352 232" role="presentation" focusable="false">
      <rect x="0" y="0" width="352" height="232" rx="12" fill={DRAWING.ground} />
      {/* The container from behind: its side running away to the left, its top, and the two doors. */}
      <polygon points="52,64 16,48 16,176 52,204" fill={DRAWING.containerSide} stroke={NAVY} stroke-width="2" stroke-linejoin="round" />
      {ribs.map((i) => (
        <line key={i} x1={22 + i * 5} y1={51 + i * 2.2} x2={22 + i * 5} y2={180 + i * 3.9} stroke={NAVY} stroke-width="1" opacity="0.4" />
      ))}
      <polygon points="52,64 16,48 160,48 196,64" fill={DRAWING.containerTop} stroke={NAVY} stroke-width="2" stroke-linejoin="round" />
      <rect x="52" y="64" width="144" height="140" fill={DRAWING.containerDoors} stroke={NAVY} stroke-width="2" />
      <line x1="124" y1="64" x2="124" y2="204" stroke={NAVY} stroke-width="2" />
      {/* The locking bars, two a door, each with its handle. */}
      {[72, 104, 144, 176].map((x) => (
        <g key={x}>
          <line x1={x} y1="68" x2={x} y2="200" stroke={DRAWING.steel} stroke-width="4" />
          <line x1={x} y1="68" x2={x} y2="200" stroke={NAVY} stroke-width="0.8" />
          <rect x={x > 124 ? x - 3 : x - 19} y="138" width="22" height="6" fill={DRAWING.steel} stroke={NAVY} stroke-width="0.8" />
        </g>
      ))}
      {/* The container's own number, over the right door. */}
      <rect x="130" y="72" width="60" height="16" rx="2" fill="#ffffff" stroke={NAVY} stroke-width="1" />
      <text x="160" y="84" text-anchor="middle" font-size="9.5" font-weight="800" fill={NAVY} font-family="ui-monospace, Menlo, Consolas, monospace">
        ABCU 123456
      </text>
      {/* The seal, on the handle of the right door. */}
      <rect x="158" y="146" width="7" height="14" rx="2" fill={DRAWING.tag} stroke={NAVY} stroke-width="1.2" />
      <PhotoCorners x={40} y={34} w={168} h={184} />
      <CloseUp from={[161, 153]} cx={284} cy={120} r={58}>
        {/* Close up: the bolt through the handle, its barrel, and the number on it. */}
        <rect x="246" y="76" width="76" height="12" rx="3" fill={DRAWING.steel} stroke={NAVY} stroke-width="2" />
        <line x1="284" y1="68" x2="284" y2="104" stroke={NAVY} stroke-width="6" stroke-linecap="round" />
        <circle cx="284" cy="66" r="7" fill={DRAWING.tag} stroke={NAVY} stroke-width="2" />
        <SealTag x={238} y={104} number="H 048261" />
      </CloseUp>
    </svg>
  );
}

/** A help article's drawing, with what it shows said under it. */
export function HelpPicture({ kind, caption }: { kind: HelpPictureKind; caption: string }) {
  return (
    <figure class="guide__fig">
      {kind === 'shelf' ? <Shelf /> : kind === 'bag-seal' ? <BagSeal /> : <LoadSeal />}
      <figcaption class="guide__cap">{caption}</figcaption>
    </figure>
  );
}
