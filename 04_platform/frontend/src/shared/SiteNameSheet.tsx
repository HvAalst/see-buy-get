import { useEffect, useState } from 'preact/hooks';
import { formatDate, useT } from './i18n';
import { Button, Note, Sheet } from './ui';

/** What a shop or a hub reads of its name beside it (former-names.ts on the server). */
export interface NameStanding {
  /** From when it may rename again; absent: now. */
  renameFrom?: string;
  /** The name SeeBuyGet staff refused, and why: its next rename does not wait. */
  nameRefused?: { name: string; reason: string; at: string };
}

/**
 * 2026-12-09 — A SHOP'S OR A HUB'S NAME (P3; the coordinator, settled by common practice). Saved at once; the old name still finds
 * it for 90 days, shown "formerly …" beside the new one. Once every 30 days — said before anything is typed, and, while it waits,
 * the day it may be changed again, with nothing to type. A name SeeBuyGet refused is said with why, and the next name does not wait.
 * The words that are the place's own (its title, label, hint, save) come from its app.
 */
export function SiteNameSheet({
  open,
  onClose,
  current,
  standing,
  busy,
  save,
  words,
  doneLabel,
}: {
  open: boolean;
  onClose: () => void;
  current: string;
  standing: NameStanding;
  busy: boolean;
  save: (name: string) => Promise<boolean>;
  words: { title: string; label: string; hint: string; save: string };
  doneLabel: string;
}) {
  const t = useT();
  const [draft, setDraft] = useState(current);
  useEffect(() => {
    if (open) setDraft(current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const next = draft.trim().replace(/\s+/g, ' ');
  const waits = standing.renameFrom && Date.parse(standing.renameFrom) > Date.now() ? standing.renameFrom : undefined;
  const refused = standing.nameRefused;
  return (
    <Sheet open={open} onClose={onClose} title={words.title}>
      {refused ? <Note tone="warn" icon="warning" title={t('siteName.refusedTitle', { name: refused.name })} detail={t('siteName.refusedDetail', { reason: refused.reason })} /> : null}
      {/* The rule, before anything is typed. */}
      <p class="hint">{waits ? t('siteName.notBefore', { day: formatDate(waits) }) : t('siteName.every30')}</p>
      {waits ? null : (
        <>
          <div class="field">
            <label class="field__label" for="site-name">
              {words.label}
            </label>
            <input id="site-name" class="input" value={draft} maxLength={80} autocomplete="organization" onInput={(e) => setDraft(e.currentTarget.value)} />
            <p class="hint">{words.hint}</p>
          </div>
          <div class="scr__cta">
            <Button
              chevron={false}
              disabled={next.length < 2 || next === current || Boolean(refused && next.toLowerCase() === refused.name.toLowerCase())}
              busy={busy}
              onClick={async () => {
                if (await save(next)) onClose();
              }}
            >
              {words.save}
            </Button>
          </div>
        </>
      )}
      <Button variant="link" icon="check" onClick={onClose}>
        {doneLabel}
      </Button>
    </Sheet>
  );
}
