import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToString } from 'preact-render-to-string';
import { t } from '../../shared/i18n';
import { enFront } from '../../shared/i18n/catalogs/en.front';
import { enHelp } from '../../shared/i18n/catalogs/en.help';
import { PublicShell, Marked } from './screens/PublicShell';
import { FAQ_GROUPS, WelcomeScreen } from './screens/WelcomeScreen';
import type { HomeActions } from './useHomeApp';
import { RolesScreen } from './screens/RolesScreen';
import { ROLES, roleMeta } from './logic';
import { ALL_PAGE_LOCALES } from './sitePaths';

/*
 * THE FRONT PAGE, RESTYLED. What is held to here: the page as it is built (no network, no device) states nothing the
 * network did not measure; its examples stay in one country; the foot leads to how SeeBuyGet treats your data and to
 * its cookies; the one orange phrase stays inside its sentence.
 */
const page = () =>
  renderToString(
    <PublicShell readAloud={() => ''}>
      <WelcomeScreen actions={{} as HomeActions} />
    </PublicShell>,
  );

/** Where a piece of the page starts, failing loudly when it is not there. */
const at0 = (html: string, s: string) => {
  const i = html.indexOf(s);
  if (i < 0) throw new Error(`not on the page: ${s}`);
  return i;
};

describe('the front page', () => {
  it('says where it is live and what it counted only once the server has said so', () => {
    const html = page();
    expect(html).not.toContain(t('front.live'));
    expect(html).not.toContain('class="fr__stats"');
  });

  it('keeps every example in one country — the label, the steps and the consignment note (in the help now)', () => {
    expect(enHelp['help.electronic-note.cmrSenderValue']).toMatch(/, KE$/);
    expect(enHelp['help.electronic-note.cmrConsigneeValue']).toMatch(/, KE$/);
    const places = [enFront['front.label.fromPlace'], enFront['front.label.toPlace'], enFront['front.ladder.example']].join(' ');
    for (const elsewhere of ['Kampala', 'Uganda', 'Tanzania', 'Dar es Salaam', 'Lilongwe', 'Kigali', 'Addis', ', UG', ', TZ']) expect(places).not.toContain(elsewhere);
  });

  it('names no towns; how it works for everyone who helps it grow is in the help about signing up, where SeeBuyGet only matches too', () => {
    const html = page();
    expect(html).not.toMatch(/href="\/towns\//);
    // 2026-12-10 — off the front page (the owner: "it's a bit of much scrolling now"); the earn sign leads to it.
    expect(html).not.toContain(t('help.sign-up.growTitle'));
    expect(html).not.toContain('fr__way');
    // Where it only matches, the money is not SeeBuyGet's to set or pay — said in the block and in who earns what alike.
    expect(enHelp['help.sign-up.matchesBody']).toMatch(/price and the money stay between you and whoever you carry for/);
    expect(enHelp['help.sign-up.note10']).toMatch(/only matches/);
  });

  /*
   * 2026-12-10 — SHORTER AT THE BOTTOM (the owner: "What do you recommend for the many lines of text towards the bottom of
   * the homepage? can't we rather group them in footer icons?"). The four promises went (the parcel's journey says them);
   * freight went to the electronic note's help page; the questions show their groups' titles only.
   */
  it('carries no trust strip and no freight section: freight is one tap away in the help, from the top bar', () => {
    const html = page();
    for (const gone of ['fr__trust', 'id="freight"', 'fr__cmr', 'fr__boxes', 'fr__freight']) expect(html, gone).not.toContain(gone);
    expect(Object.keys(enFront).filter((k) => /^front\.(trust|freight|cmr|grow)\./.test(k))).toEqual([]);
    const bar = html.slice(at0(html, 'class="pub__top"'), html.indexOf('</header>'));
    expect(bar).toMatch(new RegExp(`<a (?=[^>]*class="pub__wide")(?=[^>]*href="/help/electronic-note/#freight")[^>]*>${t('front.nav.freight')}</a>`));
  });

  it('shows the questions’ groups as folds, closed, with every question and the way on to its help inside', () => {
    const html = page();
    const faq = html.slice(at0(html, 'id="land-faq"'), html.indexOf('</section>', html.indexOf('id="land-faq"')));
    const groups = [...faq.matchAll(/<details class="fr__faqgroup">([\s\S]*?)<\/a>\s*<\/details>/g)].map((m) => m[1]);
    expect(groups).toHaveLength(FAQ_GROUPS.length);
    FAQ_GROUPS.forEach((g, i) => {
      // Its title is what shows; the chevron beside it turns over when it is open (public.css).
      expect(groups[i], g.key).toMatch(new RegExp(`^<summary><h3 class="fr__h3">${t(g.title)}</h3><svg [^>]*class="fr__faqchev"`));
      for (const [q, a] of g.items) {
        expect(groups[i], q).toContain(`<summary>${t(q)}</summary>`);
        expect(groups[i], a).toContain(`<p>${t(a)}</p>`);
      }
      // Whatever order its attributes are in (preact/compat puts `class` last).
      expect(groups[i], g.key).toMatch(/<a (?=[^>]*class="fr__more")[^>]*>[^<]+ →$/);
      expect(groups[i], g.key).toContain(`href="${g.more}"`);
      expect(groups[i], g.key).toContain(`${t(g.moreLabel)} →`);
    });
    // Closed as built: nothing opens a group but a tap.
    expect(faq).not.toMatch(/<details[^>]* open/);
  });

  it('states no figure on who earns what: each country sets its own fees', () => {
    // 2026-12-10 — the board left the front page for the help about signing up (note 10); the journey says who works where.
    const board = [...Object.entries(enFront).filter(([k]) => k.startsWith('front.board.') || k.startsWith('front.earn.') || k.startsWith('front.journey.who.')), ['help.sign-up.note10', enHelp['help.sign-up.note10']]];
    expect(board.length).toBeGreaterThan(8);
    for (const [k, v] of board) expect(v, k).not.toMatch(/\d|KES|KSh|%/);
  });

  /*
   * 2026-12-10 — THE OWNER'S TOP BAR AND MIDDLE: "Welcome back" and its list of apps went into "Apps ›" in the top bar, the
   * language got a button there, and the six steps and the board gave way to one parcel's journey.
   */
  it('has no "Welcome back" strip, no six steps and no board; the earn sign leads to who earns what in the help', () => {
    const html = page();
    for (const gone of ['fr__back', 'fr__rail', 'fr__board', 'id="fr-ladder"']) expect(html, gone).not.toContain(gone);
    const sign = html.slice(at0(html, 'id="earn"'), html.indexOf('</section>', html.indexOf('id="earn"')));
    expect(sign).toContain(t('front.earn.sign'));
    expect(sign).toContain(t('front.earn.lede'));
    expect(sign).toMatch(new RegExp(`<a href="/help/sign-up/"[^>]*>${t('front.board.title')} →</a>`));
    expect(sign.match(/class="fr__join"/g)).toHaveLength(ROLES.length);
  });

  it('carries the journey’s seven stops as words in the finished page, before the animation is fetched', () => {
    const html = page();
    expect(at0(html, 'class="fr__tiles"')).toBeLessThan(at0(html, 'id="fr-journey"'));
    expect(at0(html, 'id="fr-journey"')).toBeLessThan(at0(html, 'id="earn"'));
    const list = (html.match(/<ol class="fr__stops">([\s\S]*?)<\/ol>/) ?? ['', ''])[1];
    const stops = [...list.matchAll(/<b>([^<]+)<\/b>/g)].map((m) => m[1]);
    expect(stops).toEqual(['Booked', 'At the shop', 'On the bus', 'At the hub', 'On the way to the shop', 'On the shelf', 'Collected']);
    expect(html).toContain(t('front.journey.sub'));
    // How to move it is said by the journey itself, once it can be moved: the plain list cannot be.
    expect(html).not.toContain(t('front.journey.tap'));
    expect(html).not.toContain('class="jr');
  });

  it('as built, the bar offers the language by its code and "Sign in" — the apps are the browser’s to add', () => {
    const html = page();
    const bar = html.slice(at0(html, 'class="pub__top"'), html.indexOf('</header>'));
    // Its name starts with what it shows (round 13: label in name).
    expect(bar).toMatch(/<button (?=[^>]*class="pub__lang")(?=[^>]*aria-label="EN, Language: English")[^>]*>EN<\/button>/);
    // "Sign in →" in the box "Apps ›" will fill: the other word is only an attribute, drawn unseen by the sheet, so the bar
    // does not move when it turns, and the page's text holds only the word shown (round 14).
    expect(bar).toMatch(
      new RegExp(`<a (?=[^>]*href="/\\?go=signin")(?=[^>]*class="pub__signin pub__twin")(?=[^>]*data-other="${t('front.nav.apps')} ›")[^>]*><span>${t('front.nav.signIn')} →</span></a>`),
    );
    expect(bar).not.toContain('aria-hidden');
    expect(bar).not.toContain('pub__apps');
    // Track left the phone's bar (pub__wide is hidden on a phone, public.css): the tracking field leads the page itself.
    expect(bar).toMatch(/<a (?=[^>]*class="pub__wide")(?=[^>]*href="\/#track")[^>]*>/);
    expect(bar).not.toMatch(/<a href="\/#track">/);
  });

  it('leads from its foot to how SeeBuyGet treats your data and to its cookies', () => {
    const html = page();
    expect(html).toContain(`href="/privacy/">${t('front.foot.data')}<`);
    expect(html).toContain(`href="/cookies/">${t('front.foot.cookies')}<`);
  });

  /*
   * 2026-12-10 — THE FOOT ON A PHONE: ONE ROW OF FOUR (the owner: "can't we rather group them in footer icons?"). Each an
   * icon with its word, a <details> that works before any script; the links real addresses in the page. Wider, the columns.
   */
  it('on a phone, puts the foot in one row of four folds — an icon and its word each, the links real addresses inside', () => {
    const html = page();
    const row = (html.match(/<nav [^>]*class="pub__footrow"[^>]*>([\s\S]*?)<\/nav>\s*<\/details>\s*<\/nav>/) ?? ['', ''])[0];
    const groups = [...row.matchAll(/<details (?=[^>]*class="pub__footgrp")(?=[^>]*name="pub-foot")[^>]*>([\s\S]*?)<\/details>/g)].map((m) => m[1]);
    expect(groups).toHaveLength(4);
    // Each group's word is said in words under its icon — never the icon alone — and nothing is open as built.
    const words = groups.map((g) => (g.match(/<summary><span class="pub__footicon">(?:<svg[\s\S]*?<\/svg>){2}<\/span><span>([^<]+)<\/span><\/summary>/) ?? ['', ''])[1]);
    expect(words).toEqual([t('front.foot.colUse'), t('front.foot.colHelp'), t('front.foot.colData'), t('front.foot.language')]);
    expect(row).not.toMatch(/<details[^>]* open/);
    // The same links as the columns, each a real address; the languages in the last.
    const hrefs = (part: string) => [...part.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);
    const columns = (html.match(/<nav [^>]*class="pub__footnav"[^>]*>([\s\S]*?)<\/nav>/) ?? ['', ''])[1];
    expect(groups.slice(0, 3).flatMap(hrefs)).toEqual(hrefs(columns));
    expect(hrefs(columns)).toEqual(expect.arrayContaining(['/send/', '/help/', '/help/contact/', '/terms/', '/privacy/', '/cookies/']));
    expect(groups[3]).toContain('class="pub__langs"');
    expect(groups[3].match(/hreflang="/g)).toHaveLength(ALL_PAGE_LOCALES.length);
  });

  it('draws the row on a phone only: a tap target of 44 px at least, and the open one marked by a rule and a turned chevron', () => {
    const css = readFileSync('src/apps/home/public.css', 'utf8');
    // Not drawn wider than a phone: hidden first, shown only in the phone's media query after it.
    const hidden = css.search(/\.pub__footrow \{\s*display: none;/);
    expect(hidden).toBeGreaterThan(0);
    const phone = css.slice(hidden);
    const media = phone.slice(phone.indexOf('@media (max-width: 600px)'), phone.indexOf('/* ----------------------------------------- the pages written to be quoted'));
    expect(media).toMatch(/\.pub__footnav,\s*\.pub__footin > \.pub__langs \{\s*display: none;/);
    expect(media).toMatch(/\.pub__footrow \{\s*display: block;/);
    const summary = media.slice(media.indexOf('.pub__footgrp > summary {'), media.indexOf('}', media.indexOf('.pub__footgrp > summary {')));
    expect(Number(summary.match(/height: ([\d.]+)rem;/)?.[1]) * 16).toBeGreaterThanOrEqual(44);
    expect(summary).toContain('width: 25%;');
    expect(media).toMatch(/\.pub__footgrp\[open\] > summary \{\s*box-shadow: inset 0 -3px 0 var\(--p-ink\);/);
    expect(media).toMatch(/\.pub__footgrp\[open\] > summary \.pub__footchev \{\s*transform: rotate\(180deg\);/);
    expect(media).toMatch(/\.pub__footlinks a \{\s*min-height: 44px;/);
    expect(media).toMatch(/\.pub__footgrp > summary:focus-visible \{\s*outline: 2px solid/);
  });

  it('leads from the foot’s Use SeeBuyGet to freight in the help, in the columns and the phone’s row alike', () => {
    // 2026-12-10 (round 17) — freight left the front page; on a phone the top bar's Freight is not drawn.
    const html = page();
    const link = new RegExp(`<a href="/help/electronic-note/#freight">${t('front.foot.freight')}</a>`, 'g');
    const columns = (html.match(/<nav [^>]*class="pub__footnav"[^>]*>([\s\S]*?)<\/nav>/) ?? ['', ''])[1];
    const row = html.slice(html.indexOf('class="pub__footrow"'));
    expect(columns.match(link)).toHaveLength(1);
    expect(row.match(link)).toHaveLength(1);
    expect(enFront['front.foot.freight']).toBe('Freight and the consignment note');
  });

  it('names each open group over its links where a browser keeps two open — and only then', () => {
    // Round 17: a browser that ignores name="pub-foot" can open two; each list then carries its group's name.
    const html = page();
    const row = html.slice(html.indexOf('class="pub__footrow"'));
    const named = [...row.matchAll(/<div class="pub__footlinks"><span (?=[^>]*class="pub__footgh")(?=[^>]*aria-hidden="true")[^>]*>([^<]+)<\/span>/g)].map((m) => m[1]);
    expect(named).toEqual([t('front.foot.colUse'), t('front.foot.colHelp'), t('front.foot.colData')]);
    const css = readFileSync('src/apps/home/public.css', 'utf8');
    const media = css.slice(css.search(/\.pub__footrow \{\s*display: none;/));
    // Hidden as a rule; shown for a later open group by the sibling rule every browser reads…
    expect(media).toMatch(/\.pub__footgh \{\s*display: none;/);
    expect(media).toMatch(/\.pub__footgrp\[open\] ~ \.pub__footgrp\[open\] \.pub__footgh,\s*\.pub__footgrp\[open\] ~ \.pub__footgrp\[open\] \.pub__langs \.pub__footh \{\s*display: block;/);
    // …and for the first by :has(), in a rule of its own: in one list with the sibling rule, a browser that cannot read
    // :has() would drop both.
    expect(media).toMatch(/\.pub__footgrp\[open\]:has\(~ \.pub__footgrp\[open\]\) \.pub__footgh,\s*\.pub__footgrp\[open\]:has\(~ \.pub__footgrp\[open\]\) \.pub__langs \.pub__footh \{\s*display: block;/);
    for (const m of media.matchAll(/([^{}]+)\{/g)) if (m[1].includes(':has(')) expect(m[1], 'a :has() rule shares its list with another').not.toMatch(/\[open\] ~ \.pub__footgrp\[open\] \.pub__/);
  });

  it('tracks with a plain form that works before any script has run', () => {
    // Whatever order its attributes are in: preact/compat (the sheets' portal, 2026-11-02) puts `class` last.
    expect(page()).toMatch(/<form (?=[^>]*class="fr__track")(?=[^>]*id="track")(?=[^>]*action="\/send\/")(?=[^>]*method="get")[^>]*>[\s\S]*name="track"/);
  });

  it('puts every way in as a large tile in the first screen, each a real address that works with no script', () => {
    // 2026-12-09 — the owner: "these links are far down on a mobile version". As the page is built: no script has run.
    const html = page();
    const tiles = (html.match(/<nav [^>]*class="fr__tiles"[^>]*>([\s\S]*?)<\/nav>/) ?? ['', ''])[1];
    const hrefs = [...tiles.matchAll(/<a [^>]*href="([^"]+)"[^>]*>[\s\S]*?<span>([^<]+)<\/span>/g)].map((m) => [m[1], m[2]]);
    expect(hrefs).toEqual([
      ['#track', t('front.tile.track')],
      ['/?go=agents', t('front.tile.agents')],
      ['/?go=verify', t('front.tile.verify')],
      ['#earn', t('front.tile.earn')],
    ]);
    // 2026-12-28 — above it, what SeeBuyGet moves: a parcel, or freight, each with its own way in.
    const choices = (html.match(/<nav [^>]*class="fr__choices"[^>]*>([\s\S]*?)<\/nav>/) ?? ['', ''])[1];
    expect([...choices.matchAll(/<a [^>]*href="([^"]+)"[^>]*>[\s\S]*?<span [^>]*>([^<]+)<\/span>/g)].map((m) => [m[1], m[2]])).toEqual([
      ['/send/', t('front.choice.parcel')],
      ['/for/business/', t('front.choice.freight')],
    ]);
    expect(html.indexOf('class="fr__choices"')).toBeLessThan(html.indexOf('id="land-track"'));
    // Under the tracking field, before the steps and the sign. (Freight, with its own three ways, is in the help now.)
    const at = (s: string) => html.indexOf(s);
    expect(at('id="land-track"')).toBeLessThan(at('class="fr__tiles"'));
    expect(at('class="fr__tiles"')).toBeLessThan(at('id="fr-journey"'));
    expect(at('class="fr__tiles"')).toBeLessThan(at('id="earn"'));
    // The tracking field asks the phone for a "go" key and plain text.
    expect(html).toMatch(/<input (?=[^>]*id="land-track")(?=[^>]*enterkeyhint="go")(?=[^>]*inputmode="text")[^>]*>/i);
  });

  it('draws the marked phrase in orange without cutting it out of its sentence', () => {
    expect(renderToString(<Marked text="No address. Just a shop, *a code*, and a price." />)).toBe('No address. Just a shop, <em>a code</em>, and a price.');
    expect(enFront['front.title'].match(/\*/g)).toHaveLength(2);
  });
});

/*
 * "WHAT ARE YOU?" — the cards "Sign me up" leads to. What is held to here: every kind of account is offered — each one
 * the front page signs up itself, and a business, which signs up in its own app (2026-10-25: the one kind it left out).
 */
describe('what are you?', () => {
  it('offers every kind of account, and a business opens the Business app to sign up in', () => {
    const html = renderToString(<RolesScreen actions={{} as HomeActions} />);
    for (const r of ROLES) expect(html, r.id).toContain(roleMeta(r, t).label);
    expect(html).toContain(t('home.role.business.label'));
    expect(html).toContain('href="/business/"');
  });
});
