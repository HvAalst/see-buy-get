/**
 * THE DESIGN SYSTEM'S COLOURS, FOR CODE THAT CANNOT READ A STYLESHEET (2026-12-03 — the owner: "make the changes as
 * recommended", after a lane on the map was found drawn in an orange, a blue and a brown of its own).
 *
 * A line on a map (the map takes its colour as a value), a page printed in a window of its own, the brand mark, a drawing
 * in the help: none of them reads tokens.css. Each colour here is the value tokens.css sets for the setting of the same
 * name, and src/shared/colours.test.ts fails the moment one drifts from it. A colour code written anywhere else in the
 * code is refused by the same test, so a new one comes here, or into tokens.css, first.
 */
export const PALETTE = {
  navy: '#000963',
  blue: '#4c46e0',
  org: '#fb6200',
  'org-ink': '#b54600',
  sand: '#ffb98c',
  signal: '#afafb0',
  tx: '#14181f',
  tx2: '#4a5261',
  tx3: '#646b78',
  bd: '#c9cfd7',
  ok: '#2e7d32',
  dang: '#d01f1f',
  'warn-ink': '#8a3b00',
  /** The console's dark ground (apps/tower/dark.css), for the browser's own bar around the page. */
  night: '#141821',
} as const;

/**
 * A shelf's ten column colours (SHELF_COLORS in shelfSlot.ts), as tokens.css sets them (--shelf-red, --shelf-red-tint …):
 * the ink of the band on the printed label and of the rail in the help's drawing, and the tint of the places under it.
 * Never told apart by colour alone: each column carries its letter and its colour's name.
 */
export const SHELF: Readonly<Record<string, { ink: string; tint: string }>> = {
  Red: { ink: '#d93a3f', tint: '#fde2e1' },
  Orange: { ink: '#ee8130', tint: '#fde6d2' },
  Amber: { ink: '#f0bd1f', tint: '#fdf1cc' },
  Green: { ink: '#2f9e5b', tint: '#d9f2e0' },
  Teal: { ink: '#1d9a94', tint: '#d2f0ee' },
  Blue: { ink: '#2f6fdc', tint: '#dbe8fd' },
  Indigo: { ink: '#4b46c8', tint: '#e4e2fb' },
  Violet: { ink: '#8a45cf', tint: '#eddcfb' },
  Pink: { ink: '#d9488f', tint: '#fbdcec' },
  Brown: { ink: '#8a5a33', tint: '#ece0d6' },
};

/**
 * Colours for DATA on a map, and only there: no screen and no sheet takes them, so tokens.css has none of them.
 *
 * 2026-12-03 — the owner is colour blind, as is about one man in twelve. Each set below is chosen so that its colours stay
 * apart for every kind of colour blindness (red-blind, green-blind, blue-blind) as the map shows them — laid see-through
 * (MAP_FILL) over the map's land — and src/shared/colours.test.ts measures it. A colour is still never the only way a
 * map says a thing: its key names each one in words beside it, and hovering a zone says it.
 */
export const CHART = {
  /** How far a zone's shops are from a hub: within reach, far (within twice that), too far. Blue, orange, deep red. */
  coverage: { near: '#1f78b4', far: '#e69f00', too_far: '#b2182b' },
  /** How much is sent from a zone, least to most: five steps from pale to deep, each darker than the one before. */
  demand: ['#e3e7f7', '#b8c2ec', '#8796db', '#5566c4', '#2d3c9e'],
  /**
   * Groups of zones told apart on one map, in the order a country lists them: the first three (most countries have
   * urban, rural and remote) as far apart as colours can be, each next one as far as it can be from those before.
   */
  groups: ['#ddbb88', '#1100ee', '#33ccff', '#990033', '#773399', '#118877', '#6666ff', '#ff99bb'],
} as const;

/** How see-through a zone's fill lies on the map: the street map shows through it, and its colour still reads. */
export const MAP_FILL = { rest: 0.5, chosen: 0.65 } as const;

/**
 * The help's drawings (shared/guide/HelpPicture.tsx): the things in them in shades of their own — the drawing's ground, the
 * cardboard of a parcel, a sack, a container, the steel of its bars, a shelf's wood — and the one yellow of what a person
 * reads (a seal's tag). Their line, a shelf's rails and a seal's wire are the design system's (PALETTE, SHELF).
 */
export const DRAWING = {
  ground: '#f6f4ef',
  shadow: '#ddd6c6',
  shelfTop: '#e9e3d6',
  shelfSide: '#d8d0bf',
  boxTop: '#e3bd8c',
  boxSide: '#b98a55',
  boxFront: '#d3a570',
  boxEdge: '#8a6238',
  boxTape: '#f3e2c7',
  sackFront: '#c9a876',
  sackSide: '#a98858',
  sackTop: '#dcc096',
  containerSide: '#3f6fa8',
  containerTop: '#6f97c8',
  containerDoors: '#4f81bd',
  steel: '#dfe6ee',
  tag: '#f2c230',
} as const;

/** A colour part of the way from one to another (0: the first, 1: the second) — a shade drawn from two of the palette's. */
export function between(from: string, to: string, part: number): string {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [a, b] = [rgb(from), rgb(to)];
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * part).toString(16).padStart(2, '0')).join('');
}
