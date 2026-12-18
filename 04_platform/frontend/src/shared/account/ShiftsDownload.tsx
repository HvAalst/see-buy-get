import { useState } from 'preact/hooks';
import { ErrorNote } from '../ui/ErrorNote';
import { Icon } from '../ui/Icon';
import { useT } from '../i18n';
import type { SbgError } from '../../lib/sbg';

/** What the Driver app hands Settings: the download itself — the file saved, or why not. */
export type ShiftsDownloadApi = () => Promise<SbgError | null>;

/**
 * 2026-12-18 — "DOWNLOAD MY SHIFTS", A ROW OF THE DRIVER APP'S SETTINGS (the owner: "1 to 4 it is"; backend shift-export.ts): one tap
 * saves every shift SeeBuyGet keeps of theirs — start, end, how it ended, each break, the vehicle, why bags stayed aboard — as a
 * spreadsheet file; the row then says where it went. A driver's own data, theirs to keep: SeeBuyGet deletes its copy of a shift 12
 * months after it ended.
 */
export function ShiftsDownload({ download }: { download: ShiftsDownloadApi }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<SbgError | null>(null);
  const go = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    const failed = await download();
    setBusy(false);
    setError(failed);
    setSaved(!failed);
  };
  return (
    <>
      <button type="button" class="row" role="listitem" data-shifts-download aria-busy={busy} onClick={() => void go()}>
        <span class="row__ic">
          <Icon name="clock" size={22} />
        </span>
        <span class="row__body">
          <span class="row__t">{t('account.shifts.title')}</span>
          <span class="row__s">{saved ? t('account.shifts.saved') : t('account.shifts.sub')}</span>
        </span>
        <span class="row__end">
          <Icon name={saved ? 'check' : 'chevronRight'} size={20} />
        </span>
      </button>
      {/* The server's own sentence where it wrote one (a driver who is not this one, a sign-in ended): the shared line otherwise. */}
      {error ? <ErrorNote error={error} asSaid /> : null}
    </>
  );
}
