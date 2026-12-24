import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { useT, readerLocale } from '../i18n';
import { Button } from '../ui/Button';
import { MAX_PACKAGE_LINES, PACKAGE_KINDS, emptyLine, kindKey, lineGap, totalsOf, withKind, type PackageKind, type PackageLineForm } from '../packageLines';

/** Which app's form it sits in: a phone app's fields, or the console's (the Business app). */
type Look = 'app' | 'console';
const CLS = {
  app: { field: 'field', label: 'field__label', input: 'input', hint: 'hint' },
  console: { field: 'cfield', label: 'cfield__label', input: 'cinput', hint: 'chint' },
} as const;

/** How the kind is chosen: the phone's own list, unless the app draws its own (the console's slide-up). */
export interface KindPick {
  label: string;
  value: PackageKind;
  options: Array<{ value: PackageKind; label: string }>;
  onChange: (kind: PackageKind) => void;
}

/**
 * 2026-12-24 — THE PACKAGES OF ONE LOAD, line by line, as a forwarder's booking asks them: how many, of what kind, the weight of one and
 * its size; what is in them and the sender's own numbers only for whoever opens that. A load of one thing is one line, filled in as
 * before; "Add other packages" is there for the pallet, the roll cage and the four boxes that go with it. What they are together is said
 * under them as they are typed, so nobody adds anything up.
 */
export function PackageLinesFields({ value, onChange, look = 'app', id = 'pkg', pickKind, askGaps = false, title = true, children }: { value: PackageLineForm[]; onChange: (lines: PackageLineForm[]) => void; look?: Look; id?: string; pickKind?: (p: KindPick) => ComponentChildren; /** Say under a line what it still needs, before the form is sent. */ askGaps?: boolean; title?: boolean; children?: ComponentChildren }) {
  const t = useT();
  const c = CLS[look];
  // Which lines show what is in them: the ones that say it, and the ones opened here.
  const [open, setOpen] = useState<number[]>([]);
  const several = value.length > 1;
  const set = (i: number, patch: Partial<PackageLineForm>) => onChange(value.map((l, at) => (at === i ? { ...l, ...patch } : l)));
  const typed = (key: keyof PackageLineForm, i: number) => (e: Event) => set(i, { [key]: (e.target as HTMLInputElement).value });
  const together = totalsOf(value);
  const options = PACKAGE_KINDS.map((k) => ({ value: k, label: t(kindKey(k)) }));
  const figure = (n: number) => n.toLocaleString(readerLocale(), { maximumFractionDigits: 2 });
  const link = (words: string, icon: 'plus' | 'close' | 'box', act: () => void) =>
    look === 'app' ? (
      <Button variant="link" icon={icon} full={false} onClick={act}>
        {words}
      </Button>
    ) : (
      <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={act}>
        {words}
      </button>
    );

  return (
    <div class="pkgs" role="group" aria-label={t('packages.title')}>
      {title ? <p class={c.label}>{t('packages.title')}</p> : null}
      <p class={c.hint}>{t('packages.hint')}</p>
      {value.map((l, i) => {
        const at = `${id}-${i}`;
        const gap = askGaps ? lineGap(l) : null;
        const shown = open.includes(i) || Boolean(l.contents || l.marks);
        const kind: KindPick = { label: t('packages.what'), value: l.kind, options, onChange: (k) => onChange(value.map((x, n) => (n === i ? withKind(x, k) : x))) };
        return (
          <div class={`pkgs__line${several ? ' pkgs__line--set' : ''}`} key={i} role="group" aria-label={several ? t('packages.line', { n: i + 1 }) : undefined}>
            {several ? <strong class="pkgs__no">{t('packages.line', { n: i + 1 })}</strong> : null}
            <div class="pkgs__what">
              <label class={c.field}>
                <span class={c.label}>{t('packages.count')}</span>
                <input id={`${at}-count`} class={c.input} type="number" inputMode="numeric" min="1" max="500" step="1" value={l.count} onInput={typed('count', i)} />
              </label>
              {pickKind ? (
                pickKind(kind)
              ) : (
                <label class={c.field}>
                  <span class={c.label}>{kind.label}</span>
                  <select id={`${at}-kind`} class={c.input} value={l.kind} onChange={(e) => kind.onChange((e.target as HTMLSelectElement).value as PackageKind)}>
                    {options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <label class={c.field}>
              <span class={c.label}>{t('packages.weight')}</span>
              <input id={`${at}-kg`} class={c.input} type="number" inputMode="decimal" min="0.01" step="any" value={l.weightKg} onInput={typed('weightKg', i)} />
            </label>
            <div class={c.field} role="group" aria-label={t('packages.size')}>
              <span class={c.label}>{t('packages.size')}</span>
              <div class="pkgs__size">
                {(
                  [
                    ['lengthCm', 'packages.length'],
                    ['widthCm', 'packages.width'],
                    ['heightCm', 'packages.height'],
                  ] as const
                ).map(([key, word]) => (
                  <label key={key}>
                    <span class={c.hint}>{t(word)}</span>
                    <input id={`${at}-${key}`} class={c.input} type="number" inputMode="decimal" min="1" step="any" value={l[key]} onInput={typed(key, i)} />
                  </label>
                ))}
              </div>
              {i === 0 ? <p class={c.hint}>{t('packages.sizeHint')}</p> : null}
            </div>
            {shown ? (
              <>
                <label class={c.field}>
                  <span class={c.label}>{t('packages.contents')}</span>
                  <input id={`${at}-contents`} class={c.input} maxLength={120} value={l.contents} onInput={typed('contents', i)} />
                </label>
                <label class={c.field}>
                  <span class={c.label}>{t('packages.marks')}</span>
                  <input id={`${at}-marks`} class={c.input} maxLength={80} placeholder="P-001 – P-003" value={l.marks} onInput={typed('marks', i)} />
                </label>
                <p class={c.hint}>{t('packages.contentsHint')}</p>
              </>
            ) : null}
            {gap ? <p class={look === 'app' ? 'hint' : 'cerr'}>{t(gap)}</p> : null}
            {!shown || several ? (
              <div class={look === 'app' ? 'linkcol' : 'pkgs__acts'}>
                {shown ? null : link(t('packages.more'), 'box', () => setOpen([...open, i]))}
                {several
                  ? link(t('packages.remove', { n: i + 1 }), 'close', () => {
                      setOpen(open.filter((n) => n !== i).map((n) => (n > i ? n - 1 : n)));
                      onChange(value.filter((_, n) => n !== i));
                    })
                  : null}
              </div>
            ) : null}
          </div>
        );
      })}
      {value.length < MAX_PACKAGE_LINES ? <div class="linkcol">{link(t('packages.add'), 'plus', () => onChange([...value, emptyLine(value[value.length - 1]?.kind ?? 'piece')]))}</div> : null}
      {together.packages ? (
        <p class="pkgs__sum" aria-live="polite">
          <strong>{t('packages.total', { n: together.packages, kg: figure(together.weightKg) })}</strong>
          {together.volumeM3 ? ` · ${figure(together.volumeM3)} m³` : ''}
          {together.loadingMetres ? ` · ${t('packages.floor', { m: figure(together.loadingMetres) })}` : ''}
        </p>
      ) : null}
      {children}
    </div>
  );
}
