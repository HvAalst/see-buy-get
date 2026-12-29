import type { JSX } from 'preact';
import type { ErrorIconName } from '../../lib/sbg/errors';

/**
 * Monoline icon set. Stroke-only, `currentColor`, stroke-width 1.9 — they inherit the
 * colour of whatever they sit in, so an icon can never drift off-palette.
 *
 * NO EMOJI IS EVER USED AS A UI ICON — with no exception for server-driven content. Emoji
 * render in a different typeface and a different palette on every device, are read aloud by
 * screen readers as their CLDR name, and the newer ones (the ID-card glyph is Unicode 14) are
 * plain tofu on the cheap Androids this product targets. Every icon slot in the app is typed
 * `IconName`, so a glyph cannot reach one even by accident.
 *
 * `IconName` is a superset of `ErrorIconName` by construction, and `PATHS` below is a total
 * `Record<IconName, …>` — together they make "an error asked for a symbol that does not
 * exist" a compile error rather than a blank box on a driver's phone.
 */
export type IconName =
  | ErrorIconName // wallet, lock, keypad, camera, search, pin, clock, scale, block, box, key, edit, offline, refresh, warning
  | 'bank'
  | 'chevronRight'
  | 'chevronLeft'
  | 'chevronDown'
  | 'chevronUp'
  | 'arrowLeft'
  | 'arrowUp'
  | 'scan'
  | 'route'
  | 'repeat'
  | 'home'
  | 'truck'
  | 'parcel'
  | 'bike'
  | 'check'
  | 'speaker'
  | 'speakerOff'
  | 'close'
  | 'badge'
  | 'printer'
  // 2026-12-22 — a paper to read: the consignment note, an invoice, a manifest (a pencil said "change it").
  | 'paper'
  | 'weight'
  | 'power'
  | 'trash'
  | 'pause'
  | 'play'
  | 'star'
  | 'person'
  | 'bag'
  | 'send'
  | 'grid'
  | 'bell'
  | 'filter'
  | 'settings'
  | 'mail'
  | 'chat'
  | 'phone'
  | 'info'
  // The help's light-or-dark switch (2026-10-22).
  | 'moon'
  | 'sun'
  // The legs of a journey (2026-10-29): a truck is already here; a train, a ship and a plane join it.
  | 'train'
  | 'ship'
  | 'plane'
  // A firm's website, in the logistics directory (2026-10-30).
  | 'globe'
  // Help, in the bar a person sees before they are signed in (2026-11-02, SignedOutBar.tsx).
  | 'help'
  // "Add new route" (2026-12-03): the sign for adding one more to a list.
  | 'plus'
  | 'minus'
  // A file to take with you: a spreadsheet, a template, your own data (2026-12-23, every link has its sign).
  | 'download'
  // Beside the message field (2026-12-23, ChatIcon.tsx): a picture from the gallery, and a voice message.
  | 'image'
  | 'mic'
  // A television or a computer that shows a board by itself, and the whole of it for the board (2026-12-24, shared/tv/).
  | 'tv'
  | 'expand'
  // What was counted, drawn as bars: your own numbers (2026-12-27, shared/numbers/).
  | 'bars'
  // What is over and only looked back at, behind a link (2026-12-27, PastLink.tsx): a clock running back.
  | 'history'
  // Words to paste elsewhere: a key, a link (CopyButton.tsx).
  | 'copy'
  // A border post, on the map of where goods are cleared (2026-12-28, ClearancePlaceSheet.tsx): a barrier across the road.
  | 'barrier'
  // Somebody of ours looking along, who changes nothing (2026-12-29, apps/partner/screens/LookScreens.tsx).
  | 'eye';

const PATHS: Record<IconName, JSX.Element> = {
  barrier: <path d="M5 20.5V8m-2 12.5h4M3 8h18v4H3V8Zm5 0-2 4m7-4-2 4m7-4-2 4" />,
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  chevronRight: <path d="m9 5 7 7-7 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  tv: <path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 15.5v-9A1.5 1.5 0 0 1 4.5 5ZM8 20.5h8" />,
  expand: <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />,
  minus: <path d="M5 12h14" />,
  bars: <path d="M4 20.5h16M7 17v-5M12 17V5M17 17V9" />,
  chevronLeft: <path d="m15 5-7 7 7 7" />,
  download: <path d="M12 4v11m0 0-5-5m5 5 5-5M5 20h14" />,
  copy: <path d="M9.5 8.5h9A1.5 1.5 0 0 1 20 10v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 8 19v-9a1.5 1.5 0 0 1 1.5-1.5ZM5 15.5A1.5 1.5 0 0 1 3.8 14V5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 15.8 5" />,
  // The account drop-down's own arrow, and the same stroke turned through a right angle.
  chevronDown: <path d="m5 9 7 7 7-7" />,
  chevronUp: <path d="m5 15 7-7 7 7" />,
  arrowLeft: <path d="M20 12H4m0 0 6-6m-6 6 6 6" />,
  arrowUp: <path d="M12 20V4.6m0 0-6.4 6.4M12 4.6 18.4 11" />,
  scan: <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M4 16v2.5A1.5 1.5 0 0 0 5.5 20H8m8-16h2.5A1.5 1.5 0 0 1 20 5.5V8m0 8v2.5a1.5 1.5 0 0 1-1.5 1.5H16M7 12h10" />,
  train: (
    <>
      <rect x="6" y="3.5" width="12" height="13" rx="3" />
      <path d="M6 10h12M9.5 13.5h.01M14.5 13.5h.01M9 16.5l-2 4M15 16.5l2 4" />
    </>
  ),
  ship: (
    <>
      <path d="M3.5 14h17l-2.2 4.2a2 2 0 0 1-1.8 1.1H7.5a2 2 0 0 1-1.8-1.1L3.5 14Z" />
      <path d="M7 14V9.5h10V14M10 9.5V6h4v3.5" />
    </>
  ),
  plane: <path d="M21 15.5v-2l-7.5-4.5V4.5a1.5 1.5 0 0 0-3 0V9L3 13.5v2l7.5-2.2V18l-2 1.5V21l3.5-1 3.5 1v-1.5l-2-1.5v-4.7l7.5 2.2Z" />,
  globe: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-9 9h18M12 3c2.4 2.6 3.6 5.6 3.6 9s-1.2 6.4-3.6 9c-2.4-2.6-3.6-5.6-3.6-9S9.6 5.6 12 3Z" />,
  route: (
    <>
      <circle cx="6" cy="6" r="2.4" />
      <circle cx="18" cy="18" r="2.4" />
      <path d="M6 8.6v3.9a3 3 0 0 0 3 3h4a3 3 0 0 1 3 3" />
    </>
  ),
  box: <path d="m21 8-9-5-9 5 9 5 9-5ZM3 8v8l9 5 9-5V8M12 13v8" />,
  repeat: <path d="M4 9a8 8 0 0 1 13.9-3.1L20 8m0 7a8 8 0 0 1-13.9 3.1L4 16m16-12v4h-4M4 20v-4h4" />,
  home: <path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19v-8.5ZM9.5 20.5v-6h5v6" />,
  truck: (
    <>
      <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H14v10H4.5A1.5 1.5 0 0 1 3 14.5v-7ZM14 9.5h3.6l2.4 3V16h-6" />
      <circle cx="7.5" cy="18" r="1.9" />
      <circle cx="17" cy="18" r="1.9" />
    </>
  ),
  /* Two wheels, a diamond frame, handlebars and a saddle. The home tab used the truck for everybody, which
     is the same "My van" problem in a glyph: a courier on a bicycle should see their own machine there.
     Wheels at the truck's r=1.9 scaled up to 3.4, so the two icons sit at the same visual weight. */
  bike: (
    <>
      <circle cx="5.6" cy="16.4" r="3.4" />
      <circle cx="18.4" cy="16.4" r="3.4" />
      <path d="M5.6 16.4h4.1l4-7.1 4.7 7.1M9.7 16.4 14 9.3m-1.1 0h3.2M8 9.3h3.4" />
    </>
  ),
  check: <path d="m5 12.6 4.6 4.6L19 7.5" />,
  paper: (
    <>
      <path d="M6 3.6h8.2L18.5 8v12.4H6z" />
      <path d="M14 3.8V8.2h4.4M9 12h6.4M9 15.8h6.4" />
    </>
  ),
  // A desk printer: the paper going in at the top, the body, and the sheet coming out at the front.
  printer: (
    <>
      <path d="M7 9V3.6h10V9" />
      <path d="M7 17.5H5.2A2.2 2.2 0 0 1 3 15.3v-4.1A2.2 2.2 0 0 1 5.2 9h13.6A2.2 2.2 0 0 1 21 11.2v4.1a2.2 2.2 0 0 1-2.2 2.2H17" />
      <path d="M7 14h10v6.4H7z" />
    </>
  ),
  speaker: <path d="M4 9.5h3.2L12 5.5v13L7.2 14.5H4a.9.9 0 0 1-.9-.9v-3.2a.9.9 0 0 1 .9-.9ZM15.6 9.2a4 4 0 0 1 0 5.6M18.2 6.6a7.6 7.6 0 0 1 0 10.8" />,
  speakerOff: <path d="M4 9.5h3.2L12 5.5v13L7.2 14.5H4a.9.9 0 0 1-.9-.9v-3.2a.9.9 0 0 1 .9-.9ZM16 10l4 4m0-4-4 4" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  refresh: <path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4h-4" />,
  offline: <path d="M3 3l18 18M8.6 15.4a4.8 4.8 0 0 1 6.1-.6M5 12a9.6 9.6 0 0 1 3.2-2.1m3-.7a9.6 9.6 0 0 1 7.8 2.8M2 8.6a15 15 0 0 1 5-3M12 19h.01" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M12 7.4V12l3 1.9" />
    </>
  ),
  history: (
    <>
      <path d="M4.6 8.2A8.4 8.4 0 1 1 3.6 12M4.2 4v4.4h4.4" />
      <path d="M12 7.4V12l3 1.9" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s6.4-5.3 6.4-10.2A6.4 6.4 0 0 0 5.6 10.8C5.6 15.7 12 21 12 21Z" />
      <circle cx="12" cy="10.6" r="2.4" />
    </>
  ),
  weight: <path d="M8.6 7.4h6.8l2.6 12.1H6L8.6 7.4ZM9.6 7.4a2.4 2.4 0 1 1 4.8 0" />,
  power: <path d="M12 4v8M7.4 6.9a7.4 7.4 0 1 0 9.2 0" />,
  star: <path d="m12 4.4 2.3 4.9 5.2.7-3.8 3.7.9 5.3L12 16.5 7.4 19l.9-5.3-3.8-3.7 5.2-.7L12 4.4Z" />,
  person: (
    <>
      <circle cx="12" cy="8.2" r="3.6" />
      <path d="M4.8 20a7.2 7.2 0 0 1 14.4 0" />
    </>
  ),
  /** A parcel: a box with its tape across the top — a business's parcels (2026-10-29), apart from containers (`box`). */
  parcel: (
    <>
      <path d="M4 7.5 12 4l8 3.5v9L12 20l-8-3.5v-9Z" />
      <path d="M4 7.5 12 11l8-3.5M12 11v9M8 5.8l8 3.5v3" />
    </>
  ),
  bag: (
    <>
      <path d="M6.2 8.2h11.6l-1.1 11a1.6 1.6 0 0 1-1.6 1.4H8.9a1.6 1.6 0 0 1-1.6-1.4l-1.1-11Z" />
      <path d="M8.9 8.2V6.6a3.1 3.1 0 0 1 6.2 0v1.6" />
    </>
  ),
  send: <path d="M20.4 3.6 3.6 10.3l7 2.6 2.6 7 7.2-16.3ZM10.6 12.9l4.6-4.6" />,
  grid: (
    <>
      <rect x="3.6" y="3.6" width="7" height="7" rx="1.5" />
      <rect x="13.4" y="3.6" width="7" height="7" rx="1.5" />
      <rect x="3.6" y="13.4" width="7" height="7" rx="1.5" />
      <rect x="13.4" y="13.4" width="7" height="7" rx="1.5" />
    </>
  ),
  bell: <path d="M6.4 10a5.6 5.6 0 0 1 11.2 0c0 4.2 1.4 6 1.4 6H5s1.4-1.8 1.4-6ZM10 19.4a2.2 2.2 0 0 0 4 0" />,
  // Settings as two sliders: a cog's teeth close up into a blob at 20px on a cheap screen, and these do not.
  settings: (
    <>
      <path d="M4 7.5h8.6m4.8 0H20M4 16.5h2.6m4.8 0H20" />
      <circle cx="15" cy="7.5" r="2.4" />
      <circle cx="9" cy="16.5" r="2.4" />
    </>
  ),
  // 2026-12-22 — a speech bubble: the Send app's Messages tab.
  chat: <path d="M5.5 5h13A1.5 1.5 0 0 1 20 6.5v8a1.5 1.5 0 0 1-1.5 1.5H11l-4.5 3.5V16h-1A1.5 1.5 0 0 1 4 14.5v-8A1.5 1.5 0 0 1 5.5 5Z" />,
  mail: <path d="M4.5 6h15A1.5 1.5 0 0 1 21 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5v-9A1.5 1.5 0 0 1 4.5 6Zm-1.1 1 8.6 6.2L20.6 7" />,
  phone: (
    <>
      <path d="M8.5 3h7a1.5 1.5 0 0 1 1.5 1.5v15a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5v-15A1.5 1.5 0 0 1 8.5 3Z" />
      <path d="M11 17.8h2" />
    </>
  ),
  // A circled i. Drawn as a ring plus a dot and a stem so it reads at 16px without a filled glyph.
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5" />
      <path d="M12 7.6v.1" />
    </>
  ),
  // The info mark's circle, with a question in it: help, not a fact about the thing beside it.
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.4a2.5 2.5 0 0 1 4.9.7c0 1.7-2.5 2.1-2.5 3.9" />
      <path d="M12 16.9v.1" />
    </>
  ),
  filter: <path d="M4 7h11m3 0h2M4 17h2m3 0h11M14 4.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8ZM7 14.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8Z" />,
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </>
  ),

  /* --- symbols an error presentation can ask for (ErrorIconName) ----------- */

  // 2026-12-29 — a bank: its roof, its columns and the step they stand on.
  bank: (
    <>
      <path d="M4 9.6 12 4.6l8 5H4Z" />
      <path d="M6.6 12.4v4.4M12 12.4v4.4M17.4 12.4v4.4M4.4 19.6h15.2" />
    </>
  ),
  wallet: (
    <>
      <path d="M4 8.6a2 2 0 0 1 2-2h11.4a2 2 0 0 1 2 2v8.8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8.6Z" />
      <path d="M19.4 11.4h-3.2a1.7 1.7 0 0 0 0 3.4h3.2" />
    </>
  ),
  lock: (
    <>
      <path d="M5.7 11.4h12.6v7.8a1.5 1.5 0 0 1-1.5 1.5H7.2a1.5 1.5 0 0 1-1.5-1.5v-7.8Z" />
      <path d="M8.5 11.4V8.1a3.5 3.5 0 0 1 7 0v3.3M12 15v2.2" />
    </>
  ),
  keypad: (
    <>
      <path d="M6.4 3.6h11.2a2 2 0 0 1 2 2v12.8a2 2 0 0 1-2 2H6.4a2 2 0 0 1-2-2V5.6a2 2 0 0 1 2-2Z" />
      <path d="M8.6 8.4h.01M12 8.4h.01M15.4 8.4h.01M8.6 12h.01M12 12h.01M15.4 12h.01M8.6 15.6h.01M12 15.6h.01" />
    </>
  ),
  camera: (
    <>
      <path d="M3.4 9.4a1.9 1.9 0 0 1 1.9-1.9h2.2l1.3-2h6.4l1.3 2h2.2a1.9 1.9 0 0 1 1.9 1.9v8a1.9 1.9 0 0 1-1.9 1.9H5.3a1.9 1.9 0 0 1-1.9-1.9v-8Z" />
      <circle cx="12" cy="13.2" r="3.3" />
    </>
  ),
  image: (
    <>
      <rect x="3.6" y="5" width="16.8" height="14" rx="2" />
      <circle cx="8.6" cy="9.8" r="1.5" />
      <path d="m4.2 17.2 4.6-4.4 3 2.8 3.6-4 4.6 4.8" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3.4" width="6" height="11" rx="3" />
      <path d="M5.6 11.4a6.4 6.4 0 0 0 12.8 0M12 17.8v2.8M8.8 20.6h6.4" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.4" />
      <path d="m15.7 15.7 4.3 4.3" />
    </>
  ),
  scale: <path d="M12 5.2v14.2M8 19.4h8M6 8.8h12M6 8.8 3.2 14.6h5.6L6 8.8ZM18 8.8l-2.8 5.8h5.6L18 8.8Z" />,
  block: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <path d="m6.1 6.1 11.8 11.8" />
    </>
  ),
  key: (
    <>
      <circle cx="8.2" cy="15.8" r="3.7" />
      <path d="m10.9 13.2 8.1-8.1M16.9 7.2l2.2 2.2M14.7 9.4l2.2 2.2" />
    </>
  ),
  edit: (
    <>
      <path d="M4.6 19.4v-3.6L15.9 4.5a2.2 2.2 0 0 1 3.1 3.1L7.7 19.4H4.6Z" />
      <path d="m14.4 6 3.6 3.6" />
    </>
  ),
  warning: (
    <>
      <path d="M10.7 4.8a1.5 1.5 0 0 1 2.6 0l7.4 13.3a1.5 1.5 0 0 1-1.3 2.2H4.6a1.5 1.5 0 0 1-1.3-2.2L10.7 4.8Z" />
      <path d="M12 9.8v4.4M12 17.4h.01" />
    </>
  ),
  // 2026-12-21 — a route's own actions, each with its sign (the owner: "add an icon to the delete link etc.").
  trash: <path d="M4.5 6.8h15M9.6 6.8V4.9a1 1 0 0 1 1-1h2.8a1 1 0 0 1 1 1v1.9M6.4 6.8l.9 12.1a1.4 1.4 0 0 0 1.4 1.3h6.6a1.4 1.4 0 0 0 1.4-1.3l.9-12.1M10.2 10.8v5.6M13.8 10.8v5.6" />,
  pause: <path d="M9 5.5v13M15 5.5v13" />,
  play: <path d="M7.5 5.2v13.6a.6.6 0 0 0 .9.5l10.6-6.8a.6.6 0 0 0 0-1L8.4 4.7a.6.6 0 0 0-.9.5Z" />,
  badge: (
    <>
      <path d="M4.6 6.4h14.8a1.8 1.8 0 0 1 1.8 1.8v9.4a1.8 1.8 0 0 1-1.8 1.8H4.6a1.8 1.8 0 0 1-1.8-1.8V8.2a1.8 1.8 0 0 1 1.8-1.8Z" />
      <circle cx="8.8" cy="11.4" r="2" />
      <path d="M5.6 16.2a3.7 3.7 0 0 1 6.4 0M14.6 10.6h4.2M14.6 14h3.2" />
    </>
  ),
};

export interface IconProps {
  name: IconName;
  /** Pixel box; 24 by default. Never smaller than 18 on a tappable control. */
  size?: number;
  class?: string;
  /** Give a label only when the icon is the sole meaning; otherwise it stays aria-hidden. */
  label?: string;
}

/** 2026-12-22 — the icons that point along the line of reading: mirrored when the page reads right to left (Arabic). */
const ALONG_THE_LINE: ReadonlySet<IconName> = new Set<IconName>(['chevronRight', 'chevronLeft', 'arrowLeft']);

export function Icon({ name, size = 24, class: cls, label }: IconProps) {
  return (
    <svg
      class={cls}
      data-along={ALONG_THE_LINE.has(name) ? '' : undefined}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.9"
      stroke-linecap="round"
      stroke-linejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : 'true'}
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
