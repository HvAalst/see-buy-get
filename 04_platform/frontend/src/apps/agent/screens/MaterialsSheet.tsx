import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { createAgentApi, narrow, type components, type SbgClient, type SbgError } from '../../../lib/sbg';
import { useLocale, useT, type MessageKey } from '../../../shared/i18n';
import { LOCALE_ENDONYMS, type Locale } from '../../../shared/i18n/locales';
import { sizeWords } from '../../../shared/upload';
import { ErrorNote, Icon, PaperSheet, Sheet, paperOfBlob, usePaper } from '../../../shared/ui';

type Material = components['schemas']['ShopMaterial'];
type Materials = components['schemas']['ShopMaterialList'];

/** The two folders a shop is shown, in the order it reads them: what to hang up first, then what to read. */
const GROUPS: Array<{ folder: Material['folder']; title: MessageKey }> = [
  { folder: 'marketing', title: 'agent.materials.group.marketing' },
  { folder: 'training', title: 'agent.materials.group.training' },
];

const KIND_WORDS: Record<string, MessageKey> = {
  poster: 'agent.materials.kind.poster',
  flyer: 'agent.materials.kind.flyer',
  guide: 'agent.materials.kind.guide',
  form: 'agent.materials.kind.form',
  picture: 'agent.materials.kind.picture',
  report: 'agent.materials.kind.report',
};

/** One line under a material's title: what it is, the language it is in (where it has words), and how big the file is. */
export function materialLine(m: Pick<Material, 'kind' | 'language' | 'bytes'>, t: (key: MessageKey) => string): string {
  const kind = KIND_WORDS[m.kind];
  const language = LOCALE_ENDONYMS[m.language as Locale];
  return [kind ? t(kind) : null, language ?? null, sizeWords(m.bytes)].filter(Boolean).join(' · ');
}

/**
 * 2026-12-27 — THE READER'S OWN LANGUAGE FIRST. The same poster hangs here in every language it was made in (the owner: "the
 * remaining languages … push them from the console at once"); what the shop reads in is on top, what has no words after it,
 * then the others in the order the server gave. None is left out: a shop may well hang up a second language.
 */
export function ownLanguageFirst<T extends Pick<Material, 'language'>>(items: readonly T[], locale: string): T[] {
  const rank = (m: T) => (m.language === locale ? 0 : m.language === 'none' ? 1 : 2);
  return items.map((m, i) => ({ m, i })).sort((a, b) => rank(a.m) - rank(b.m) || a.i - b.i).map((x) => x.m);
}

/**
 * 2026-12-13 — MATERIALS FROM SEEBUYGET (the owner, on the staff library: shops see the approved materials in their app).
 * Posters to hang up and guides to read, each approved by two members of staff for the shops of this country. One tap opens
 * one in the slide-up every paper of the app opens in, where it is printed or passed on. Read when the sheet is opened,
 * never at the start of the app: a shop opens this a few times a year.
 */
export function MaterialsSheet({ open, onClose, sbg, did }: { open: boolean; onClose: () => void; sbg: SbgClient; did: string }) {
  const t = useT();
  const locale = useLocale();
  const api = useMemo(() => createAgentApi(sbg), [sbg]);
  const [items, setItems] = useState<Material[] | null>(null);
  const [error, setError] = useState<SbgError | null>(null);
  const paper = usePaper();

  const load = useCallback(async () => {
    const r = await api.materials(did);
    if (r.error) return setError(r.error);
    setError(null);
    setItems(narrow<Materials>(r.data).items);
  }, [api, did]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const show = (m: Material) =>
    paper.show(m.title, async () => {
      const r = await api.materialFile(did, m.fileId);
      if (r.error) return { error: r.error };
      if (!r.data) return { error: '' };
      return { paper: await paperOfBlob(r.data as Blob) };
    });

  return (
    <>
      <Sheet open={open} onClose={onClose} title={t('agent.materials.row')}>
        <p class="hint">{t('agent.materials.lede')}</p>
        {error ? <ErrorNote error={error} onRetry={() => void load()} /> : null}
        {items === null && !error ? (
          <p class="t-body" role="status">
            {t('common.loading')}
          </p>
        ) : null}
        {items && !items.length ? <p class="t-body">{t('agent.materials.none')}</p> : null}
        {GROUPS.map((g) => {
          const of = ownLanguageFirst((items ?? []).filter((m) => m.folder === g.folder), locale);
          if (!of.length) return null;
          return (
            <div key={g.folder}>
              <p class="t-label">{t(g.title)}</p>
              <div class="rows">
                {of.map((m) => (
                  <button type="button" class="row" key={m.fileId} onClick={() => show(m)}>
                    <span class="row__ic">
                      <Icon name={m.folder === 'training' ? 'edit' : 'printer'} size={24} />
                    </span>
                    <span class="row__body">
                      <span class="row__t">{m.title}</span>
                      <span class="row__s">{m.note ? `${materialLine(m, t)} · ${m.note}` : materialLine(m, t)}</span>
                    </span>
                    <span class="row__end">
                      <Icon name="chevronRight" size={22} />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </Sheet>
      <PaperSheet state={paper} />
    </>
  );
}
