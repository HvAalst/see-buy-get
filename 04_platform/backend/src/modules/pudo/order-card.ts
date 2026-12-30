import { said, sayEnglish, sayIn, sumOfMoney, type Said, type WholeLang } from './notice-words/say';

/**
 * 2026-12-30 — WHAT A CHAT SHOWS OF A LINK THAT IS PASTED IN IT (the owner: "is the shared link going to be a rich content message?"). WhatsApp,
 * Telegram, Facebook and the others ask the address for a page and read a few lines in its head: a title, a sentence and a picture (Open
 * Graph). The page of a link is one page for every link, built with nothing in it, so our web server sends whoever fetches a preview here
 * instead (frontend/Caddyfile, `@preview`); everybody else gets the page itself.
 *
 * A small page of words, with nothing in it that runs. It is kept out of search engines, as the page of a link is.
 */
const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

interface Card {
  lang: WholeLang;
  title: Said;
  body: Said;
  url: string;
  photo?: string;
  more?: Array<[property: string, content: string]>;
}

function page(c: Card): string {
  const say = (s: Said): string => sayIn(c.lang, s) ?? sayEnglish(s);
  const title = say(c.title);
  const body = say(c.body);
  const property: Array<[string, string]> = [
    ['og:site_name', 'SeeBuyGet'],
    ['og:type', 'website'],
    ['og:title', title],
    ['og:description', body],
    ['og:url', c.url],
    ...(c.photo ? ([['og:image', c.photo], ['og:image:alt', title]] as Array<[string, string]>) : []),
    ...(c.more ?? []),
  ];
  return [
    '<!doctype html>',
    `<html lang="${c.lang}" dir="${c.lang === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`,
    `<title>${esc(title)}</title><meta name="description" content="${esc(body)}"><meta name="robots" content="noindex">`,
    `<meta name="twitter:card" content="${c.photo ? 'summary_large_image' : 'summary'}">`,
    ...property.map(([name, content]) => `<meta property="${name}" content="${esc(content)}">`),
    `</head><body><h1>${esc(title)}</h1><p>${esc(body)}</p><p><a href="${esc(c.url)}">${esc(c.url)}</a></p></body></html>`,
  ].join('\n');
}

/** One thing sold in a chat. Once it takes no orders any more, the preview says that in place of how to order. */
export function orderCard(l: { lang: WholeLang; seller: string; what: string; price: number; currency: string; lookFirst: boolean; over: boolean; url: string; photo?: string }): string {
  const sum = sumOfMoney(l.price, l.currency);
  return page({
    lang: l.lang,
    title: said('sale.card.title', { what: l.what, sum }),
    body: l.over ? said('sale.card.over', { seller: l.seller }) : said(l.lookFirst ? 'sale.card.look' : 'sale.card.body', { seller: l.seller }),
    url: l.url,
    photo: l.photo,
    more: l.over ? [] : [['product:price:amount', String(l.price)], ['product:price:currency', l.currency]],
  });
}

/** A seller's page. */
export function sellerCard(s: { lang: WholeLang; seller: string; url: string; photo?: string }): string {
  return page({ lang: s.lang, title: said('sale.page.title', { seller: s.seller }), body: said('sale.page.body', { seller: s.seller }), url: s.url, photo: s.photo });
}
