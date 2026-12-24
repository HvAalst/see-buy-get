import type { SbgClient } from '../../lib/sbg';
import { useT, readerLocale } from '../i18n';
import { DocumentButton } from '../ui/DocumentButton';
import { kindKey, sizeWords, type PackageLineView, type PackingView } from '../packageLines';
import { OwnPackingList } from './OwnPackingList';

type Translate = ReturnType<typeof useT>;
const figure = (n: number) => n.toLocaleString(readerLocale(), { maximumFractionDigits: 2 });

/** "2 × Euro pallet, 1 × Roll cage": what a load is made of, on one line of a list. A count before a word needs no plural. */
export const kindsInWords = (lines: readonly PackageLineView[], t: Translate): string => lines.map((l) => `${l.count} × ${t(kindKey(l.kind))}`).join(', ');

/** What is said of a load's packages on one line: the kinds, or how many there are, and the floor they take. Empty where nobody said. */
export function packagesLine(load: PackingView, t: Translate): string {
  const what = load.packageLines?.length ? kindsInWords(load.packageLines, t) : load.packages ? t('packages.n', { n: load.packages }) : '';
  return [what, load.loadingMetres ? t('packages.floor', { m: figure(load.loadingMetres) }) : ''].filter(Boolean).join(' · ');
}

/** One line as it is read beside its count and kind: the weight and the size of one, and what is in it where the reader may know. */
export const lineWords = (l: PackageLineView, t: Translate): string => [l.count > 1 ? t('packages.each', { kg: figure(l.weightKg) }) : `${figure(l.weightKg)} kg`, sizeWords(l), l.contents, l.marks].filter(Boolean).join(' · ');

/**
 * 2026-12-24 — A LOAD'S PACKAGES, READ: how many there are, then a line for each kind with the weight and the size of one — and, for
 * whoever may read them, what is in them and the sender's own numbers. With `paper`, the packing list to open and print, and the one its
 * sender already had — which they attach here while `change` is given. How many labels were scanned as the goods changed hands stands
 * under them. Nothing at all where nobody said how many there are and no list is there.
 */
export function PackageList({ load, look = 'app', paper }: { load: PackingView; look?: 'app' | 'console'; paper?: { sbg: SbgClient | null; freightId: string; code: string; change?: () => void } }) {
  const t = useT();
  const lines = load.packageLines ?? [];
  const said = Boolean(lines.length || load.packages);
  if (!said && !(paper?.sbg && (paper.change || load.ownPackingList))) return null;
  const { pickup, delivery } = load.scans ?? {};
  const hint = look === 'console' ? 'chint' : 'hint';
  const list = lines.length && ((load.packages ?? 0) > 1 || lines.some((l) => l.contents));
  return (
    <div class="pkgs">
      {said ? (
        <p class="pkgs__sum">
          <strong>{t('packages.n', { n: load.packages ?? lines.reduce((sum, l) => sum + l.count, 0) })}</strong>
          {load.loadingMetres ? ` · ${t('packages.floor', { m: figure(load.loadingMetres) })}` : ''}
        </p>
      ) : null}
      {lines.length ? (
        <ul class="pkgs__list">
          {lines.map((l, i) => (
            <li key={i}>
              <strong>{`${l.count} × ${t(kindKey(l.kind))}`}</strong> <span>{lineWords(l, t)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {pickup ? <p class={hint}>{t('packages.scan.pickup', { n: pickup.scanned.length, of: pickup.of })}</p> : null}
      {load.countedAtPickup !== undefined && load.countedAtPickup !== load.packages ? <p class={hint}>{t('packages.scan.counted', { n: load.countedAtPickup })}</p> : null}
      {delivery ? <p class={hint}>{t(delivery.byHand ? 'packages.scan.deliveryHand' : 'packages.scan.delivery', { n: delivery.scanned.length, of: delivery.of })}</p> : null}
      {paper?.sbg && (list || paper.change || load.ownPackingList) ? (
        <div class={look === 'app' ? 'linkcol' : 'pkgs__acts'}>
          {list ? <DocumentButton look={look} label={t('packages.list')} title={t('packages.listTitle', { code: paper.code })} fetch={() => paper.sbg!.request((c) => c.GET('/v1/sbg/dispatch/freight/{id}/packing-list.html', { params: { path: { id: paper.freightId } }, parseAs: 'text' }))} /> : null}
          <OwnPackingList look={look} sbg={paper.sbg} freightId={paper.freightId} code={paper.code} own={load.ownPackingList} change={paper.change} />
        </div>
      ) : null}
    </div>
  );
}
