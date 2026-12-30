import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToString } from 'preact-render-to-string';
import { articles, inAppOnly, siteArticles } from '../../shared/guide/articles';
import { HELP_ROLES, MOST_ASKED, alphabetical, articlePath, forRole, helpPageOf, relatedOf, roleOf, searchArticles } from './help';
import { HelpScreen } from './screens/HelpScreen';
import { pieces } from './helpText';
import { HELP_GROUPS } from '../../shared/guide/articles';
import { FAQ, FAQ_GROUPS } from './screens/WelcomeScreen';
import { t } from '../../shared/i18n';
import { TOPICS } from './screens/ContactScreen';

/*
 * THE HELP CENTRE (/help/ on the front door). What is held to here: every address means one page; search finds an
 * article by any of its words, title first; a role shows that role's help; what is related shares an app; the pages, as
 * built, carry the article's own words — and every "may answer it" points at an article that exists. The site holds the
 * articles about getting in and getting started; the rest are in the apps only (the user, 2026-10-23).
 */
const all = siteArticles();

describe('the help centre', () => {
  it('reads its addresses: the index, an article, writing to us — nothing else', () => {
    expect(helpPageOf('/help/')).toEqual({ kind: 'index' });
    expect(helpPageOf('/help')).toEqual({ kind: 'index' });
    expect(helpPageOf('/help/change-pin/')).toEqual({ kind: 'article', id: 'change-pin' });
    expect(helpPageOf('/help/contact/')).toEqual({ kind: 'contact' });
    expect(helpPageOf('/help/a/b/')).toBeNull();
    expect(helpPageOf('/towns/nairobi/')).toBeNull();
    expect(articlePath('change-pin')).toBe('/help/change-pin/');
  });

  it('finds an article by any of its words, every word typed, title matches first, accents and case aside', () => {
    expect(searchArticles(all, '')).toEqual([]);
    const pin = searchArticles(all, 'PIN');
    expect(pin.length).toBeGreaterThan(2);
    expect(pin[0].title).toMatch(/PIN/);
    expect(searchArticles(all, 'pìn').map((a) => a.id)).toEqual(pin.map((a) => a.id));
    // Every word must be there: a word no article has finds nothing.
    expect(searchArticles(all, 'PIN zzqqxx')).toEqual([]);
  });

  it('shows a role the help of its apps, and everybody all of it', () => {
    expect(forRole(all, null)).toHaveLength(all.length);
    const shop = forRole(all, 'shop');
    expect(shop.every((a) => a.apps.includes('agent'))).toBe(true);
    expect(shop.some((a) => a.id === 'shop-sign-in')).toBe(true);
    for (const r of HELP_ROLES) expect(forRole(all, r.role).length, r.role).toBeGreaterThan(0);
    expect(roleOf('?for=driver')).toBe('driver');
    expect(roleOf('?for=operator')).toBeNull();
  });

  it('relates an article to others in the same apps, never to itself', () => {
    const a = all.find((x) => x.id === 'shop-sign-in')!;
    const related = relatedOf(a, all);
    expect(related.length).toBeGreaterThan(0);
    expect(related.length).toBeLessThanOrEqual(4);
    expect(related.some((x) => x.id === a.id)).toBe(false);
    for (const r of related) expect(r.apps.some((app) => a.apps.includes(app))).toBe(true);
  });

  it('asks nothing of an article that does not exist: most asked and "may answer it" name real ones', () => {
    for (const id of MOST_ASKED) expect(all.some((a) => a.id === id), id).toBe(true);
    for (const topic of TOPICS) for (const id of topic.answers) expect(all.some((a) => a.id === id), `${topic.category}: ${id}`).toBe(true);
    expect(alphabetical(all, 'en')[0].title.localeCompare(alphabetical(all, 'en')[1].title)).toBeLessThanOrEqual(0);
  });

  it('builds an article’s page with its own words, a way back, and a way to write to us about it', () => {
    const html = renderToString(<HelpScreen page={{ kind: 'article', id: 'account-recovery' }} />);
    const a = all.find((x) => x.id === 'account-recovery')!;
    const text = html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    // Every step and note is on the page, in its words — chips and paths drawn without their quotation marks.
    for (const s of [...(a.steps ?? []), ...(a.notes ?? [])]) expect(text, s).toContain(s.replace(/[“”]/g, '').replace(/ › /g, '›').slice(0, 30).replace(/›/g, '›'.normalize()).split('›')[0].trim().slice(0, 20));
    expect((html.match(/<li><p>/g) ?? []).length).toBe(a.steps?.length ?? 0);
    expect(html).toContain('href="/help/"');
    expect(html).toContain('/help/contact/?about=account-recovery');
    // The reader's other articles, under their task headings, beside it; the steps' numbers are the page's own.
    expect(html).toContain('class="hc__side');
    expect(html).toContain('aria-current="page"');
  });

  it('draws a careful note as a warning, and folds the why and the rare cases away', () => {
    const a = all.find((x) => (x.noteKinds ?? []).includes('careful') && (x.noteKinds ?? []).includes('why'))!;
    expect(a).toBeDefined();
    const html = renderToString(<HelpScreen page={{ kind: 'article', id: a.id }} />);
    expect(html).toContain('hc__call--careful');
    // Attributes in any order: the site loads preact/compat (its lazy sheets), which writes `class` where it likes.
    expect(html).toMatch(/<details (?=[^>]*\bclass="hc__fold")(?=[^>]*\bid="why")[^>]*>/);
  });

  it('gives every public article a task heading and a kind for every note', () => {
    for (const a of all) {
      expect(HELP_GROUPS, a.id).toContain(a.group);
      expect((a.noteKinds ?? []).length, a.id).toBe((a.notes ?? []).length);
    }
    // Every heading is used by the apps' help: a reader's help is never under one heading alone.
    for (const g of HELP_GROUPS) expect(articles().some((a) => a.group === g), g).toBe(true);
  });

  // The user, 2026-10-23: "was wondering if we need all the help pages outside the app. Just the info to get started
  // should be enough, and the operational issues could live in the apps" — chosen: getting in and getting started.
  // Signing up is getting started (the integrator, 2026-11-02): 'sign-up' joined the list.
  // 2026-11-30 — four more of getting in (the help audit): the ways a code comes, a country not open yet, the “is this you?”
  // email link, and signing a hub up from an invitation.
  it('holds getting in and getting started only: which app, signing up, signing in, getting back in, papers, a parcel', () => {
    expect(all.map((a) => a.id).sort()).toEqual(
      ['which-sign-in', 'sign-in-codes', 'country-not-open', 'yes-it-is-me', 'invited-to-a-contract', 'hub-from-invitation', 'sign-up', 'shop-sign-in', 'driver-sign-in', 'fleet-sign-in', 'store-sign-in', 'send-sign-in', 'business-sign-in', 'account-recovery', 'when-to-change', 'shop-papers', 'hub-papers', 'business-check', 'follow-shop-order', 'parcel-problem', 'size-price', 'electronic-note', 'when-something-goes-wrong', 'connect-your-shop', 'parcel-from-abroad', 'parcel-in-the-eu',
        // 2026-12-05 — signing up in the Netherlands: the ID number is the card's own, never the BSN.
        'id-number-netherlands',
        // 2026-12-24 — asking the help a question: the field stands at the top of the site's help too.
        'ask-a-question',
        // 2026-12-26 — a computer signed in from the phone: read at the computer, where nobody is signed in yet.
        'connect-computer',
        // 2026-12-26 — a form the phone closed halfway.
        'form-kept',
        // 2026-12-26 — a company that wants to become a partner: read before it has any account.
        'become-a-partner',
        // 2026-12-30 — selling in a chat with an order link, and buying with one: both begin before anybody has an app.
        'sell-in-a-chat', 'buy-with-an-order-link'].sort(),
    );
    // One more, not about getting started: the procedures every consignment note refers to (e-CMR Art. 5(2): 'referred to in
    // the electronic consignment note and readily ascertainable') — read by whoever holds the note, with or without an app.
    // The rest is still every app's own help.
    expect(articles().length).toBeGreaterThan(all.length + 30);
  });

  it('says where an article that moved inside the apps went, and shows none of its words', () => {
    // The guard reads a real one: changing a PIN is the Driver, Fleet and Send apps' own.
    expect(inAppOnly('change-pin')).toEqual(['fleet', 'driver', 'send']);
    expect(inAppOnly('shop-sign-in')).toBeUndefined();
    const html = renderToString(<HelpScreen page={{ kind: 'article', id: 'change-pin' }} />);
    expect(html).toContain('That help is inside the app now');
    for (const app of ['Fleet app', 'Driver app', 'Send app']) expect(html, app).toContain(`<li>${app}</li>`);
    const pin = articles().find((a) => a.id === 'change-pin')!;
    expect(html).not.toContain(pin.title);
    expect(html).not.toContain(pin.summary.slice(0, 40));
  });

  it('answers every front-page question on its own, and never promises a text about a parcel', () => {
    expect(FAQ.length).toBe(FAQ_GROUPS.reduce((n, g) => n + g.items.length, 0));
    for (const [, a] of FAQ) {
      // Quoted alone — by an AI assistant, or a friend — an answer must not lean on the page around it.
      expect(t(a), a).not.toMatch(/this page|above|below/i);
      // The user, 2026-10-11: a receiver is not texted.
      expect(t(a), a).not.toMatch(/code by (message|text|SMS)|we text you/i);
    }
    for (const g of FAQ_GROUPS) expect(g.more.startsWith('/help/'), g.key).toBe(true);
  });

  it('marks what the reader must find: a quoted button as a chip, a quoted route as a path', () => {
    expect(pieces('Tap “Sign in” now.')).toEqual([{ kind: 'text', text: 'Tap ' }, { kind: 'ui', text: 'Sign in' }, { kind: 'text', text: ' now.' }]);
    expect(pieces('Open “Home › Shop settings › Password”, then type it.')).toEqual([{ kind: 'text', text: 'Open ' }, { kind: 'path', steps: ['Home', 'Shop settings', 'Password'] }, { kind: 'text', text: ', then type it.' }]);
    // Other languages' quotation marks are read the same way.
    expect(pieces('Gusa «Ingia».')[1]).toEqual({ kind: 'ui', text: 'Ingia' });
    expect(pieces('Nothing to mark here.')).toEqual([{ kind: 'text', text: 'Nothing to mark here.' }]);
  });

  it('builds the index with every article linked, so a crawler finds each page from it', () => {
    const html = renderToString(<HelpScreen page={{ kind: 'index' }} />);
    for (const a of all) expect(html, a.id).toContain(`href="/help/${a.id}/"`);
  });

  it('2026-12-24 — asks a question where it searched: one field on the index, and an article keeps the search in its bar', () => {
    const index = renderToString(<HelpScreen page={{ kind: 'index' }} />);
    expect(index).toContain('ask__field');
    expect(index).not.toContain('type="search"');
    // An article has no second place to ask.
    const article = renderToString(<HelpScreen page={{ kind: 'article', id: 'account-recovery' }} />);
    expect(article).not.toContain('ask__field');
  });

  it('says an address it does not know is not here, rather than showing an empty page', () => {
    expect(renderToString(<HelpScreen page={{ kind: 'article', id: 'no-such-article' }} />)).toContain('That help page is not here');
  });

  // The user, 2026-10-23: "help pages are a mess with different styles and double links". The help sits in the site's own
  // frame — its top bar (the mark home, Help marked as where you are) and its foot — with no second trail of its own.
  it('sits in the site’s own frame on every help page: the mark home, Help marked as here, the foot, one trail', () => {
    for (const page of [{ kind: 'index' } as const, { kind: 'article', id: all[0].id } as const, { kind: 'contact' } as const]) {
      const html = renderToString(<HelpScreen page={page} />);
      expect(html, page.kind).toMatch(/<div [^>]*\bclass="pub pub--help"/);
      // The brand tile itself, never letters typed on a square.
      expect(html, page.kind).toMatch(/<a (?=[^>]*\bclass="pub__logo")(?=[^>]*\bhref="\/")(?=[^>]*\baria-label="SeeBuyGet front page")[^>]*><img src="\/img\/brand-tile.svg"/);
      expect(html, page.kind).toMatch(/<a href="\/help\/" data-tap="help" aria-current="page">/);
      expect(html, page.kind).toContain('class="pub__foot"');
      expect(html, page.kind).toContain('href="/help/contact/"');
      expect((html.match(/class="hc__crumbs"/g) ?? []).length, page.kind).toBe(page.kind === 'index' ? 0 : 1);
      expect(html, page.kind).not.toContain('hc__logo');
    }
  });

  it('links each article once on the index: what is most asked is not listed again under its task', () => {
    const html = renderToString(<HelpScreen page={{ kind: 'index' }} />);
    for (const a of all) expect((html.match(new RegExp(`href="/help/${a.id}/"`, 'g')) ?? []).length, a.id).toBe(1);
  });

  /*
   * 2026-12-10 — WHAT THE FRONT PAGE CARRIED (the owner: "it's a bit of much scrolling now"): freight on the electronic
   * note's page, how it works for everyone who helps it grow on signing up's — in the page as built, so they are read.
   */
  it('carries the front page’s freight on the electronic note’s page: the boxes, the example note and its three ways', () => {
    const html = renderToString(<HelpScreen page={{ kind: 'article', id: 'electronic-note' }} />);
    const block = html.slice(html.indexOf('id="freight"'), html.indexOf('</section>', html.indexOf('id="freight"')));
    expect(block).toContain(t('help.electronic-note.freightTitle'));
    expect(block).toContain(t('help.electronic-note.freightLede'));
    for (const k of ['box13', 'seals', 'box24'] as const) expect(block, k).toContain(t(`help.electronic-note.${k}`));
    // The example: two parties in one country, the sender's instructions, a seal, the receipt.
    expect(block).toMatch(new RegExp(`role="group"[^>]*aria-label="${t('help.electronic-note.cmrAria')}"|aria-label="${t('help.electronic-note.cmrAria')}"[^>]*role="group"`));
    for (const k of ['cmrSenderValue', 'cmrConsigneeValue', 'cmrSealsValue', 'cmrReceivedValue'] as const) expect(block, k).toContain(t(`help.electronic-note.${k}`));
    // Its three ways, each a real address: the Business app, checking a note, finding a clearing agent.
    for (const [href, word] of [['/business/', 'freightOpen'], ['/?go=verify', 'freightCheck'], ['/?go=agents', 'freightAgents']] as const) {
      expect(block, href).toMatch(new RegExp(`<a (?=[^>]*href="${href.replace(/[?/]/g, '\\$&')}")[^>]*>${t(`help.electronic-note.${word}`)}</a>`));
    }
    // Under the summary, before the steps; named on the page's "On this page".
    expect(html.indexOf('id="freight"')).toBeLessThan(html.indexOf('id="steps"'));
    expect(html).toContain(`href="#freight">${t('help.electronic-note.freightTitle')}</a>`);
  });

  it('carries how it works for everyone who helps it grow on signing up’s page: where a company runs, and where it only matches', () => {
    const html = renderToString(<HelpScreen page={{ kind: 'article', id: 'sign-up' }} />);
    const block = html.slice(html.indexOf('id="grow"'), html.indexOf('</section>', html.indexOf('id="grow"')));
    for (const k of ['growTitle', 'growLede', 'settles', 'settlesBody', 'matches', 'matchesBody'] as const) expect(block, k).toContain(t(`help.sign-up.${k}`));
    // The two told apart by their edge, solid or dashed, never by a colour alone (help.css).
    expect(block).toContain('class="hc__way hc__way--match"');
    expect(readFileSync(join('src', 'apps', 'home', 'help.css'), 'utf8')).toMatch(/\.hc__way--match \{\s*border-style: dashed;/);
    expect(html.indexOf('id="grow"')).toBeLessThan(html.indexOf('id="steps"'));
    // Only where it belongs: the other articles carry no block of their own.
    expect(renderToString(<HelpScreen page={{ kind: 'article', id: 'which-sign-in' }} />)).not.toContain('class="hc__extra"');
  });

  it('names its favicon from the site’s root, so a page below it (/help/<id>/) finds it too', () => {
    const index = readFileSync(join('src', 'apps', 'home', 'index.html'), 'utf8');
    const icons = [...index.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
    expect(icons.length).toBeGreaterThan(2);
    for (const href of icons) expect(href, href).toMatch(/^\/icons\//);
    expect(icons).toContain('/icons/favicon.svg');
  });
});
