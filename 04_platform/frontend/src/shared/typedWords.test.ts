import { afterEach, describe, expect, it } from 'vitest';
import { setLocale, t } from './i18n';
import { typedWords } from './typedWords';

describe('words somebody typed, quoted in a sentence of ours', () => {
  afterEach(() => setLocale('en'));
  it('keep a direction of their own in a language read from right to left, and are left as they are in any other', async () => {
    expect(typedWords('The gate was shut.')).toBe('The gate was shut.');
    await setLocale('ar');
    expect(typedWords('The gate was shut.')).toBe('\u2068The gate was shut.\u2069');
    expect(t('common.stopped.youSaid', { words: typedWords('The gate was shut.') })).toContain('\u2068The gate was shut.\u2069');
  });
});
