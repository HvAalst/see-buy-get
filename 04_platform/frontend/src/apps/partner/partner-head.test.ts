import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PARTNER_DESCRIPTION, PARTNER_TITLE, partnerHead } from '../../../scripts/partner-head.mjs';

/*
 * 2026-12-26 — SEEBUYGET.COM/PARTNER AS A LINK SHOWS IT (the owner: "marketing and informative content specific for partners on the landing
 * page"). Held to here: a shared link says what the page is for, with the card that exists; a reader without scripts gets the words and
 * the way to the public page; and search results keep the public page, never this one as well.
 */
const SITE = 'https://seebuyget.example';
const page = readFileSync(join('src/apps/partner/index.html'), 'utf8');

describe('the Partner page’s head', () => {
  it('says what it is for, at its own address, with the share card', () => {
    const html = partnerHead(page, `${SITE}/`);
    expect(html).toContain(`<title>${PARTNER_TITLE}</title>`);
    expect(html).toContain(`<meta name="description" content="${PARTNER_DESCRIPTION}" />`);
    expect(html).toContain(`<meta property="og:url" content="${SITE}/partner/" />`);
    expect(html).toContain(`<meta property="og:image" content="${SITE}/img/share-card.png" />`);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
  });

  it('stays out of search results: the public page is the one that is found', () => {
    expect(partnerHead(page, SITE)).toMatch(/<meta name="robots" content="noindex/);
    expect(partnerHead(page, SITE)).not.toContain('rel="canonical"');
  });

  it('without scripts, the words and the way to the public page', () => {
    expect(partnerHead(page, SITE)).toMatch(/<noscript><h1>[^<]+<\/h1><p>[^<]+<\/p><p><a href="\/for\/partners\/">/);
  });

  it('without the site’s address, writes no absolute address; a changed page is said loudly at build time', () => {
    expect(partnerHead(page, '')).not.toMatch(/og:url|og:image/);
    expect(() => partnerHead('<html><head></head><body></body></html>', SITE)).toThrow(/partner-head/);
    expect(readFileSync(join('vite.config.ts'), 'utf8')).toContain("...(APP_ID === 'partner' ? [partnerHeadPlugin()] : []),");
  });
});
