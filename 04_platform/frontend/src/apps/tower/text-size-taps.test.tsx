// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import { TextSizePanel } from './screens/TextSizePanel';
import { TEXT_SIZE_KEY, consClass, readTextSize, setTextSize, useTextSize } from './textSize';

/*
 * 2026-12-20 — THE CONSOLE'S TEXT SIZE, TAPPED THROUGH (the owner: "consider if the font and spacing is relaxed enough to look at it for
 * a prolonged period of time"). In Settings for staff and companies; Larger puts the console's root class on, at once, everywhere it is
 * drawn; remembered on this computer; Standard forgets it. The console's own sizes start at 14px, never 11px capitals for headings.
 */
const host = document.createElement('div');
document.body.appendChild(host);
const read = (file: string) => readFileSync(join(__dirname, file), 'utf8');

function Root() {
  return <div class={consClass(useTextSize())} id="root" />;
}

afterEach(async () => {
  await act(() => render(null, host));
  setTextSize('standard');
});

describe('the console’s text size, in Settings', () => {
  it('is on the settings of a member of staff and of a company, and on both console roots', () => {
    expect(read('screens/StaffSettings.tsx')).toContain('<TextSizePanel />');
    expect(read('screens/SettingsScreen.tsx')).toContain('<TextSizePanel />');
    expect(read('app.tsx').split('<div class={consClass(textSize)}>').length - 1).toBe(2);
  });

  it('Larger changes the console at once and is remembered; Standard forgets it', async () => {
    await act(() =>
      render(
        <>
          <Root />
          <TextSizePanel />
        </>,
        host,
      ),
    );
    expect(host.querySelector('#root')?.className).toBe('cons');
    await tap(host.querySelector('button.cselect__btn'));
    await tap([...document.body.querySelectorAll('button.crow')].find((r) => r.querySelector('.crow__name')?.textContent === t('tower.textSize.larger')));
    expect(host.querySelector('#root')?.className).toBe('cons cons--larger');
    expect(localStorage.getItem(TEXT_SIZE_KEY)).toBe('larger');
    expect(readTextSize()).toBe('larger');
    await act(() => setTextSize('standard'));
    expect(host.querySelector('#root')?.className).toBe('cons');
    expect(localStorage.getItem(TEXT_SIZE_KEY)).toBeNull();
  });

  it('starts at 14px text, two steps up when larger, and draws no small heading in capitals', () => {
    const css = readFileSync(join(__dirname, '../../shared/console.css'), 'utf8');
    expect(css).toMatch(/--c-fs: 14px;/);
    expect(css).toMatch(/\.cons--larger \{\s*--c-fs: 16px;/);
    for (const sel of ['.ctbl th', '.cons__railhead']) {
      const body = css.slice(css.indexOf('\n' + sel + ' {'), css.indexOf('}', css.indexOf('\n' + sel + ' {')));
      expect(body).not.toMatch(/uppercase|font-size: 1[01]px/);
    }
  });
});
