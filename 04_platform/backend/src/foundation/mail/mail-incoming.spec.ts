import { execFileSync } from 'child_process';
import { join } from 'path';
import { pathToFileURL } from 'url';
import { INCOMING_MOST_WORDS, incomingKey, isAutomatic, isConfirmed, isOurs, ownWords, readIncoming, signIncoming } from './mail-incoming';

/** 2026-12-29 — an email that arrives at a country's address: whose it is, whether a person wrote it, and what they wrote themselves. */
const NOW = Date.parse('2026-12-29T09:00:00Z');
const at = String(NOW);
const envelope = (raw: Buffer, more: object = {}) => {
  const e = { to: 'support@ethiopia.seebuyget.com', from: 'selam@example.com', at, ...more };
  return { ...e, signature: signIncoming(raw, e, 'k') };
};
const email = (headers: string[], body: string) => Buffer.from([...headers, '', body].join('\r\n'), 'utf8');
const PASS = 'Authentication-Results: mx.cloudflare.net; spf=pass; dkim=pass; dmarc=pass';

describe('handed in by our own program, and by nobody else', () => {
  const raw = Buffer.from('From: a@b.example\r\n\r\nHello');

  it('is believed by its signature over the bytes, the two addresses and the moment', () => {
    const e = envelope(raw);
    expect(isOurs(raw, e, 'k', NOW)).toBe(true);
    expect(isOurs(raw, e, 'another key', NOW)).toBe(false);
    expect(isOurs(Buffer.concat([raw, Buffer.from('!')]), e, 'k', NOW)).toBe(false);
    expect(isOurs(raw, { ...e, to: 'finance@ethiopia.seebuyget.com' }, 'k', NOW)).toBe(false);
    expect(isOurs(raw, { ...e, from: 'somebody@else.example' }, 'k', NOW)).toBe(false);
    expect(isOurs(raw, { ...e, signature: '' }, 'k', NOW)).toBe(false);
  });

  it('is worth nothing when it is sent again later', () => {
    const e = envelope(raw);
    expect(isOurs(raw, e, 'k', NOW + 9 * 60_000)).toBe(true);
    expect(isOurs(raw, e, 'k', NOW + 11 * 60_000)).toBe(false);
    expect(isOurs(raw, e, 'k', NOW - 11 * 60_000)).toBe(false);
  });

  it('the program at Cloudflare signs it as this server reads it', () => {
    // The program itself, as it stands in mail-in/: an email with letters outside ASCII in its address, too.
    const worker = pathToFileURL(join(__dirname, '../../../../mail-in/worker.js')).href;
    const script = `import(${JSON.stringify(worker)}).then(async (w) => process.stdout.write(JSON.stringify(await w.signed(Buffer.from('From: x\\r\\n\\r\\nሰላም'), 'support@ethiopia.seebuyget.com', 'ሰላም@example.com', 'k', ${NOW}))))`;
    const h = JSON.parse(execFileSync(process.execPath, ['-e', script], { encoding: 'utf8' })) as Record<string, string>;
    const e = { to: h['x-sbg-mail-to'], from: h['x-sbg-mail-from'], at: h['x-sbg-mail-at'], signature: h['x-sbg-mail-sign'] };
    expect(isOurs(Buffer.from('From: x\r\n\r\nሰላም'), e, 'k', NOW)).toBe(true);
    expect(decodeURIComponent(e.from)).toBe('ሰላም@example.com');
  });

  it('a server without a key takes nothing in; a laptop has one of its own', () => {
    expect(incomingKey({}, false)).toBeUndefined();
    expect(incomingKey({}, true)).toBe('sandbox-mail-in');
    expect(incomingKey({ MAIL_INCOMING_KEY: ' abc ' }, false)).toBe('abc');
  });
});

describe('who wrote it', () => {
  const h = (value: string) => [{ key: 'authentication-results', value }];

  it('is confirmed where their own domain stands behind it, as Cloudflare found', () => {
    expect(isConfirmed(h('mx.cloudflare.net; spf=pass; dkim=pass; dmarc=pass'), 'a@example.com')).toBe(true);
    expect(isConfirmed(h('mx.cloudflare.net; dkim=pass header.d=example.com; dmarc=none'), 'a@mail.example.com')).toBe(true);
    expect(isConfirmed(h('mx.cloudflare.net; spf=pass smtp.mailfrom=b@example.com; dmarc=none'), 'a@example.com')).toBe(true);
    expect(isConfirmed(h('mx.cloudflare.net; dkim=pass header.d=mailer.example; spf=pass smtp.mailfrom=mailer.example; dmarc=none'), 'a@example.com')).toBe(false);
    expect(isConfirmed(h('mx.cloudflare.net; dkim=pass header.d=example.com; dmarc=fail'), 'a@example.com')).toBe(false);
    expect(isConfirmed([], 'a@example.com')).toBe(false);
  });

  it('is not, by a line the sender put in themselves', () => {
    expect(isConfirmed(h('mail.example.com; dmarc=pass'), 'a@example.com')).toBe(false);
    expect(isConfirmed([...h('mx.cloudflare.net; dmarc=fail'), ...h('mx.cloudflare.net; dmarc=pass')], 'a@example.com')).toBe(false);
  });

  it('a machine: an automatic answer, what came back, a newsletter — never answered', () => {
    const no = (headers: Array<{ key: string; value: string }>, from = 'a@b.example', env = 'a@b.example') => isAutomatic(headers, env, from);
    expect(no([])).toBe(false);
    expect(no([{ key: 'auto-submitted', value: 'no' }])).toBe(false);
    expect(no([{ key: 'auto-submitted', value: 'auto-replied' }])).toBe(true);
    expect(no([{ key: 'precedence', value: 'bulk' }])).toBe(true);
    expect(no([{ key: 'list-id', value: '<x>' }])).toBe(true);
    expect(no([], 'a@b.example', '')).toBe(true);
    for (const from of ['mailer-daemon@b.example', 'no-reply@b.example', 'noreply@b.example', 'postmaster@b.example']) expect(no([], from)).toBe(true);
    expect(no([], 'noreen@b.example')).toBe(false);
  });
});

describe('what they wrote themselves', () => {
  const ours = '> Where is it now?\n>\n> It is at the shop.\n';

  it.each([
    ['Gmail', `Thank you, I have it.\n\nOn Tue, 29 Dec 2026 at 10:04, SeeBuyGet Ethiopia <support@ethiopia.seebuyget.com> wrote:\n\n${ours}`],
    ['Gmail, broken over two lines', `Thank you, I have it.\n\nOn Tue, 29 Dec 2026 at 10:04, SeeBuyGet Ethiopia\n<support@ethiopia.seebuyget.com> wrote:\n\n${ours}`],
    ['Dutch', `Thank you, I have it.\n\nOp di 29 dec 2026 om 10:04 schreef SeeBuyGet Ethiopia <\nsupport@ethiopia.seebuyget.com>:\n\n${ours}`],
    ['Amharic', `Thank you, I have it.\n\nበማክሰ 29 ዲሴም 2026 በ10:04 ላይ SeeBuyGet እንዲህ ጽፏል፦\n\n${ours}`],
    ['Arabic digits', `Thank you, I have it.\n\nفي ٢٩ ديسمبر ٢٠٢٦ كتب SeeBuyGet:\n\n${ours}`],
    ['Outlook', 'Thank you, I have it.\n\nFrom: SeeBuyGet Ethiopia <support@ethiopia.seebuyget.com>\nSent: Tuesday, 29 December 2026 10:04\nTo: Selam <selam@example.com>\nSubject: Re: My parcel (SBG-ABCDEF)\n\nWhere is it now?'],
    ['Outlook, Dutch', 'Thank you, I have it.\n\nVan: SeeBuyGet Ethiopia <support@ethiopia.seebuyget.com>\nVerzonden: dinsdag 29 december 2026 10:04\nAan: Selam <selam@example.com>\nOnderwerp: Re: My parcel\n\nWhere is it now?'],
    ['Outlook, Bulgarian', 'Thank you, I have it.\n\nОт: SeeBuyGet <support@ethiopia.seebuyget.com>\nИзпратено: вторник\nДо: Selam <selam@example.com>\nТема: Re: My parcel\n\nWhere is it now?'],
    ['an older Outlook', 'Thank you, I have it.\n\n-----Original Message-----\nFrom: SeeBuyGet\n\nWhere is it now?'],
    ['a phone, with the name under it', 'Thank you, I have it.\n\n-- \nSelam Bekele\n+251 911 000000'],
  ])('without what they answer to: %s', (_, text) => {
    expect(ownWords(text)).toBe('Thank you, I have it.');
  });

  it('keeps a line of their own that ends in a colon, and lists with colons in them', () => {
    expect(ownWords(`My answer to your question:\n\n${ours}`)).toBe('My answer to your question:');
    const list = 'What I sent:\nColour: blue\nSize: large\nNumber: 3';
    expect(ownWords(list)).toBe(list);
  });

  it('keeps what they wrote between the lines or under them', () => {
    // Question by question: the questions stay, for without them the answers say nothing.
    const between = '> Where is it now?\nAt the shop in Bole.\n> And who has it?\nMy brother.';
    expect(ownWords(between)).toBe(between);
    expect(ownWords('> Where is it now?\n\nAt the shop in Bole.')).toBe('At the shop in Bole.');
    expect(ownWords('On 29 Dec 2026, SeeBuyGet wrote:\n> Where is it now?\n> It is late.\n\nAt the shop in Bole.')).toBe('At the shop in Bole.');
  });
});

describe('an email read', () => {
  it('its words, its name and the names of its files — the files themselves are not kept', async () => {
    const raw = email(
      [PASS, 'From: =?utf-8?B?4Yiw4YiL4Yid?= <Selam@Example.com>', 'To: support@ethiopia.seebuyget.com', 'Subject: My   parcel', 'Message-ID: <1@example.com>', 'Content-Type: multipart/mixed; boundary=b', 'MIME-Version: 1.0'],
      ['--b', 'Content-Type: text/plain; charset=utf-8', '', 'Where is it?', '--b', 'Content-Type: application/pdf; name="invoice.pdf"', 'Content-Disposition: attachment; filename="invoice.pdf"', 'Content-Transfer-Encoding: base64', '', 'JVBERg==', '--b--', ''].join('\r\n'),
    );
    expect(await readIncoming(raw, 'bounce@example.com')).toEqual({ from: 'selam@example.com', name: 'ሰላም', subject: 'My parcel', text: 'Where is it?', cut: false, files: ['invoice.pdf'], messageId: '<1@example.com>', confirmed: true, automatic: false });
  });

  it('one that has only a laid-out version is read as words, and nothing of it is kept as a page', async () => {
    const raw = email([PASS, 'From: a@example.com', 'Subject: x', 'Content-Type: text/html; charset=utf-8'], '<html><head><style>p{}</style></head><body><p>Where is it?</p><script>alert(1)</script><p>It is <b>late</b>.</p></body></html>');
    const read = await readIncoming(raw, 'a@example.com');
    expect(read!.text).toMatch(/^Where is it\?\s+It is \**late\**\.$/);
    expect(read!.text).not.toContain('alert');
  });

  it('a very long one is cut off, and says so', async () => {
    const read = await readIncoming(email([PASS, 'From: a@example.com', 'Subject: x'], 'word '.repeat(4000)), 'a@example.com');
    expect(read).toMatchObject({ cut: true });
    expect(read!.text).toHaveLength(INCOMING_MOST_WORDS);
  });
});
