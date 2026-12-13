import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { setFlagsFromString } from 'v8';
import { DATA_URL_HEAD_MOST, splitDataUrl } from './data-url';
import { decodeAudio } from './decode-audio';
import { decodeDocument } from './decode-document';
import { decodeImage } from './decode-image';
import { UPLOAD_LIMITS } from './upload-limits';

/**
 * 2026-12-13 — AN UPLOAD IS READ WITHOUT A PATTERN OVER ITS BYTES (data-url.ts says why). The staff library's end-to-end test
 * added a 3 MB file and was answered a 500 on the pipeline, and nowhere else: every reader matched the whole data URL with
 * one pattern, which holds for megabytes only while the engine optimizes it, and V8 stops optimizing in a process that has
 * made a great deal of code. A company's paper of 3 MB on a server that has run for a while was in the same danger.
 */
describe('a data URL taken apart', () => {
  const HEAD = /^data:(application\/pdf|image\/png)(?:;[a-z0-9=._+-]+)*;base64$/i;
  /** A PDF of exactly this many bytes. */
  const pdf = (bytes: number) => `data:application/pdf;base64,${Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(bytes - 9, 0x20)]).toString('base64')}`;

  it('gives the type and the body: the first comma ends the head, parameters and all, spaces around it dropped', () => {
    expect(splitDataUrl('data:application/pdf;base64,JVBERi0=', HEAD)).toEqual({ type: 'application/pdf', body: 'JVBERi0=' });
    expect(splitDataUrl('  data:IMAGE/PNG;name=a.png;base64,iVBORw==\n', HEAD)).toEqual({ type: 'IMAGE/PNG', body: 'iVBORw==' });
  });

  it('is nothing where it is not such a URL: no comma, no body, another type, no "base64", or a character that does not belong', () => {
    const longHead = `data:application/pdf;${'a=b;'.repeat(60)}base64`;
    expect(longHead.length).toBeGreaterThan(DATA_URL_HEAD_MOST);
    const not: unknown[] = [
      undefined,
      null,
      42,
      '',
      'JVBERi0=',
      'data:application/pdf;base64',
      'data:application/pdf;base64,',
      'data:text/html;base64,PGI+',
      'data:application/pdf,JVBERi0=',
      'data:application/pdf;base64,JVBE Ri0=',
      'data:application/pdf;base64,JVBERi0=\nJVBERi0=',
      'data:application/pdf;base64,JVBERi0=,JVBERi0=',
      'data:application/pdf;base64,%4A',
      'xdata:application/pdf;base64,JVBERi0=',
      `${longHead},JVBERi0=`,
    ];
    for (const no of not) expect(splitDataUrl(no, HEAD)).toBeUndefined();
  });

  describe('with the engine’s optimization of patterns switched off, as V8 switches it off by itself in a long-lived process', () => {
    beforeAll(() => setFlagsFromString('--no-regexp-optimization'));
    afterAll(() => setFlagsFromString('--regexp-optimization'));

    it('the control: one pattern over the whole URL, as every reader had it, overflows on a file of 3 MB', () => {
      // Made here, under the switch: a pattern keeps the code it was first run with. If this stops throwing, the engine
      // has changed and the control can go; the readers below stay right either way.
      const whole = new RegExp('^data:(application\\/pdf)(?:;[a-z0-9=._+-]+)*;base64,([A-Za-z0-9+/=]+)$', 'i');
      expect(() => whole.exec(pdf(3 * 1024 * 1024))).toThrow(/Maximum call stack size exceeded/);
    });

    it('a file as large as the largest any route takes is read all the same, and a wrong character at its very end is found', () => {
      const most = Math.max(...Object.values(UPLOAD_LIMITS));
      expect(most).toBe(UPLOAD_LIMITS.staffFile);
      const url = pdf(most);
      const out = decodeDocument(url, most);
      expect(out.contentType).toBe('application/pdf');
      expect(out.bytes.length).toBe(most);
      expect(() => decodeDocument(`${url.slice(0, -1)}%`, most)).toThrow(/PDF/);
      // A paper at its own most (8 MB), the file the danger was real for before the library existed.
      expect(decodeDocument(pdf(UPLOAD_LIMITS.document), UPLOAD_LIMITS.document).bytes.length).toBe(UPLOAD_LIMITS.document);
    });

    it('a photograph and a recording at their own most are read too', () => {
      const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(UPLOAD_LIMITS.photo - 8, 7)]);
      expect(decodeImage(`data:image/png;base64,${png.toString('base64')}`, UPLOAD_LIMITS.photo).bytes.length).toBe(UPLOAD_LIMITS.photo);
      const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(UPLOAD_LIMITS.voice - 4, 7)]);
      expect(decodeAudio(`data:audio/webm;codecs=opus;base64,${webm.toString('base64')}`, UPLOAD_LIMITS.voice).bytes.length).toBe(UPLOAD_LIMITS.voice);
    });
  });

  it('no reader in the server matches a pattern over a file’s bytes: nothing pairs "base64," with a group, a class or a dot', () => {
    const SRC = join(__dirname, '..', '..');
    const sources = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(join(dir, e.name)) : e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts') ? [join(dir, e.name)] : []));
    const files = sources(SRC);
    // A guard that saw nothing proves nothing.
    expect(files.length).toBeGreaterThan(500);
    expect(files.some((f) => f.endsWith('decode-document.ts'))).toBe(true);
    const found = files.filter((f) => /base64,[([.\\]/.test(readFileSync(f, 'utf8'))).map((f) => f.slice(SRC.length + 1).replace(/\\/g, '/'));
    expect(found).toEqual([]);
  });
});
