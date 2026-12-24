import type { SbgClient } from '../../lib/sbg';
import { useT, readerLocale } from '../i18n';
import { DocumentButton } from '../ui/DocumentButton';
import { kindKey, sizeWords, type PackageLineView, type PackingView } from '../packageLines';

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
 * whoever may read them, what is in them and the sender's own numbers. With `paper`, the packing list to open and print. Nothing at all
 * where nobody said how many there are.
 */
export function PackageList({ load, look = 'app', paper }: { load: PackingView; look?: 'app' | 'console'; paper?: { sbg: SbgClient | null; freightId: string; code: string } }) {
  const t = useT();
  const lines = load.packageLines ?? [];
  if (!lines.length && !load.packages) return null;
  const list = lines.length && ((load.packages ?? 0) > 1 || lines.some((l) => l.contents));
  return (
    <div class="pkgs">
      <p class="pkgs__sum">
        <strong>{t('packages.n', { n: load.packages ?? lines.reduce((sum, l) => sum + l.count, 0) })}</strong>
        {load.loadingMetres ? ` · ${t('packages.floor', { m: figure(load.loadingMetres) })}` : ''}
      </p>
      {lines.length ? (
        <ul class="pkgs__list">
          {lines.map((l, i) => (
            <li key={i}>
              <strong>{`${l.count} × ${t(kindKey(l.kind))}`}</strong> <span>{lineWords(l, t)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {list && paper?.sbg ? (
        <div class={look === 'app' ? 'linkcol' : 'pkgs__acts'}>
          <DocumentButton look={look} label={t('packages.list')} title={t('packages.listTitle', { code: paper.code })} fetch={() => paper.sbg!.request((c) => c.GET('/v1/sbg/dispatch/freight/{id}/packing-list.html', { params: { path: { id: paper.freightId } }, parseAs: 'text' }))} />
        </div>
      ) : null}
    </div>
  );
}
