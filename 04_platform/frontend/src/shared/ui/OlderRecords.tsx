import { useT } from '../i18n';

export interface OlderRecordsProps {
  /** How many finished more than 60 days ago are kept in the archive and not in this list. */
  older: number;
  /** Whether the list is showing them too. */
  shown: boolean;
  busy?: boolean;
  onShow: (shown: boolean) => void;
}

/**
 * 2026-11-29 — a register shows what is open and what finished in the last 60 days; the older ones are archived and are
 * read only when asked for (the owner: "60 days is fine"). One line under the list says how many there are, with one tap
 * to show them too — and one to go back. Nothing when there are none.
 */
export function OlderRecords({ older, shown, busy, onShow }: OlderRecordsProps) {
  const t = useT();
  if (!shown && older <= 0) return null;
  return (
    <p class="hint" role="status">
      {shown ? t('common.olderShown') : t('common.olderHidden', { count: older })}{' '}
      <button type="button" class="linkbtn" disabled={busy} onClick={() => onShow(!shown)}>
        {shown ? t('common.olderHide') : t('common.olderShow')}
      </button>
    </p>
  );
}
