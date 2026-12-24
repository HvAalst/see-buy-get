// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import type { SbgClient } from '../../lib/sbg';
import { t } from '../i18n';
import { emptyLine, type PackageLineForm, type PackingView } from '../packageLines';
import { withText } from '../taps';
import { PackageLinesFields } from './PackageLinesFields';
import { PackageList, packagesLine } from './PackageList';

/*
 * 2026-12-24 — THE PACKAGES OF ONE LOAD, TYPED AND READ. One thing to send is one line, no more to fill in than before; the pallet, the
 * roll cage and the four boxes that go with it are lines beside it, and what they come to is said as they are typed.
 */
describe('typing them', () => {
  let host: HTMLElement;
  let kept: PackageLineForm[] = [];
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  function Form({ start }: { start: PackageLineForm[] }) {
    const [lines, setLines] = useState(start);
    kept = lines;
    return <PackageLinesFields value={lines} onChange={setLines} />;
  }
  const mount = async (start: PackageLineForm[]) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<Form start={start} />, host));
  };
  const type = (id: string, value: string) =>
    act(async () => {
      const el = host.querySelector(`#${id}`) as HTMLInputElement;
      el.value = value;
      el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    });
  const tap = (words: string) => act(async () => (withText(host, 'button', words) as HTMLButtonElement).click());

  it('one package is one line, with no number and nothing to remove', async () => {
    await mount([emptyLine()]);
    expect(host.querySelectorAll('.pkgs__line')).toHaveLength(1);
    expect(host.textContent).not.toContain(t('packages.line', { n: 1 }));
    expect(withText(host, 'button', t('packages.remove', { n: 1 }))).toBeUndefined();
    expect(host.querySelector('.pkgs__sum')).toBeNull();
    await type('pkg-0-kg', '60');
    expect(host.querySelector('.pkgs__sum')?.textContent).toContain(t('packages.total', { n: 1, kg: '60' }));
  });

  it('another kind goes on a line beside it, and what they are together is said as they are typed', async () => {
    await mount([emptyLine()]);
    await type('pkg-0-kind', 'euro_pallet');
    expect((host.querySelector('#pkg-0-lengthCm') as HTMLInputElement).value).toBe('120');
    expect((host.querySelector('#pkg-0-widthCm') as HTMLInputElement).value).toBe('80');
    await type('pkg-0-count', '3');
    await type('pkg-0-kg', '240');
    await tap(t('packages.add'));
    expect(host.querySelectorAll('.pkgs__line')).toHaveLength(2);
    expect(host.textContent).toContain(t('packages.line', { n: 2 }));
    await type('pkg-1-kind', 'roll_cage');
    await type('pkg-1-kg', '80');
    expect(host.querySelector('.pkgs__sum')?.textContent).toContain(t('packages.total', { n: 4, kg: '800' }));
    expect(kept.map((l) => [l.count, l.kind, l.weightKg])).toEqual([['3', 'euro_pallet', '240'], ['1', 'roll_cage', '80']]);
    await tap(t('packages.remove', { n: 1 }));
    expect(kept.map((l) => l.kind)).toEqual(['roll_cage']);
  });

  it('what is in them and the sender’s own numbers are asked only of whoever opens that, and follow their line', async () => {
    await mount([emptyLine('box', '5'), emptyLine('drum', '20')]);
    expect(host.querySelector('#pkg-1-contents')).toBeNull();
    await act(async () => (host.querySelectorAll('.pkgs__line')[1].querySelector('.linkcol button') as HTMLButtonElement).click());
    expect(host.querySelector('#pkg-0-contents')).toBeNull();
    await type('pkg-1-contents', 'Paint');
    await tap(t('packages.remove', { n: 1 }));
    expect((host.querySelector('#pkg-0-contents') as HTMLInputElement).value).toBe('Paint');
    expect(kept).toEqual([expect.objectContaining({ kind: 'drum', contents: 'Paint' })]);
  });

  it('says under a line what it still needs, only once it is asked', () => {
    const at = (askGaps: boolean) => renderToString(<PackageLinesFields value={[emptyLine()]} onChange={() => undefined} askGaps={askGaps} />);
    expect(at(false)).not.toContain(t('packages.needWeight'));
    expect(at(true)).toContain(t('packages.needWeight'));
  });

  it('the console draws its own way of choosing the kind, and no phone list', () => {
    const html = renderToString(<PackageLinesFields look="console" value={[emptyLine()]} onChange={() => undefined} pickKind={(p) => <i class="own">{p.options.length}</i>} />);
    expect(html).toContain('<i class="own">11</i>');
    expect(html).not.toContain('<select');
  });
});

describe('reading them', () => {
  const load: PackingView = {
    packages: 4,
    loadingMetres: 1.6,
    packageLines: [
      { count: 3, kind: 'euro_pallet', weightKg: 240, lengthCm: 120, widthCm: 80, heightCm: 145, contents: 'Tiles' },
      { count: 1, kind: 'roll_cage', weightKg: 80 },
    ],
  };
  const paper = { sbg: {} as SbgClient, freightId: 'fr_1', code: 'FRT-010' };

  it('each kind on a line, with its packing list to open where the reader may have it', () => {
    const html = renderToString(<PackageList load={load} paper={paper} />);
    expect(html).toContain(t('packages.n', { n: 4 }));
    expect(html).toContain(`3 × ${t('packages.kind.euro_pallet')}`);
    expect(html).toContain(`${t('packages.each', { kg: '240' })} · 120 × 80 × 145 cm · Tiles`);
    expect(html).toContain(`1 × ${t('packages.kind.roll_cage')}`);
    expect(html).toContain(t('packages.floor', { m: '1.6' }));
    expect(html).toContain(t('packages.list'));
    expect(renderToString(<PackageList load={load} />)).not.toContain(t('packages.list'));
  });

  it('one package has no packing list; a load nobody counted says nothing', () => {
    expect(renderToString(<PackageList load={{ packages: 1, packageLines: [{ count: 1, kind: 'piece', weightKg: 60 }] }} paper={paper} />)).not.toContain(t('packages.list'));
    expect(renderToString(<PackageList load={{}} paper={paper} />)).toBe('');
  });

  it('on one line of a list: the kinds, or how many there are where only that was said', () => {
    expect(packagesLine(load, t)).toBe(`3 × ${t('packages.kind.euro_pallet')}, 1 × ${t('packages.kind.roll_cage')} · ${t('packages.floor', { m: '1.6' })}`);
    expect(packagesLine({ packages: 12 }, t)).toBe(t('packages.n', { n: 12 }));
    expect(packagesLine({}, t)).toBe('');
  });
});
