import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { GeoPoint } from '../geo';
import { useT } from '../i18n';
import { endsBody, heldSaid, isEmpty, offeredZones, straightKm, zoneSaid, type LineEnd, type LineEndsBody, type LineReach, type LineRow, type LineSide, type LineZoneReads, type LineZones } from '../lineZones';
import { Button } from './Button';
import { Note } from './ErrorNote';
import { Icon } from './Icon';
import { LineZoneSheet } from './LineZoneSheet';
import { PlaceMap } from './PlaceMap';
import { Sheet } from './Sheet';
import './mapsheet.css';

/** Our shops and hubs, read once for the screen (its two ends and its lists), and again where it failed. */
export interface LineZonesHeld {
  list: LineZones | null | 'failed';
  reload: () => void;
}
export function useLineZones(read: LineZoneReads['all'], ready: boolean): LineZonesHeld {
  const [list, setList] = useState<LineZonesHeld['list']>(null);
  const reading = useRef(read);
  reading.current = read;
  const alive = useRef(true);
  const reload = useCallback(() => {
    setList(null);
    void reading
      .current()
      .catch(() => null)
      .then((got) => {
        if (alive.current) setList(got ?? 'failed');
      });
  }, []);
  useEffect(() => {
    alive.current = true;
    if (ready) reload();
    return () => {
      alive.current = false;
    };
  }, [ready]);
  return { list, reload };
}

/** The words of an end, the same in both apps: where the line starts, where it ends. */
const TITLE = { origin: 'linezone.fromTitle', dest: 'linezone.toTitle' } as const;

export interface LineEndFieldProps {
  side: LineSide;
  /** The question, for a screen reader: its label stands above it, in the app's own look. */
  label: string;
  value: LineEnd;
  onChange: (end: LineEnd) => void;
  /** The zone of the other end: not offered here, a line runs between two. */
  other?: string;
  held: LineZonesHeld;
  at: LineZoneReads['at'];
  countries: string[];
}

/**
 * One end of a line on a form: what is chosen with how many of ours are there, or the button that opens the map and, one tap each, the
 * zones we are in. Nothing is typed.
 */
export function LineEndField({ side, label, value, onChange, other, held, at, countries }: LineEndFieldProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  /** Of a place chosen on the map where nobody of ours is: its town. A zone we are in says it itself. */
  const [near, setNear] = useState<{ zone: string; near?: string } | null>(null);
  const list = held.list && held.list !== 'failed' ? held.list : null;
  const zone = value.zone ? list?.zones.find((z) => z.zone === value.zone) : undefined;
  const offered = list && !value.zone ? offeredZones(list.zones, countries, other ? [other] : []) : [];
  const said = zone ?? { zone: value.zone, near: near?.zone === value.zone ? near.near : undefined, shops: 0, hubs: 0 };

  return (
    <div class="lineend" role="group" aria-label={label} data-line-end={side}>
      {value.zone ? (
        <div class="placechosen">
          <Icon name={list && isEmpty(said) ? 'info' : 'pin'} size={22} />
          <div class="placechosen__words">
            <strong class="placechosen__name">
              <bdi>{zoneSaid(said)}</bdi>
            </strong>
            {!list ? null : isEmpty(said) ? <span class="hint">{`${t('linezone.empty')} ${t('linezone.emptyWhy')}`}</span> : <span class="hint">{heldSaid(t, said)}</span>}
            <Button variant="link" icon="pin" onClick={() => setOpen(true)}>
              {t('linezone.change')}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <Button variant="outline" icon="pin" chevron={false} onClick={() => setOpen(true)}>
            {t('linezone.choose')}
          </Button>
          {offered.length ? (
            <>
              <p class="hint">{t('linezone.offered')}</p>
              <div class="lineend__zones">
                {offered.map((z) => (
                  <button key={z.zone} type="button" class="chip chip--tap" onClick={() => onChange({ zone: z.zone, pin: z.centre })}>
                    <bdi>{zoneSaid(z)}</bdi>
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </>
      )}
      <LineZoneSheet
        open={open}
        onClose={() => setOpen(false)}
        title={t(TITLE[side])}
        searchId={`line-${side}-search`}
        list={held.list}
        onReload={held.reload}
        at={at}
        chosen={value.zone ? value : null}
        onChoose={(end, z) => {
          setNear({ zone: end.zone, near: z.near });
          onChange(end);
        }}
        countries={countries}
      />
    </div>
  );
}

/** A line between its two ends, on a map — and, as with every pair of places we draw, said to be no road (PlaceMapLine). */
export function LineOnMap({ from, to, tall = false }: { from: { zone: string; point: GeoPoint }; to: { zone: string; point: GeoPoint }; tall?: boolean }) {
  const t = useT();
  const words = { from: from.zone, to: to.zone };
  return (
    <div class="lineonmap">
      <PlaceMap
        tall={tall}
        label={t('linezone.map', words)}
        lines={[{ id: 'line', label: t('linezone.map', words), from: from.point, to: to.point, weight: 0.6 }]}
        pins={[
          { id: 'origin', label: from.zone, point: from.point },
          { id: 'dest', label: to.zone, point: to.point },
        ]}
        maxZoom={13}
      />
      <p class="hint">{t('linezone.straight', { km: Math.max(1, straightKm(from.point, to.point)) })}</p>
    </div>
  );
}

/** On the form, once both ends are known: the line as it would run. */
export function LinePreview({ origin, dest }: { origin: LineEnd; dest: LineEnd }) {
  if (!origin.zone || !dest.zone || origin.zone === dest.zone || !origin.pin || !dest.pin) return null;
  return <LineOnMap from={{ zone: origin.zone, point: origin.pin }} to={{ zone: dest.zone, point: dest.pin }} />;
}

/**
 * A LINE THAT IS THERE, IN A LIST: an end where nobody of ours is said as what it is — no parcel ever goes on that line — with the way to
 * put it right where the reader may, and the line on the map. For a fleet's own lines and for the console's.
 */
export function LineReachTools({
  line,
  reach,
  held,
  at,
  countries,
  onChange,
}: {
  line: LineRow;
  reach: LineReach;
  held: LineZonesHeld;
  at: LineZoneReads['at'];
  countries: string[];
  /** The change sent: the server's sentence where it was refused, null where it was made. */
  onChange: (corridorId: string, body: LineEndsBody) => Promise<string | null>;
}) {
  const t = useT();
  const [seen, setSeen] = useState(false);
  const [placing, setPlacing] = useState<LineSide | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const zoneOf = (side: LineSide) => (side === 'origin' ? line.originZone : line.destZone);
  const sides = ['origin', 'dest'] as const;
  const empty = sides.filter((s) => isEmpty(reach[s]));
  const fixable = empty.filter((s) => reach[s].mayChange);
  const { origin, dest } = reach;

  const change = async (side: LineSide, end: LineEnd) => {
    setBusy(true);
    setFailed(null);
    const refused = await onChange(line.corridorId, endsBody(side, end));
    setBusy(false);
    setFailed(refused);
  };

  return (
    <div class="linereach">
      {empty.map((s) => (
        <Note
          key={s}
          tone="info"
          icon="info"
          title={t('linezone.nobody', { zone: zoneOf(s) })}
          detail={t(reach[s].mayChange ? 'linezone.nobodyFix' : 'linezone.nobodyAsk')}
        />
      ))}
      {failed ? <Note tone="warn" icon="warning" title={failed} /> : null}
      <div class="linereach__links">
        {fixable.map((s) => (
          <Button key={s} variant="link" icon="edit" busy={busy} onClick={() => setPlacing(s)}>
            {t('linezone.fix', { zone: zoneOf(s) })}
          </Button>
        ))}
        {origin.point && dest.point ? (
          <Button variant="link" icon="pin" onClick={() => setSeen(true)}>
            {t('linezone.see')}
          </Button>
        ) : null}
      </div>

      {origin.point && dest.point ? (
        <Sheet open={seen} onClose={() => setSeen(false)} title={line.name}>
          <LineOnMap from={{ zone: line.originZone, point: origin.point }} to={{ zone: line.destZone, point: dest.point }} tall />
          {sides.map((s) => (
            <div key={s} class="placechosen linereach__end">
              <Icon name={isEmpty(reach[s]) ? 'info' : 'pin'} size={22} />
              <div class="placechosen__words">
                <span class="placechosen__label">{t(TITLE[s])}</span>
                <strong class="placechosen__name">
                  <bdi>{zoneSaid({ zone: zoneOf(s), near: reach[s].near })}</bdi>
                </strong>
                <span class="hint">{isEmpty(reach[s]) ? t('linezone.empty') : heldSaid(t, reach[s])}</span>
                {reach[s].mayChange ? (
                  <Button
                    variant="link"
                    icon="pin"
                    busy={busy}
                    onClick={() => {
                      setSeen(false);
                      setPlacing(s);
                    }}
                  >
                    {t('linezone.change')}
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </Sheet>
      ) : null}

      <LineZoneSheet
        open={placing !== null}
        onClose={() => setPlacing(null)}
        title={t(TITLE[placing ?? 'origin'])}
        searchId={`line-${line.corridorId}-search`}
        list={held.list}
        onReload={held.reload}
        at={at}
        chosen={placing ? { zone: zoneOf(placing), pin: reach[placing].point } : null}
        onChoose={(end) => {
          if (placing) void change(placing, end);
        }}
        countries={countries}
      />
    </div>
  );
}
