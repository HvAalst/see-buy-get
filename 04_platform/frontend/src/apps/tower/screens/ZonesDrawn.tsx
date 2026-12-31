import { useCallback, useMemo } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { MAP_FILL } from '../../../shared/palette';
import { ZoneAreaMap } from './ZoneAreaMap';
import { groupColour, groupName, type ZoneAreaShape, type ZoneMap, type ZoneSetup, type ZoneShapes } from '../zones';

const NONE: ReadonlySet<string> = new Set();

/**
 * A country's zones drawn on the map, each area filled by its zone's price group, with the key in words and the credit its licence asks for.
 * Lifted out of ZonesScreen.tsx (2026-12-31): the steps for zones and prices show the same map before it is published.
 */
export function ZonesDrawn({ setup, map, shapes, chosen = NONE, focus, onPick }: { setup: ZoneSetup; map: ZoneMap; shapes: ZoneShapes; chosen?: ReadonlySet<string>; focus?: string; onPick?: (id: string) => void }) {
  const t = useT();
  const groups = setup.groups;
  const zoneByCode = useMemo(() => new Map(map.zones.map((z) => [z.code, z])), [map]);
  const fillOf = useCallback((a: ZoneAreaShape) => groupColour(groups, zoneByCode.get(a.zone)?.group ?? ''), [groups, zoneByCode]);
  const labelOf = useCallback(
    (a: ZoneAreaShape) => {
      const z = zoneByCode.get(a.zone);
      return t('tower.zones.map.area', { area: a.name, zone: z?.name ?? a.zone, group: z ? groupName(groups, z.group) : '' });
    },
    [zoneByCode, groups, t],
  );
  return (
    <div class="twr-zonemap">
      <ZoneAreaMap areas={shapes.areas} setId={shapes.setId} fillOf={fillOf} labelOf={labelOf} chosen={chosen} focusZone={focus} onPick={onPick} />
      <p class="chint">
        {t('tower.zones.map.legend')}{' '}
        {groups.map((g) => (
          <span key={g.key} class="twr-zonekey">
            <span class="twr-zonekey__swatch" aria-hidden="true">
              <i style={{ background: groupColour(groups, g.key), opacity: MAP_FILL.rest }} />
            </span>
            {g.name}
          </span>
        ))}
      </p>
      <p class="chint">{t('tower.zones.map.credit', { credit: map.areas.attribution, licence: map.areas.licence })}</p>
      {onPick ? <p class="chint">{t('tower.zones.map.tip')}</p> : null}
    </div>
  );
}
