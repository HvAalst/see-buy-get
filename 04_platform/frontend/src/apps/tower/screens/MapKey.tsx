import { MAP_FILL } from '../../../shared/palette';
import { CROSS, PIN_LOOK, type PinKind } from '../mapMarks';

/** One line of a map's key: a fill with its word, a hub's mark with its word, or a scale from one word to another. */
export type KeyItem =
  | { kind: 'fill'; colour: string; label: string }
  | { kind: 'pin'; pin: PinKind; label: string }
  | { kind: 'scale'; colours: readonly string[]; from: string; to: string };

/**
 * A MAP'S KEY, DRAWN (2026-12-03 — the owner is colour blind): each colour and mark the map uses, drawn as the map draws
 * it — a fill as see-through as on the map, a hub's mark from mapMarks.ts — with its word beside it. The key never names
 * a colour: it shows it next to what it means.
 */
export function MapKey({ items }: { items: KeyItem[] }) {
  return (
    <ul class="twr-mapkey">
      {items.map((it, i) => (
        <li key={i} class="twr-mapkey__item">
          {it.kind === 'fill' ? (
            <>
              <span class="twr-mapkey__fill" aria-hidden="true">
                <i style={{ background: it.colour, opacity: MAP_FILL.rest }} />
              </span>
              {it.label}
            </>
          ) : it.kind === 'pin' ? (
            <>
              <PinMark pin={it.pin} />
              {it.label}
            </>
          ) : (
            <>
              {it.from}
              <span class="twr-mapkey__scale" aria-hidden="true">
                {it.colours.map((c) => (
                  <span key={c} class="twr-mapkey__fill">
                    <i style={{ background: c, opacity: MAP_FILL.rest }} />
                  </span>
                ))}
              </span>
              {it.to}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

function PinMark({ pin }: { pin: PinKind }) {
  if (pin === 'down') {
    return (
      <svg class="twr-mapkey__pin" viewBox={`0 0 ${CROSS.size} ${CROSS.size}`} aria-hidden="true">
        <path d={CROSS.path} stroke={CROSS.edge} stroke-width="7" stroke-linecap="round" />
        <path d={CROSS.path} stroke={CROSS.ink} stroke-width="3.5" stroke-linecap="round" />
      </svg>
    );
  }
  const look = PIN_LOOK[pin];
  return (
    <svg class="twr-mapkey__pin" viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="14" cy="14" r={look.radius} fill={look.fillColor} fill-opacity={look.fillOpacity} stroke={look.color} stroke-width={look.weight} stroke-dasharray={look.dashArray} />
    </svg>
  );
}
