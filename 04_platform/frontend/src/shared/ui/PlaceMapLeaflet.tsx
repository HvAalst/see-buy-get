import { render } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { compassPoint, framedPoints, HERE_ZOOM, tilesCannotShow, WORLD_VIEW, type PlaceMapPin, type PlaceMapProps } from './PlaceMap';
import { PALETTE } from '../palette';
import { useT } from '../i18n';
import { Icon, type IconName } from './Icon';

/**
 * The real OpenStreetMap tile map — the online half of PlaceMap (G3a). Loaded LAZILY (PlaceMap imports
 * this module only when the user is on the Map view and online), so apps that never open the map — and
 * every offline session — pay nothing for Leaflet or its tiles. Markers are custom divIcons (styled
 * HTML, no external marker PNGs and no emoji), so the map matches the app and the design contract. The
 * props are identical to the dot-plot, so the two are interchangeable.
 *
 * With nothing to frame it looks where it is told (`start`: where the phone is, or what its screen said) — else the whole
 * world, never one country's city for everybody (2026-11-19: it opened on Nairobi for somebody in the Netherlands). With
 * any pin/reference the map fits to the points.
 */

export function PlaceMapLeaflet({ pins = [], lines = [], selectedId, onPick, reference, onDrop, dropped, label, nearest, maxZoom, start, onTilesFail, frame, follow, onFollowEnd, onView }: PlaceMapProps) {
  const t = useT();
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  // 2026-12-26 — the pins, by their id: one that moved is moved, not drawn again. Drawn again every few seconds, a pin under a finger was gone
  // before the tap landed.
  const pinsRef = useRef(new Map<string, { marker: L.Marker; look: string }>());
  const pointOf = useRef(new Map<string, PlaceMapPin['point']>());
  /** Moved by hand since it was last framed: left as it is. */
  const byHand = useRef(false);
  const onFollowEndRef = useRef(onFollowEnd);
  onFollowEndRef.current = onFollowEnd;
  // Keep the latest onPick/onDrop without re-initialising the map — the marker/click effects read these.
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;
  const onViewRef = useRef(onView);
  onViewRef.current = onView;
  const onTilesFailRef = useRef(onTilesFail);
  onTilesFailRef.current = onTilesFail;
  // The coordinate set we last fitted the view to. Re-fitting only when this changes keeps the map from
  // snapping back to the bounds on every selection / parent re-render — which would fight a manual pan or
  // zoom (the array identity of `pins` changes on any parent render even when the coordinates do not).
  const fittedSigRef = useRef<string>('');

  // Init the map once, tear it down on unmount.
  useEffect(() => {
    if (!hostRef.current || mapRef.current) return;
    const first = start ?? WORLD_VIEW;
    const map = L.map(hostRef.current, { zoomControl: true, attributionControl: true }).setView([first.point.lat, first.point.lng], first.zoom);
    // OpenStreetMap's own tiles, at the one address it asks for now (the a/b/c ones are retired), credited with the link
    // to its copyright page, as its tile policy asks — the addresses typed into the Send app are found in the same data.
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    }).addTo(map);
    // 2026-12-09 (w6-hub) — thin data: tiles that do not arrive are a map that cannot be shown, said to the screen once.
    let loaded = 0;
    let failed = 0;
    let told = false;
    tiles.on('tileload', () => void (loaded += 1));
    tiles.on('tileerror', () => {
      failed += 1;
      if (!told && tilesCannotShow(loaded, failed)) {
        told = true;
        onTilesFailRef.current?.();
      }
    });
    map.on('dragstart', () => {
      byHand.current = true;
      onFollowEndRef.current?.();
    });
    const view = () => {
      if (!onViewRef.current) return;
      const b = map.getBounds();
      const size = map.getSize();
      if (size.x > 0 && size.y > 0) onViewRef.current({ south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast(), width: size.x, height: size.y });
    };
    if (onViewRef.current) {
      map.on('moveend', view);
      map.on('resize', view);
      view();
    }
    map.on('click', (e: L.LeafletMouseEvent) => onDropRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    // 2026-11-12 — a map in a sheet that is still sliding up, or a phone turned: Leaflet is told its box changed, or it
    // draws grey tiles where the box grew.
    const host = hostRef.current;
    // A wheel, a pinch, a double tap or the zoom's own buttons: moved by hand as well.
    const hand = (e: Event) => {
      const pinch = 'touches' in e && (e as TouchEvent).touches.length > 1;
      const zoom = e.type === 'click' && Boolean((e.target as Element | null)?.closest?.('.leaflet-control-zoom'));
      if (pinch || zoom || e.type === 'wheel' || e.type === 'dblclick') byHand.current = true;
    };
    for (const kind of ['wheel', 'dblclick', 'touchstart', 'click']) host.addEventListener(kind, hand, { passive: true });
    const watch = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => map.invalidateSize()) : null;
    watch?.observe(host);
    return () => {
      watch?.disconnect();
      for (const kind of ['wheel', 'dblclick', 'touchstart', 'click']) host.removeEventListener(kind, hand);
      map.remove();
      pinsRef.current.clear();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  // (Re)draw markers + fit the view whenever the points change.
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    const points: L.LatLngExpression[] = [];
    /*
     * The lanes go down FIRST, so a marker is never hidden under a stroke, and each one is a straight
     * segment between two ends — see PlaceMapLine: this is a pair of places, not the road between them.
     * Leaflet draws a geodesic-looking line across a Mercator projection, which over a few hundred
     * kilometres is visually a straight line, and that is honest here: it claims a relationship between
     * two dots and nothing about what lies between.
     */
    for (const lane of lines) {
      const on = lane.id === selectedId;
      const line = L.polyline(
        [
          [lane.from.lat, lane.from.lng],
          [lane.to.lat, lane.to.lng],
        ],
        {
          color: on ? PALETTE.org : lane.tone === 'warn' ? PALETTE['warn-ink'] : PALETTE.blue,
          weight: on ? 4 : 1.5 + (lane.weight ?? 0) * 3,
          opacity: on ? 1 : 0.65,
          // A lane that went quiet is a broken line, not only another colour (2026-12-03).
          ...(lane.tone === 'warn' && !on ? { dashArray: '6 5' } : {}),
        },
      );
      line.bindTooltip(lane.label, { sticky: true });
      line.on('click', (e: L.LeafletMouseEvent) => {
        // Stopped, or the map's own click handler reads it as a drop on an empty patch of map.
        L.DomEvent.stop(e);
        onPickRef.current?.(lane.id);
      });
      line.addTo(layer);
      points.push([lane.from.lat, lane.from.lng], [lane.to.lat, lane.to.lng]);
    }
    const gone = new Set(pinsRef.current.keys());
    pointOf.current = new Map(pins.map((p) => [p.id, p.point]));
    for (const pin of pins) {
      const on = pin.id === selectedId;
      const kind = `${pin.tone ?? (on ? 'on' : 'pin')}${pin.tone && on ? '-on' : ''}` as DotKind;
      const way = pin.heading === undefined ? undefined : compassPoint(pin.heading);
      const look = JSON.stringify([kind, way, pin.label, pin.icon]);
      const drawn = pinsRef.current.get(pin.id);
      gone.delete(pin.id);
      points.push([pin.point.lat, pin.point.lng]);
      if (drawn) {
        drawn.marker.setLatLng([pin.point.lat, pin.point.lng]);
        if (drawn.look !== look) drawn.marker.setIcon(dotIcon(kind, pin.label, way, pin.icon));
        drawn.look = look;
        continue;
      }
      // Leaflet stacks markers by how far down the screen they stand; a stop goes beneath them all, whatever its place.
      const marker = L.marker([pin.point.lat, pin.point.lng], { icon: dotIcon(kind, pin.label, way, pin.icon), zIndexOffset: pin.tone === 'stop' ? -1000 : on ? 1000 : 0 });
      marker.on('click', () => {
        // Tapping a pin flies the map in to it (the fit is signature-gated, so this zoom sticks), then
        // hands the tap to the consumer — which opens its detail sheet. A map that follows does it by `follow`.
        const m = mapRef.current;
        const at = pointOf.current.get(pin.id) ?? pin.point;
        if (m && !onFollowEndRef.current && !onViewRef.current) m.flyTo([at.lat, at.lng], Math.max(m.getZoom(), HERE_ZOOM), { duration: 0.5 });
        onPickRef.current?.(pin.id);
      });
      marker.addTo(map);
      pinsRef.current.set(pin.id, { marker, look });
    }
    for (const id of gone) {
      pinsRef.current.get(id)?.marker.remove();
      pinsRef.current.delete(id);
    }
    if (reference) {
      L.marker([reference.lat, reference.lng], { icon: dotIcon('ref', t('common.map.here')) }).addTo(layer);
      points.push([reference.lat, reference.lng]);
    }
    if (dropped) {
      L.marker([dropped.lat, dropped.lng], { icon: dotIcon('dropped', t('common.map.yourPin')) }).addTo(layer);
      points.push([dropped.lat, dropped.lng]);
    }

    // Fit the view ONLY when the set of coordinates actually changed — never on a mere reselection or an
    // unrelated re-render — so the user's manual pan/zoom (and a tap-to-zoom) survives.
    // A picker of shops near a marked place frames that place and its nearest shops, not the whole network (`nearest`).
    const framed: Array<[number, number]> = onView ? [] : (reference || dropped) && nearest ? framedPoints({ pins, reference, dropped, nearest }).map((p) => [p.lat, p.lng]) : (points as Array<[number, number]>);
    // A map somebody watches: framed once, when asked, and when a vehicle comes or goes — never because one moved, and not after
    // it was moved by hand.
    if (frame !== undefined && framed.length) {
      const sig = `${frame}:${pins.filter((p) => p.tone !== 'warn' && p.tone !== 'stop').map((p) => p.id).sort().join('|')}`;
      const asked = !fittedSigRef.current.startsWith(`${frame}:`);
      if (sig === fittedSigRef.current || (byHand.current && !asked) || (follow && !asked)) return;
      fittedSigRef.current = sig;
      byHand.current = false;
      const seen = pins.filter((p) => p.tone !== 'warn').map((p) => [p.point.lat, p.point.lng] as [number, number]);
      const box = L.latLngBounds(seen.length ? seen : framed);
      map.fitBounds(box, { padding: [36, 36], maxZoom: Math.min(HERE_ZOOM, maxZoom ?? HERE_ZOOM) });
      return;
    }
    // Nothing to frame: where it was told to start — and again when that changes (a country chosen), never after a pin.
    const sig = framed.length
      ? framed
          .map((p) => `${p[0]},${p[1]}`)
          .sort()
          .join('|')
      : start
        ? `start:${start.point.lat},${start.point.lng},${start.zoom}`
        : '';
    if (sig !== fittedSigRef.current) {
      fittedSigRef.current = sig;
      if (framed.length === 1) map.setView(framed[0], Math.min(15, maxZoom ?? 15));
      else if (framed.length > 1) map.fitBounds(L.latLngBounds(framed), { padding: [36, 36], maxZoom: Math.min(16, maxZoom ?? 16) });
      else if (start) map.setView([start.point.lat, start.point.lng], start.zoom);
    }
  }, [pins, lines, selectedId, reference, dropped, nearest, maxZoom, start?.point.lat, start?.point.lng, start?.zoom, frame, t]);

  // One vehicle followed: kept in the middle as it moves, at the zoom chosen — and close enough to see a road as it begins.
  const followed = follow ? pins.find((p) => p.id === follow)?.point : undefined;
  const following = useRef<string | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !follow || !followed) {
      following.current = null;
      return;
    }
    const began = following.current !== follow;
    following.current = follow;
    if (began) map.setView([followed.lat, followed.lng], Math.max(map.getZoom(), HERE_ZOOM));
    else map.panTo([followed.lat, followed.lng]);
  }, [follow, followed?.lat, followed?.lng]);

  return <div ref={hostRef} class="pmap-leaflet keeps-light" role={onDrop ? 'button' : 'img'} aria-label={label} />;
}

type DotKind = 'pin' | 'on' | 'ref' | 'dropped' | 'warn' | 'warn-on' | 'stop' | 'stop-on' | 'down' | 'down-on' | 'quiet' | 'quiet-on';

/** A custom marker: a coloured dot + a name chip, drawn in HTML (no external PNGs, no emoji) — and the way it is going, where it is. */
function dotIcon(kind: DotKind, text: string, way?: number, icon?: IconName): L.DivIcon {
  if (icon) {
    // A badge with what it is drawn in it, from the app's own set of signs.
    const badge = document.createElement('div');
    render(
      <>
        <span class={`pmap-badge${kind === 'on' ? ' pmap-badge--on' : ''}`}>
          <Icon name={icon} size={16} />
        </span>
        <span class="pmap-badge__lbl">{text}</span>
      </>,
      badge,
    );
    return L.divIcon({ className: 'pmap-marker', html: badge, iconSize: [28, 28], iconAnchor: [14, 14] });
  }
  return L.divIcon({
    className: 'pmap-marker',
    html: `${way === undefined ? '' : `<span class="pmap-marker__way pmap-marker__way--${way}"></span>`}<span class="pmap-marker__dot pmap-marker__dot--${kind}"></span><span class="pmap-marker__lbl">${escapeHtml(text)}</span>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}
