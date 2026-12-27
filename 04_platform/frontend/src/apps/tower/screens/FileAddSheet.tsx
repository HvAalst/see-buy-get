import { useEffect, useRef, useState } from 'preact/hooks';
import { Sheet } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import { UPLOAD_LIMITS, UPLOAD_TYPES, checkFile, readAsDataUrl, refusalWords, uploadHint } from '../../../shared/upload';
import { ConsolePick } from '../ConsolePick';
import { fileSize } from '../imports';
import { ADMIN_FOLDERS, FILES_AT_ONCE, FILE_KINDS, FILE_LANGUAGES, FILE_NOTE_MAX, FILE_TITLE_MAX, KIND_WORDS, addLacks, languageWords, offeredFrom, shopsMaySee, type FileFolder, type FileKind, type FileLanguage } from '../staffFiles';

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
export function NoPersonalTick({ checked, several, onChange }: { checked: boolean; several?: boolean; onChange: (checked: boolean) => void }) {
  const t = useT();
  return (
    <label class="cfield cfield--check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange((e.target as HTMLInputElement).checked)} />
      <span>{t(several ? 'tower.files.f.noPersonalAll' : 'tower.files.f.noPersonal')}</span>
    </label>
  );
}

const LACKS = {
  file: 'tower.files.lacks.file',
  title: 'tower.files.lacks.title',
  language: 'tower.files.lacks.language',
  twin: 'tower.files.lacks.twin',
  kind: 'tower.files.lacks.kind',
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

/** One of the files chosen: what is its own (its title and language), and how far it came. */
interface ChosenFile {
  key: number;
  file: File;
  /** The title its name offered: files that offer the same one are the same thing in several languages. */
  offered: string;
  title: string;
  language: FileLanguage | '';
  /** On the shelf already: only the request to approve it is still to be made. */
  fileId?: string;
  failed?: string;
}

/**
 * FILES ADDED TO A FOLDER, ONE OR SEVERAL (2026-12-27 — the owner, on the shop's poster in seven languages: "so I can push
 * them from the console at once"). The files first, because a name offers its title and often its language; then what they
 * have in common, said once: the kind, a note, the tick that there is no personal data in them, and, where the folder
 * goes outside at all, the request that a colleague approves them. Two people stay needed: only the repeating is gone.
 *
 * THE SAME THING IN SEVERAL LANGUAGES HAS ONE TITLE FIELD. When every name offers the same title, one field holds it for
 * all and each file shows its language; files that differ each have their own.
 *
 * ONE AFTER ANOTHER, AND NONE IS LOST. A file that is refused stays in the sheet with why, the others are on the shelf;
 * pressing again sends only what is left, and never a second time what was already taken. Closing the sheet stops after the
 * file that is under way. The button says what is still missing rather than staying grey in silence.
 */
export function FileAddSheet({
  where,
  folder,
  maxBytes,
  onAdd,
  onAsk,
  onChanged,
  onDone,
  onClose,
}: {
  where: string;
  folder: FileFolder;
  maxBytes: number;
  onAdd: (file: AddedFile) => Promise<{ fileId: string } | { why: string }>;
  /** Asks a colleague to approve one for outside; the refusal in words, or null when it was asked. */
  onAsk: (fileId: string, shops: boolean) => Promise<string | null>;
  /** Something was put on the shelf, and the sheet stays open for the rest. */
  onChanged: () => void;
  onDone: (added: number, asked: boolean) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [files, setFiles] = useState<ChosenFile[]>([]);
  const [kind, setKind] = useState<FileKind | ''>('');
  const [note, setNote] = useState('');
  const [noPersonalData, setNoPersonalData] = useState(false);
  const [ask, setAsk] = useState(false);
  const [shops, setShops] = useState(false);
  const [refused, setRefused] = useState<string[]>([]);
  /** Which of how many is under way. */
  const [going, setGoing] = useState<{ n: number; of: number } | null>(null);
  /** Taken by the shelf since the sheet opened, over every press of the button. */
  const taken = useRef(0);
  const nextKey = useRef(1);
  const closed = useRef(false);
  useEffect(
    () => () => {
      closed.current = true;
    },
    [],
  );

  const mayAsk = !ADMIN_FOLDERS.includes(folder);
  const mayShops = mayAsk && shopsMaySee(folder);
  const oneTitle = files.length > 0 && files.every((f) => f.offered === files[0].offered);
  const lacks = addLacks({ files, kind, noPersonalData });
  const languages = FILE_LANGUAGES.map((l) => ({ value: l, label: languageWords(l, t) }));

  const change = (key: number, what: Partial<ChosenFile>) => setFiles((all) => all.map((f) => (f.key === key ? { ...f, ...what } : f)));

  const choose = (list: File[]) => {
    const no: string[] = [];
    const next = [...files];
    for (const file of list) {
      // The same file chosen a second time is the same file.
      if (next.some((f) => f.file.name === file.name && f.file.size === file.size && f.file.lastModified === file.lastModified)) continue;
      const why = checkFile(file, 'document', maxBytes, UPLOAD_TYPES.document);
      if (why) {
        no.push(`${file.name}: ${refusalWords(why, 'document') ?? t('tower.files.notRead')}`);
        continue;
      }
      if (next.length >= FILES_AT_ONCE) {
        no.push(t('tower.files.add.most', { n: FILES_AT_ONCE }));
        break;
      }
      const offered = offeredFrom(file.name);
      // A title written for the others is not lost by adding one more of the same.
      const like = next.find((f) => f.offered === offered.title);
      next.push({ key: nextKey.current++, file, offered: offered.title, title: like ? like.title : offered.title, language: offered.language });
    }
    setRefused(no);
    // The tick was given for the files that were there: one more is looked at too.
    if (next.length > files.length) setNoPersonalData(false);
    setFiles(next);
  };

  const send = async () => {
    if (lacks !== null || !kind || going) return;
    const left: ChosenFile[] = [];
    let some = false;
    for (let i = 0; i < files.length; i += 1) {
      const f = files[i];
      if (closed.current) break;
      setGoing({ n: i + 1, of: files.length });
      let fileId = f.fileId;
      let failed: string | undefined;
      if (!fileId) {
        try {
          const dataUrl = await readAsDataUrl(f.file);
          const r = await onAdd({ title: f.title.trim(), language: f.language as FileLanguage, kind, ...(note.trim() ? { note: note.trim() } : {}), dataUrl, originalName: f.file.name, noPersonalData: true });
          if ('why' in r) failed = r.why;
          else {
            fileId = r.fileId;
            taken.current += 1;
            some = true;
          }
        } catch (e) {
          failed = refusalWords(e, 'document') ?? t('tower.files.notRead');
        }
      }
      if (fileId && ask && mayAsk) {
        const why = await onAsk(fileId, shops && mayShops);
        if (why) failed = t('tower.files.add.notAsked', { why });
      }
      if (failed) left.push({ ...f, ...(fileId ? { fileId } : {}), failed });
    }
    // Closed under way: what was taken shows on the list behind.
    if (closed.current) return some ? onChanged() : undefined;
    setGoing(null);
    if (!left.length) {
      onChanged();
      return onDone(taken.current, ask && mayAsk);
    }
    setFiles(left);
    if (some) onChanged();
  };

  const busy = going !== null;
  const failedCount = files.filter((f) => f.failed).length;
  const titleField = (value: string, onInput: (title: string) => void) => (
    <label class="cfield">
      <span class="cfield__label">{t('tower.files.f.title')}</span>
      <input class="cinput" maxLength={FILE_TITLE_MAX} disabled={busy} value={value} onInput={(e) => onInput((e.target as HTMLInputElement).value)} />
    </label>
  );

  return (
    <Sheet open onClose={onClose} title={t('tower.files.addTo', { where })}>
      <label class="cfield">
        <span class="cfield__label">{t('tower.files.f.files')}</span>
        <input
          class="cinput"
          type="file"
          multiple
          data-upload="document"
          accept="application/pdf,image/png,image/jpeg"
          disabled={busy}
          onChange={(e) => {
            const input = e.target as HTMLInputElement;
            const list = [...(input.files ?? [])];
            input.value = '';
            if (list.length) choose(list);
          }}
        />
        {refused.map((line) => (
          <span class="cerr" role="alert" key={line}>
            {line}
          </span>
        ))}
        <span class="chint">{uploadHint('document', maxBytes)}</span>
      </label>

      {oneTitle ? titleField(files[0].title, (title) => setFiles((all) => all.map((f) => ({ ...f, title })))) : null}
      {files.length ? (
        <div class="cdocs twr-addfiles">
          {files.map((f) => (
            <div class="cdoc" key={f.key}>
              <span class="cdoc__body">
                <span class="cdoc__meta" role="status">
                  {f.file.name} · {fileSize(f.file.size)}
                </span>
                {oneTitle ? null : titleField(f.title, (title) => change(f.key, { title }))}
                {f.failed ? (
                  <span class="cerr" role="alert">
                    {f.failed}
                  </span>
                ) : null}
              </span>
              <span class="cdoc__acts">
                <ConsolePick bare small label={t('tower.files.f.language')} placeholder={t('tower.files.f.language')} disabled={busy} value={f.language} onChange={(language) => change(f.key, { language: language as FileLanguage })} options={languages} />
                <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} aria-label={t('tower.files.add.leaveOutOne', { name: f.file.name })} onClick={() => setFiles((all) => all.filter((x) => x.key !== f.key))}>
                  {t('tower.files.add.leaveOut')}
                </button>
              </span>
            </div>
          ))}
        </div>
      ) : null}

      <ConsolePick label={t('tower.files.f.kind')} value={kind} disabled={busy} onChange={(k) => setKind(k as FileKind)} options={FILE_KINDS.map((k) => ({ value: k, label: t(KIND_WORDS[k]) }))} />
      <label class="cfield">
        <span class="cfield__label">{t('tower.files.f.note')}</span>
        <textarea class="ctextarea" rows={2} maxLength={FILE_NOTE_MAX} disabled={busy} value={note} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} />
      </label>
      <NoPersonalTick checked={noPersonalData} several={files.length > 1} onChange={setNoPersonalData} />
      {mayAsk ? (
        <label class="cfield cfield--check">
          <input type="checkbox" disabled={busy} checked={ask} onChange={(e) => setAsk((e.target as HTMLInputElement).checked)} />
          <span>{t('tower.files.add.ask')}</span>
        </label>
      ) : null}
      {mayShops && ask ? (
        <label class="cfield cfield--check">
          <input type="checkbox" disabled={busy} checked={shops} onChange={(e) => setShops((e.target as HTMLInputElement).checked)} />
          <span>{t('tower.files.outside.shopsTick')}</span>
        </label>
      ) : null}
      {failedCount && !busy ? (
        <p class="cerr" role="alert">
          {t('tower.files.add.failed', { n: failedCount })}
        </p>
      ) : null}
      <div class="twr-panelend">
        <button type="button" class="cbtn cbtn--primary" disabled={busy || lacks !== null} onClick={() => void send()}>
          {files.length > 1 ? t('tower.files.add.several', { n: files.length }) : t('tower.files.addCta')}
        </button>
        {going ? (
          <span class="chint" role="status">
            {t('tower.files.add.going', { n: going.n, total: going.of })}
          </span>
        ) : lacks ? (
          <span class="chint">{t(LACKS[lacks])}</span>
        ) : null}
      </div>
    </Sheet>
  );
}
