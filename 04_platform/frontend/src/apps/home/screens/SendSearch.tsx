import { useEffect, useRef, useState } from 'preact/hooks';
import { Button } from '../../../shared/ui';
import { useT, type Translate } from '../../../shared/i18n';

/**
 * 2026-12-10 — "SEND THIS SEARCH" (the coordinator's round 10; the owner's standing rule: fewer taps). The finder and the market
 * keep what they were asked in the page's address (homeNav.ts screenAddress). One tap sends it on: the phone's own share sheet
 * where it has one (WhatsApp, a text, an email — whatever this phone sends with), and otherwise the address copied, said in
 * words beside the button. Only where neither is possible does the screen fall back to the line that says how to do it by hand.
 */

/** What the page can do to send its address on, if anything. */
export type SendWay = 'share' | 'copy' | null;

type Sender = { share?: (d: { title?: string; text?: string; url?: string }) => Promise<void>; clipboard?: { writeText?: (s: string) => Promise<void> } };

/** The share sheet first; the clipboard where there is none; nothing where neither is there. */
export function sendWay(nav: Sender | undefined = globalThis.navigator as Sender | undefined): SendWay {
  if (typeof nav?.share === 'function') return 'share';
  if (typeof nav?.clipboard?.writeText === 'function') return 'copy';
  return null;
}

/**
 * Send the address on, with one line saying what it is (2026-12-10, round 11: "Clearing agents in Kenya on SeeBuyGet") — a
 * bare link in a chat says nothing until it is opened. A share the person cancels is their choice — never a copy behind
 * their back; a share sheet that fails for any other reason falls back to the clipboard, which gets the line and the address
 * on one line. 'failed' when nothing could be done.
 */
export async function sendAddress(url: string, title: string, text: string, nav: Sender | undefined = globalThis.navigator as Sender | undefined): Promise<'shared' | 'copied' | 'failed'> {
  if (typeof nav?.share === 'function') {
    try {
      await nav.share({ title, text, url });
      return 'shared';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'shared';
    }
  }
  try {
    if (typeof nav?.clipboard?.writeText !== 'function') return 'failed';
    await nav.clipboard.writeText(text ? `${text} ${url}` : url);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/** The line sent with the finder's search: the place typed and the country chosen, whichever were asked; neither, the plain line. */
export function agentsSaid(t: Translate, asked: { place: string; country: string }, countryName: (code: string) => string): string {
  const where = [asked.place.trim(), asked.country ? countryName(asked.country) : ''].filter(Boolean).join(', ');
  return where ? t('home.send.agentsIn', { where }) : t('home.send.agents');
}

/** The line sent with the market's search: the place it found the loads near. */
export function loadsSaid(t: Translate, place: string | null | undefined): string {
  const near = (place ?? '').trim();
  return near ? t('home.send.loadsNear', { place: near }) : t('home.send.loads');
}

/**
 * The button, and what it did said beside it. `title` names the search in the share sheet (the screen's own title); `text`
 * is the one line in the reader's language that goes with the address (agentsSaid, loadsSaid).
 */
export function SendSearch({ title, text }: { title: string; text: string }) {
  const t = useT();
  const [said, setSaid] = useState<'copied' | 'failed' | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  // Neither a share sheet nor a clipboard (an old browser, a page not served securely): the line that says how, instead.
  if (!sendWay()) return <p class="card__note">{t('home.shareSearch')}</p>;
  return (
    <div class="sendsearch">
      <Button
        variant="outline"
        onClick={async () => {
          const done = await sendAddress(location.href, title, text);
          if (done === 'shared') return;
          setSaid(done);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => setSaid(null), 6000);
        }}
      >
        {t('home.send.button')}
      </Button>
      <p class="card__note sendsearch__said" role="status">
        {said === 'copied' ? t('home.send.copied') : said === 'failed' ? t('home.shareSearch') : ''}
      </p>
    </div>
  );
}
