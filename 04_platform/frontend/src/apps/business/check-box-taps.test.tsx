// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import type { BusinessView } from './api';
import { HomeScreen } from './screens/HomeScreen';

/*
 * 2026-12-25 — THE CHECK ON THE START SCREEN (the owner, of the two papers and their four buttons filling the screen above the
 * work: "Hide this in a slide up and on the home page put a warning in colored box with a CTA"). Until the business is checked
 * the start screen has ONE box: an icon, where the check stands in words, a sentence, and one button — what the check needs
 * next. The button opens the papers in a sheet. The box is never told by its ground alone.
 */
const business = (over: Partial<BusinessView> = {}): BusinessView => ({
  entityId: 'ent_kudu',
  name: 'Kudu Traders Ltd',
  country: 'KE',
  activities: ['shipper'],
  registrationNo: 'PVT-2026-0042',
  check: { state: 'unverified', missing: ['certificate_of_incorporation', 'representative_id'] },
  createdAt: '2026-11-02T08:00:00.000Z',
  you: { memberId: 'mem_1', name: 'Amina Odhiambo', role: 'owner', state: 'joined', phoneEnds: '5678', invitedBy: 'Amina Odhiambo', invitedAt: '2026-11-02T08:00:00.000Z', you: true },
  ...over,
});

let host: HTMLElement | null = null;
afterEach(() => {
  if (host) render(null, host);
  host?.remove();
  host = null;
});

const settle = async () => {
  await act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });
};

/** The start screen as one business has it, with what its screen was told: the business as the server answered, and what was said. */
async function draw(first: BusinessView, asked: () => BusinessView | null = () => null) {
  const said: string[] = [];
  const calls = { ask: 0 };
  let now = first;
  const client = {
    api: { companyRecord: async () => ({ data: { documents: [] }, error: null }) },
    askForCheck: async () => {
      calls.ask += 1;
      const next = asked();
      return next ? { data: next, error: null } : { error: { status: 409, code: 'INVALID_STATE', detail: 'Add both papers first.' } };
    },
  };
  const paint = async () => {
    await act(async () => {
      render(h(HomeScreen, { business: now, actions: actions as never, client: client as never }), host!);
    });
    await settle();
  };
  const actions = {
    readAgreement: async () => ({ data: { needed: false } }),
    reloadBusiness: async () => undefined,
    go: () => undefined,
    say: (words: string) => void said.push(words),
    setBusiness: (b: BusinessView) => {
      now = b;
      void paint();
    },
  };
  host = document.createElement('div');
  document.body.appendChild(host);
  await paint();
  return { said, calls };
}
async function tap(el: Element | null | undefined) {
  expect(el).toBeTruthy();
  await act(async () => {
    (el as HTMLElement).click();
  });
  await settle();
}
const box = () => host!.querySelector('[data-check-box]');
const opener = () => host!.querySelector('[data-open-check]') as HTMLButtonElement | null;
const sheet = () => host!.querySelector('[data-check-papers]');
const files = () => host!.querySelectorAll('input[type="file"]');

describe('the check on the start screen: one box, one button, the papers in a sheet', () => {
  it('says the business is not checked — in words, with an icon — and keeps the papers and their buttons off the screen', async () => {
    await draw(business());
    expect(box()!.getAttribute('data-check-box')).toBe('papers');
    expect(box()!.className).toContain('biz-attn--warn');
    expect(box()!.querySelector('svg')).not.toBeNull();
    expect(box()!.textContent).toContain(t('business.home.checkTitle'));
    expect(box()!.textContent).toContain('Not checked');
    expect(box()!.textContent).toContain(t('business.home.step.papers'));
    // One button, and it is the main one.
    expect(box()!.querySelectorAll('button')).toHaveLength(1);
    expect(opener()!.textContent?.trim()).toBe('Add your papers');
    expect(opener()!.className).toContain('cbtn--primary');
    expect(files()).toHaveLength(0);
    expect(sheet()).toBeNull();
  });

  it('opens the papers in a sheet: each by camera or by a file, what a file may be, and no ask before both are in', async () => {
    await draw(business());
    await tap(opener());
    expect(sheet()).not.toBeNull();
    expect(host!.querySelector('.sheet__backdrop, [role="dialog"]')).not.toBeNull();
    expect(files()).toHaveLength(4);
    expect(sheet()!.textContent).toContain(t('business.paper.certHint'));
    expect(sheet()!.textContent).toContain(t('business.paper.idHint'));
    expect(sheet()!.querySelector('[data-ask-check]')).toBeNull();
  });

  it('with both papers in, the button asks for the check: the sheet holds the ask, and asking closes it', async () => {
    const waiting = business({ check: { state: 'asked', missing: [] } });
    const d = await draw(business({ check: { state: 'unverified', missing: [] } }), () => waiting);
    expect(box()!.getAttribute('data-check-box')).toBe('ask');
    expect(opener()!.textContent?.trim()).toBe('Ask for the check');
    const signBefore = box()!.querySelector('svg.biz-attn__ic')!.innerHTML;
    await tap(opener());
    const ask = sheet()!.querySelector('[data-ask-check]');
    expect(ask?.textContent?.trim()).toBe(t('business.home.ask'));
    await tap(ask);
    expect(d.calls.ask).toBe(1);
    expect(d.said).toEqual([t('business.home.asked')]);
    expect(sheet()).toBeNull();
    // SeeBuyGet has it now: a quieter box, another icon, and a button that only opens the papers.
    expect(box()!.getAttribute('data-check-box')).toBe('waiting');
    expect(box()!.className).toContain('biz-attn--info');
    // Another SIGN, not only another look: the two states are told apart by somebody who sees no colours.
    expect(box()!.querySelector('svg.biz-attn__ic')!.innerHTML).not.toBe(signBefore);
    expect(box()!.textContent).toContain('Waiting for SeeBuyGet');
    expect(opener()!.textContent?.trim()).toBe('See your papers');
    expect(opener()!.className).toContain('cbtn--ghost');
  });

  it('keeps the sheet open and says why when the ask is refused', async () => {
    const d = await draw(business({ check: { state: 'unverified', missing: [] } }));
    await tap(opener());
    await tap(sheet()!.querySelector('[data-ask-check]'));
    expect(d.calls.ask).toBe(1);
    expect(sheet()).not.toBeNull();
    expect(sheet()!.textContent).toContain('Add both papers first.');
    expect(d.said).toEqual([]);
  });

  it('refused: what SeeBuyGet said stays on the start screen, and the button puts it right', async () => {
    await draw(business({ check: { state: 'refused', missing: [], reason: 'The certificate is not readable.' } }));
    expect(box()!.getAttribute('data-check-box')).toBe('refused');
    expect(box()!.textContent).toContain(t('business.home.refusedBecause', { reason: 'The certificate is not readable.' }));
    expect(opener()!.textContent?.trim()).toBe('Put it right');
    await tap(opener());
    expect(sheet()!.querySelector('[data-ask-check]')?.textContent?.trim()).toBe(t('business.home.askAgain'));
  });

  it('somebody who is not an owner reads where it stands and who does it — and can open the papers, with nothing to add', async () => {
    const b = business();
    await draw({ ...b, you: { ...b.you, role: 'booker' } } as BusinessView);
    expect(box()!.textContent).toContain(t('business.home.ownerDoes'));
    expect(opener()!.textContent?.trim()).toBe('See your papers');
    expect(opener()!.className).toContain('cbtn--ghost');
    await tap(opener());
    expect(sheet()).not.toBeNull();
    expect(files()).toHaveLength(0);
  });

  it('checked: no box and no sheet — a line that says so', async () => {
    await draw(business({ check: { state: 'verified', missing: [] } }));
    expect(box()).toBeNull();
    expect(opener()).toBeNull();
    expect(host!.textContent).toContain(t('business.home.step.done'));
  });
});
