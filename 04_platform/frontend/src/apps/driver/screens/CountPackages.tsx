import { useT } from '../../../shared/i18n';
import { allScanned } from '../../../shared/packageScan';
import { Note } from '../../../shared/ui';
import type { Claimable } from '../types';
import { ScanPackages } from './ScanPackages';

/**
 * 2026-12-24 — THE PACKAGES COUNTED AS THEY ARE TAKEN OVER (the owner: "one delivery could exist of 3 or whatever colli"). The carrier
 * checks how many packages there are and answers for that number (CMR Art. 8), so a load of several is counted at the pickup, with one
 * tap where it is right. Another number is the driver's own reservation on the consignment note, and the sender is told at once.
 */
export interface PackageCount {
  /** Every package the note says is there. */
  all: boolean;
  /** Another number, as typed; null while "All … are here" or nothing is chosen. */
  other: string | null;
}
export const NOT_COUNTED: PackageCount = { all: false, other: null };

/** How many packages the driver is asked to count: none for one package, for a loose load, or at an airline's shed, which asks its own. */
export const countAsked = (c: Pick<Claimable, 'status' | 'packages' | 'airTerminal'> | null | undefined): number => (c?.status === 'claimed' && (c.packages ?? 0) > 1 && c.airTerminal?.side !== 'collection' ? c.packages! : 0);

/** The number counted, or null while it is not said. */
export function countedOf(count: PackageCount, of: number): number | null {
  if (count.all) return of;
  const n = count.other?.trim() ? Number(count.other) : NaN;
  return Number.isInteger(n) && n >= 1 ? n : null;
}

/** 2026-12-24 — with our label on each: scanned one by one, and counted by it. The count by hand stays, for a label that cannot be read. */
export function CountPackages({ claim, claims = [], value, onChange, scanned = [], onScanned, disabled }: { claim: Claimable; claims?: readonly Claimable[]; value: PackageCount; onChange: (c: PackageCount) => void; scanned?: number[]; onScanned?: (numbers: number[]) => void; disabled?: boolean }) {
  const t = useT();
  const of = countAsked(claim);
  if (!of) return null;
  const counted = countedOf(value, of);
  const read = Boolean(claim.labels && allScanned(claim.labels, scanned));
  return (
    <div class="field" style="margin-top:14px" role="radiogroup" aria-label={t('driver.count.title')}>
      <span class="field__label">{t('driver.count.title')}</span>
      <p class="hint">{t('driver.count.hint', { n: of })}</p>
      {claim.labels && onScanned ? (
        <ScanPackages
          claim={claim}
          claims={claims}
          scanned={scanned}
          disabled={disabled}
          onScanned={(numbers) => {
            onScanned(numbers);
            // Every label read is every package there: nothing more to say.
            if (allScanned(claim.labels!, numbers)) onChange({ all: true, other: null });
          }}
        />
      ) : null}
      {/* Every label read is the count: nothing is left to choose. */}
      {read ? null : (
        <>
          <label class="checkline">
            <input type="radio" name={`count-${claim.ref}`} checked={value.all} disabled={disabled} onChange={() => onChange({ all: true, other: null })} />
            <span>{t('driver.count.all', { n: of })}</span>
          </label>
          <label class="checkline">
            <input type="radio" name={`count-${claim.ref}`} checked={value.other !== null} disabled={disabled} onChange={() => onChange({ all: false, other: '' })} />
            <span>{t('driver.count.other')}</span>
          </label>
          {value.other !== null ? (
            <>
              <label class="field__label" for={`counted-${claim.ref}`}>
                {t('driver.count.many')}
              </label>
              <input id={`counted-${claim.ref}`} class="input" type="number" inputMode="numeric" min="1" step="1" value={value.other} onInput={(e) => onChange({ all: false, other: e.currentTarget.value })} disabled={disabled} />
              {counted !== null && counted < scanned.length ? <Note tone="warn" icon="warning" title={t('driver.scan.fewer', { n: scanned.length })} /> : counted !== null && counted !== of ? <Note tone="warn" icon="warning" title={t('driver.count.differs', { counted, n: of })} detail={t('driver.count.differsDetail')} /> : null}
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
