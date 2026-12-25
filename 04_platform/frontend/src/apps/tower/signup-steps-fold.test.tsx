// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import { refusalSentence } from '../../shared/ui/ErrorNote';
import { SignupStepsFold } from './screens/SignupStepsFold';
import { knownRows, mostStopped, stoppedShare, type SignupStepRow } from './signupSteps';

/*
 * 2026-12-25 — WHERE SIGN-UPS STOP, IN THE CONSOLE (SignupStepsFold.tsx; the owner: "How good are we at it?"). The fold under
 * the people who are joining: the step that stops most people on its folded row, and opened, each step with how often it was
 * reached, gone on from and stopped at. What these hold: it reads the server's own order, names every kind and step in words,
 * says so when nothing was counted or the counts could not be read, and never shows a code it has no word for.
 */
const row = (over: Partial<SignupStepRow> = {}): SignupStepRow => ({ country: 'NL', role: 'fleet', step: 'papers', reached: 10, passed: 4, stopped: 6, ...over });
let answer: { data?: unknown; error?: { code: string; message: string; status: number } | null } = { data: { items: [] } };
const joinSteps = vi.fn(async (_days?: number) => answer);
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
let root: HTMLDivElement;
const draw = async () => {
  root = document.createElement('div');
  document.body.appendChild(root);
  await act(async () => render(<SignupStepsFold client={{ api: { joinSteps } }} />, root));
  await settle();
};
const open = () => tap(root.querySelector('button.cfold'));
const cells = () => [...root.querySelectorAll('[data-signup-steps] tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => (td.textContent ?? '').replace(/\s+/g, ' ').trim()));
afterEach(() => {
  render(null, root);
  root.remove();
  joinSteps.mockClear();
});

describe('where sign-ups stop', () => {
  it('says on the folded row which step stops most people, without being opened', async () => {
    answer = { data: { items: [row(), row({ step: 'phone', country: undefined, reached: 40, passed: 37, stopped: 3 })] } };
    await draw();
    expect(joinSteps).toHaveBeenCalledTimes(1);
    expect(root.querySelector('.cfold__sub')?.textContent).toBe(t('tower.signups.most', { step: t('tower.signups.step.papers') }));
    expect(root.querySelector('[data-signup-steps]')).toBeNull();
  });

  it('opened: each step under its headings, in the server’s order, the country and the kind in words, the share under the number', async () => {
    answer = {
      data: {
        items: [
          row(),
          row({ step: 'phone', country: undefined, role: 'pudo', reached: 40, passed: 37, stopped: 3 }),
          row({ step: 'done', role: 'driver', country: 'KE', reached: 5, passed: 0, stopped: 0 }),
        ],
      },
    };
    await draw();
    await open();
    const heads = [...root.querySelectorAll('[data-signup-steps] thead th')].map((th) => th.textContent);
    expect(heads).toEqual([t('tower.col.country'), t('tower.signups.col.kind'), t('tower.signups.col.step'), t('tower.signups.col.reached'), t('tower.signups.col.passed'), t('tower.signups.col.stopped')]);
    const shown = cells();
    expect(shown).toHaveLength(3);
    expect(shown[0].join(' | ')).toContain(t('tower.signups.kind.fleet'));
    expect(shown[0].join(' | ')).toContain(t('tower.signups.step.papers'));
    // The country by its name, never its code; a step before any country says so.
    expect(shown[0][0]).toContain('Netherlands');
    expect(shown[0][0]).not.toContain('NL');
    expect(shown[1][0]).toContain(t('tower.signups.noCountry'));
    expect(shown[2][0]).toContain('Kenya');
    // Reached, went on, stopped — and of those who reached it, the share that stopped: 6 of 10.
    expect(shown[0][3]).toContain('10');
    expect(shown[0][4]).toContain('4');
    expect(shown[0][5]).toContain('6');
    expect(shown[0][5]).toContain('60%');
    expect(shown[1][5]).toContain('8%');
    // The last step stops nobody: a number, and no share.
    expect(shown[2][5]).not.toContain('%');
    expect(root.textContent).toContain(t('tower.signups.hint'));
  });

  it('says nothing was counted when nothing was — on the folded row and inside', async () => {
    answer = { data: { items: [] } };
    await draw();
    expect(root.querySelector('.cfold__sub')?.textContent).toBe(t('tower.signups.none'));
    await open();
    expect(root.querySelector('.cons__empty')?.textContent).toBe(t('tower.signups.none'));
    expect(root.querySelector('[data-signup-steps]')).toBeNull();
  });

  it('says so when the counts could not be read, as every refusal is said — never an empty list that looks like no sign-ups', async () => {
    const error = { code: 'FORBIDDEN', message: 'Not for this sign-in', status: 403 };
    answer = { error };
    await draw();
    expect(root.querySelector('.cfold__sub')?.textContent).toBe(t('tower.signups.failed'));
    await open();
    expect(root.querySelector('.cerr')?.textContent).toBe(refusalSentence(error as never));
    expect(refusalSentence(error as never).length).toBeGreaterThan(5);
    expect(root.textContent).not.toContain(t('tower.signups.none'));
  });

  it('with nobody signed in, asks nothing', async () => {
    root = document.createElement('div');
    document.body.appendChild(root);
    await act(async () => render(<SignupStepsFold client={null} />, root));
    await settle();
    expect(joinSteps).not.toHaveBeenCalled();
    expect(root.querySelector('.cfold__sub')?.textContent).toBe(t('tower.signups.loading'));
  });
});

describe('the counts, read', () => {
  it('names the step that stops most people; nothing while nobody stopped', () => {
    expect(mostStopped([row({ stopped: 2 }), row({ step: 'where', stopped: 9 }), row({ step: 'code', stopped: 9 })])?.step).toBe('where');
    expect(mostStopped([row({ stopped: 0 }), row({ step: 'done', stopped: 0 })])).toBeNull();
    expect(mostStopped([])).toBeNull();
  });

  it('the share that stopped is of those who reached the step, from none to all — and nothing where nobody reached it', () => {
    expect(stoppedShare({ reached: 10, stopped: 6 })).toBe(0.6);
    expect(stoppedShare({ reached: 3, stopped: 5 })).toBe(1);
    expect(stoppedShare({ reached: 4, stopped: 0 })).toBe(0);
    expect(stoppedShare({ reached: 0, stopped: 0 })).toBeNull();
  });

  it('leaves out a kind of account or a step it has no word for, and anything that is no list', () => {
    expect(knownRows([row(), row({ role: 'partner' as never }), row({ step: 'payment' as never }), null])).toEqual([row()]);
    expect(knownRows(undefined)).toEqual([]);
    expect(knownRows({ items: [] })).toEqual([]);
  });
});
