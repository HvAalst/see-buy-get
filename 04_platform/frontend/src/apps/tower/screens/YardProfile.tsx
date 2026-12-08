import { useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import type { SbgError } from '../../../lib/sbg';

/**
 * 2026-12-02 — A PROFESSIONAL YARD, part 2 (the owner: "professionalise the yard"): WHAT A YARD OFFERS.
 *
 * Which lines' containers it takes, its services, its lifting equipment, and whether it buys or sells containers.
 * The yard's own claims, like everything else on its entry: selected from short lists so a haulier can search them,
 * and never checked by us. A haulier with a damaged box of one line needs a yard that takes that line and repairs.
 */
export const YARD_SERVICES = ['storage', 'repair', 'cleaning', 'reefer_check', 'survey'] as const;
export const YARD_LIFTING = ['reach_stacker', 'forklift', 'crane', 'side_loader'] as const;
export const YARD_TRADE = ['buys', 'sells'] as const;

export interface YardProfile {
  lines: string[];
  services: string[];
  lifting: string[];
  trade: string[];
  saidAt?: string;
  saidBy?: string;
}

export const offersAnything = (p?: YardProfile | null): boolean => Boolean(p && (p.lines.length || p.services.length || p.lifting.length || p.trade.length));

/** What the yard says it offers, one line per kind. Nothing at all where it has said nothing. */
export function YardOffers({ profile }: { profile?: YardProfile | null }) {
  const t = useT();
  if (!offersAnything(profile)) return null;
  const p = profile!;
  const rows: Array<[string, string]> = [
    [t('tower.depots.o.lines'), p.lines.join(', ')],
    [t('tower.depots.o.services'), p.services.map((s) => t(`tower.depots.svc.${s}` as never)).join(', ')],
    [t('tower.depots.o.lifting'), p.lifting.map((s) => t(`tower.depots.lift.${s}` as never)).join(', ')],
    [t('tower.depots.o.trade'), p.trade.map((s) => t(`tower.depots.trade.${s}` as never)).join(', ')],
  ];
  return (
    <div class="cons__facts" data-yard-offers>
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k} class="cons__fact">
            <span class="cons__factk">{k}</span>
            <span class="cons__factv">{v}</span>
          </div>
        ))}
    </div>
  );
}

/** The yard says what it offers. Every choice is a button that turns on and off; the lines are typed, comma by comma. */
export function ProfileForm({
  profile,
  who,
  save,
  onDone,
}: {
  profile?: YardProfile | null;
  who?: string;
  save: (body: { lines: string[]; services: string[]; lifting: string[]; trade: string[]; by?: string }) => Promise<{ error?: SbgError | null }>;
  onDone: () => void;
}) {
  const t = useT();
  const [lines, setLines] = useState((profile?.lines ?? []).join(', '));
  const [on, setOn] = useState<Record<'services' | 'lifting' | 'trade', string[]>>({ services: profile?.services ?? [], lifting: profile?.lifting ?? [], trade: profile?.trade ?? [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const flip = (group: 'services' | 'lifting' | 'trade', word: string) => setOn({ ...on, [group]: on[group].includes(word) ? on[group].filter((w) => w !== word) : [...on[group], word] });

  const go = async () => {
    setBusy(true);
    setError(null);
    const r = await save({
      lines: lines
        .split(',')
        .map((l) => l.trim())
        .filter(Boolean),
      ...on,
      ...(who ? { by: who } : {}),
    });
    setBusy(false);
    if (r.error) {
      setError(refusalSentence(r.error));
      return;
    }
    onDone();
  };

  const group = (key: 'services' | 'lifting' | 'trade', label: string, words: readonly string[], prefix: string) => (
    <>
      <p class="cfield__label" id={`yard-offer-${key}`}>
        {label}
      </p>
      <div class="twr-panelend" role="group" aria-labelledby={`yard-offer-${key}`}>
        {words.map((w) => (
          <button key={w} type="button" class={`cbtn ${on[key].includes(w) ? 'cbtn--primary' : 'cbtn--ghost'}`} aria-pressed={on[key].includes(w)} data-offer={`${key}:${w}`} onClick={() => flip(key, w)}>
            {t(`tower.depots.${prefix}.${w}` as never)}
          </button>
        ))}
      </div>
    </>
  );

  return (
    <div data-yard-profile>
      <label class="cfield">
        <span class="cfield__label">{t('tower.depots.f.lines')}</span>
        <input class="cinput" data-offer-lines maxLength={400} value={lines} onInput={(e) => setLines((e.target as HTMLInputElement).value)} placeholder="Maersk, CMA CGM, MSC" />
        <span class="chint">{t('tower.depots.f.linesHint')}</span>
      </label>
      {group('services', t('tower.depots.o.services'), YARD_SERVICES, 'svc')}
      {group('lifting', t('tower.depots.o.lifting'), YARD_LIFTING, 'lift')}
      {group('trade', t('tower.depots.o.trade'), YARD_TRADE, 'trade')}
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
      <div class="twr-panelend">
        <button type="button" class="cbtn cbtn--primary" data-offer-save disabled={busy} onClick={() => void go()}>
          {t('tower.depots.offersSave')}
        </button>
      </div>
    </div>
  );
}
