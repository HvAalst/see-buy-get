import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { t } from './i18n';
import { sizePriceLine, sizePriceRule } from './sizePrice';
import { SizePriceNote } from './SizePriceNote';

/*
 * SIZE OR WEIGHT, WHICHEVER IS MORE (the user, 2026-10-27: "build the say"): under a measured parcel's price, which of the
 * two set it and what it counts as — with the rule a tap away. Nothing under a parcel priced by its size band.
 */
describe('what set a measured parcel’s price', () => {
  it('says size set it, with what the box counts as and what it weighs — the box from the question: 50 × 40 × 30 cm, 6 kg', () => {
    expect(sizePriceLine({ by: 'size', countsAsKg: 7.6, weighsKg: 6 }, t)).toBe('Priced by its size: it counts as 7.6 kg — it weighs 6 kg.');
  });

  it('says weight set it, when the box weighs more than its size counts as', () => {
    expect(sizePriceLine({ by: 'weight', countsAsKg: 7.6, weighsKg: 9 }, t)).toBe('Priced by its weight, 9 kg — by its size it counts as less (7.6 kg).');
    // 2026-12-01 — never the weight said twice as "less": with no smaller figure of its size, no figure.
    expect(sizePriceLine({ by: 'weight', countsAsKg: 9, weighsKg: 9 }, t)).toBe('Priced by its weight, 9 kg — by its size it does not count as more.');
  });

  it('under a price list, the rule a tap away names the list’s own number, never 7,875 (2026-12-01)', () => {
    const listed = { by: 'size' as const, countsAsKg: 4, weighsKg: 2, divisor: 6000 };
    expect(sizePriceLine(listed, t)).toBe('Priced by its size: it counts as 4 kg — it weighs 2 kg.');
    expect(sizePriceRule(listed, t)).toContain('divided by 6,000');
    expect(sizePriceRule(listed, t)).not.toContain('7,875');
    expect(sizePriceRule({ by: 'size', countsAsKg: 7.6, weighsKg: 6 }, t)).toBe(t('common.sizePrice.whyRule'));
  });

  it('says a whole bag, the most one parcel is charged', () => {
    expect(sizePriceLine({ by: 'size', countsAsKg: 50, weighsKg: 3, wholeBag: true }, t)).toBe('Priced as a whole bag, the most one parcel is charged: by its size it counts as 50 kg.');
  });

  it('says nothing for a parcel priced by its size band — and shows the rule a tap away when it does say', () => {
    expect(sizePriceLine(undefined, t)).toBeNull();
    expect(renderToString(<SizePriceNote />)).toBe('');
    const html = renderToString(<SizePriceNote chargedBy={{ by: 'size', countsAsKg: 7.6, weighsKg: 6 }} />);
    expect(html).toContain('it counts as 7.6 kg');
    expect(html).toContain(t('common.whatIsThis', { title: t('common.sizePrice.whyTitle') }));
    expect(t('common.sizePrice.whyRule')).toContain('divided by 7,875');
    expect(t('common.sizePrice.whyMore')).toContain(t('help.size-price.title'));
  });
});
