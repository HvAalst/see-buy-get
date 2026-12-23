import type { ComponentChildren } from 'preact';
import type { GeoPoint } from '../geo';
import { Sheet } from './Sheet';
import { Checklist } from './Checklist';
import { Button } from './Button';
import { OpenInMaps } from './OpenInMaps';
import { useT } from '../i18n';

export interface ShopDetailSheetProps {
  open: boolean;
  title: string;
  /** A one-line lede under the title (zone / landmark). */
  subtitle?: string;
  /** The detail rows — consumer-formatted (price, distance, open, rating, …), so each screen keeps its
   *  own money/distance formatting and its own emphasis. */
  lines: string[];
  /** 2026-12-17 — more under the lines, drawn by the picker: the Send app's shop's whole week (shared/ui/ShopWeek.tsx). */
  extra?: ComponentChildren;
  /** Shown as a "Navigate there" deep link when present (G3b). */
  location?: GeoPoint | null;
  /** The confirm action. OMIT for an info-only sheet (e.g. reference pins with nothing to choose). */
  onChoose?: () => void;
  chooseLabel?: string;
  chooseDisabled?: boolean;
  onClose: () => void;
}

/**
 * The shop preview sheet a map pin opens (G4). Shared across every shop picker so tapping a pin behaves
 * the same everywhere — a dead tap reads as a bug. The picker owns the DATA (it builds `lines` + supplies
 * `onChoose`); this owns the LAYOUT + the design contract (exactly one solid-blue CTA — the choose action;
 * Navigate is an outline link, Close is a link). No `onChoose` → an information-only sheet.
 */
export function ShopDetailSheet({ open, title, subtitle, lines, extra, location, onChoose, chooseLabel = 'Choose', chooseDisabled, onClose }: ShopDetailSheetProps) {
  const t = useT();
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {subtitle ? <p class="scr__lede">{subtitle}</p> : null}
      {lines.length ? <Checklist items={lines} /> : null}
      {extra}
      {location ? (
        <div style="margin:12px 0">
          <OpenInMaps point={location} label={t('common.shop.navigate')} />
        </div>
      ) : null}
      {onChoose ? (
        <Button chevron={false} disabled={chooseDisabled} onClick={onChoose}>
          {chooseLabel}
        </Button>
      ) : null}
      <Button variant="link" icon="close" onClick={onClose}>
        {t('common.close')}
      </Button>
    </Sheet>
  );
}
