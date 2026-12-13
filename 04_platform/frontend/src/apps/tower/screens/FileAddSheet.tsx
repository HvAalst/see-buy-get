import { useState } from 'preact/hooks';
import { Sheet } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { UPLOAD_LIMITS, UPLOAD_TYPES, checkFile, readAsDataUrl, refusalWords, uploadHint } from '../../../shared/upload';
import { ConsolePick } from '../ConsolePick';
import { fileSize } from '../imports';
import { FILE_KINDS, FILE_LANGUAGES, FILE_NOTE_MAX, FILE_TITLE_MAX, KIND_WORDS, addLacks, languageWords, titleFrom, type AddDraft, type FileKind, type FileLanguage } from '../staffFiles';

export interface PickedFile {
  dataUrl: string;
  name: string;
  bytes: number;
}

/**
 * ONE FILE CHOSEN FOR THE LIBRARY: checked on this computer before it goes (a PDF, a PNG or a JPEG, within the most the
 * server takes), then read. What is refused is said beside the picker, in the words every upload uses.
 */
export function FilePick({ label, maxBytes = UPLOAD_LIMITS.staffFile, disabled, picked, onPicked }: { label: string; maxBytes?: number; disabled?: boolean; picked: PickedFile | null; onPicked: (file: PickedFile | null) => void }) {
  const t = useT();
  const [refused, setRefused] = useState<string | null>(null);
  const take = async (file: File) => {
    const no = checkFile(file, 'document', maxBytes, UPLOAD_TYPES.document);
    if (no) {
      onPicked(null);
      return setRefused(refusalWords(no, 'document') ?? t('tower.files.notRead'));
    }
    try {
      const dataUrl = await readAsDataUrl(file);
      setRefused(null);
      onPicked({ dataUrl, name: file.name, bytes: file.size });
    } catch (e) {
      onPicked(null);
      setRefused(refusalWords(e, 'document') ?? t('tower.files.notRead'));
    }
  };
  return (
    <label class="cfield">
      <span class="cfield__label">{label}</span>
      <input
        class="cinput"
        type="file"
        data-upload="document"
        accept="application/pdf,image/png,image/jpeg"
        disabled={disabled}
        onChange={(e) => {
          const input = e.target as HTMLInputElement;
          const file = input.files?.[0];
          input.value = '';
          if (file) void take(file);
        }}
      />
      {picked ? (
        <span class="chint" role="status">
          {picked.name} · {fileSize(picked.bytes)}
        </span>
      ) : null}
      {refused ? (
        <span class="cerr" role="alert">
          {refused}
        </span>
      ) : null}
      <span class="chint">{uploadHint('document', maxBytes)}</span>
    </label>
  );
}

/** The tick every file is added with: the one adding it says there is no personal data in it. */
export function NoPersonalTick({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  const t = useT();
  return (
    <label class="cfield cfield--check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange((e.target as HTMLInputElement).checked)} />
      <span>{t('tower.files.f.noPersonal')}</span>
    </label>
  );
}

const LACKS = {
  file: 'tower.files.lacks.file',
  title: 'tower.files.lacks.title',
  kind: 'tower.files.lacks.kind',
  language: 'tower.files.lacks.language',
  noPersonalData: 'tower.files.lacks.noPersonalData',
} as const;

export interface AddedFile {
  title: string;
  language: FileLanguage;
  kind: FileKind;
  note?: string;
  dataUrl: string;
  originalName: string;
  noPersonalData: true;
}

/**
 * A FILE ADDED TO A FOLDER. The file first, because its name offers the title; then what a colleague will look for it by:
 * a title, what kind it is, the language it is in. The button says what is still missing rather than staying grey in silence.
 */
export function FileAddSheet({ where, maxBytes, busy, error, onAdd, onClose }: { where: string; maxBytes: number; busy: boolean; error: string | null; onAdd: (file: AddedFile) => void; onClose: () => void }) {
  const t = useT();
  const [picked, setPicked] = useState<PickedFile | null>(null);
  const [draft, setDraft] = useState<AddDraft>({ title: '', language: '', kind: '', note: '', noPersonalData: false, dataUrl: null });
  const lacks = addLacks(draft);
  return (
    <Sheet open onClose={onClose} title={t('tower.files.addTo', { where })}>
      <FilePick
        label={t('tower.files.f.file')}
        maxBytes={maxBytes}
        disabled={busy}
        picked={picked}
        onPicked={(file) => {
          setPicked(file);
          setDraft((d) => ({ ...d, dataUrl: file?.dataUrl ?? null, title: d.title.trim() || !file ? d.title : titleFrom(file.name) }));
        }}
      />
      <label class="cfield">
        <span class="cfield__label">{t('tower.files.f.title')}</span>
        <input class="cinput" maxLength={FILE_TITLE_MAX} value={draft.title} onInput={(e) => setDraft({ ...draft, title: (e.target as HTMLInputElement).value })} />
      </label>
      <ConsolePick label={t('tower.files.f.kind')} value={draft.kind} onChange={(kind) => setDraft({ ...draft, kind: kind as FileKind })} options={FILE_KINDS.map((k) => ({ value: k, label: t(KIND_WORDS[k]) }))} />
      <ConsolePick
        label={t('tower.files.f.language')}
        value={draft.language}
        onChange={(language) => setDraft({ ...draft, language: language as FileLanguage })}
        options={FILE_LANGUAGES.map((l) => ({ value: l, label: languageWords(l, t) }))}
      />
      <label class="cfield">
        <span class="cfield__label">{t('tower.files.f.note')}</span>
        <textarea class="ctextarea" rows={2} maxLength={FILE_NOTE_MAX} value={draft.note} onInput={(e) => setDraft({ ...draft, note: (e.target as HTMLTextAreaElement).value })} />
      </label>
      <NoPersonalTick checked={draft.noPersonalData} onChange={(noPersonalData) => setDraft({ ...draft, noPersonalData })} />
      {error ? (
        <p class="cerr" role="alert">
          {error}
        </p>
      ) : null}
      <div class="twr-panelend">
        <button
          type="button"
          class="cbtn cbtn--primary"
          disabled={busy || lacks !== null}
          onClick={() => {
            if (lacks !== null || !draft.dataUrl || !picked || !draft.kind || !draft.language) return;
            onAdd({ title: draft.title.trim(), language: draft.language, kind: draft.kind, ...(draft.note.trim() ? { note: draft.note.trim() } : {}), dataUrl: draft.dataUrl, originalName: picked.name, noPersonalData: true });
          }}
        >
          {t('tower.files.addCta')}
        </button>
        {lacks ? <span class="chint">{t(LACKS[lacks])}</span> : null}
      </div>
    </Sheet>
  );
}
