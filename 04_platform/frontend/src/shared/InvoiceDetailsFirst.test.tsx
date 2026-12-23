// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from './i18n';
import { tap, withText } from './taps';
import { FleetDetailsFirst, InvoiceDetailsFirst, useDetailsFirst } from './InvoiceDetailsFirst';
import type { SelfBillingDetails } from './InvoiceDetailsForm';

/*
 * 2026-12-23 — INVOICE DETAILS FIRST (the owner: "we can make it mandatory right? like not being able to continue/start the process of using
 * our paid service"). Held to here: while the server says they come first, only the address and the VAT number are asked, with why, in the
 * place of what the person came for; saved, that follows at once; an address left out is said and the form stays; and where they are not
 * needed, or could not be read, nobody is stopped by the app (the server is the one who holds it). What a fleet's office sees is apart.
 */
type Answer = { data?: unknown; error?: unknown };
const NEEDED: SelfBillingDetails = { name: 'Amos', registrationNumber: '81234567', editable: true, missing: ['address', 'vat_number'], needed: true };
const DONE: SelfBillingDetails = { name: 'Amos', address: 'Straat 3, Utrecht', editable: true, missing: [], needed: false };

function aServer(first: () => Answer, save: () => Answer = () => ({ data: DONE })) {
  const calls: Array<{ path: string; id?: string; kind?: string; body?: unknown }> = [];
  const client = {
    GET: async (path: string, o: { params: { path: { kind: string; id: string } } }) => (calls.push({ path, ...o.params.path }), first()),
    POST: async (path: string, o: { params: { path: { kind: string; id: string } }; body: unknown }) => (calls.push({ path, ...o.params.path, body: o.body }), save()),
  };
  return { calls, sbg: { request: (fn: (c: typeof client) => Promise<unknown>) => fn(client) } as never };
}

describe('invoice details first', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });
  const mount = async (node: preact.ComponentChildren) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(node, host));
  };
  function Door({ sbg, on = true, again = 0 }: { sbg: never; on?: boolean; again?: number }) {
    return (
      <InvoiceDetailsFirst first={useDetailsFirst(sbg, 'courier', 'did:glos:courier', on, again)}>
        <p>THE SHIFT</p>
      </InvoiceDetailsFirst>
    );
  }
  const type = (id: string, value: string) =>
    act(async () => {
      const el = document.querySelector<HTMLInputElement>(`#${id}`)!;
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  const submit = () => act(async () => void document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));

  it('asks the address and the VAT number alone, with why, and what they came for follows once saved', async () => {
    const { calls, sbg } = aServer(() => ({ data: { on: true, invoices: [], details: NEEDED } }));
    await mount(<Door sbg={sbg} />);
    const text = document.body.textContent ?? '';
    expect(text).toContain(t('selfBilled.first.title'));
    expect(text).not.toContain('THE SHIFT');
    // Why it is asked, and how somebody with no VAT number answers.
    expect(text).toContain(t('selfBilled.first.why').slice(0, 40));
    expect(text).toContain(t('selfBilled.details.noVat').slice(-30));
    expect([...document.querySelectorAll('input')].map((i) => i.id)).toEqual(['self-billed-address', 'self-billed-vatNumber']);
    await type('self-billed-address', ' Straat 3, Utrecht ');
    await submit();
    // The name and the registration number are left as they are: not sent, so not cleared.
    expect(calls[1]).toMatchObject({ kind: 'courier', id: 'did:glos:courier', body: { address: 'Straat 3, Utrecht', vatNumber: '' } });
    expect(Object.keys(calls[1].body as object)).toEqual(['address', 'vatNumber']);
    expect(document.body.textContent).toBe('THE SHIFT');
  });

  it('the address left out: said, and the form stays; a refusal is said in the server’s words', async () => {
    let answer: Answer = { data: { ...NEEDED, missing: ['address'] } };
    const { sbg } = aServer(() => ({ data: { on: true, invoices: [], details: NEEDED } }), () => answer);
    await mount(<Door sbg={sbg} />);
    await submit();
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(t('selfBilled.first.still', { what: t('selfBilled.details.address') }));
    expect(document.querySelector('form')).not.toBeNull();
    answer = { error: { code: 'VALIDATION_FAILED', status: 400, detail: 'A VAT number is 4 to 20 letters and digits' } };
    await submit();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('A VAT number is 4 to 20 letters and digits');
    expect(document.body.textContent).not.toContain('THE SHIFT');
  });

  it('stops nobody where they are not needed, could not be read, or are not asked for yet; asked again, it reads again', async () => {
    for (const answer of [{ data: { on: true, invoices: [], details: DONE } }, { error: { code: 'NETWORK', status: 0 } }, { data: { on: true, invoices: [], details: { ...NEEDED, needed: undefined } } }] as Answer[]) {
      await mount(<Door sbg={aServer(() => answer).sbg} />);
      expect(document.body.textContent).toBe('THE SHIFT');
      await act(async () => render(null, host));
      host.remove();
    }
    let answer: Answer = { error: { code: 'NETWORK', status: 0 } };
    const { calls, sbg } = aServer(() => answer);
    await mount(<Door sbg={sbg} on={false} />);
    expect(calls).toHaveLength(0);
    await act(async () => render(<Door sbg={sbg} />, host));
    expect(calls).toHaveLength(1);
    // Refused for it at the server: read again, and asked.
    answer = { data: { on: true, invoices: [], details: NEEDED } };
    await act(async () => render(<Door sbg={sbg} again={1} />, host));
    await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
    expect(calls).toHaveLength(2);
    expect(document.body.textContent).not.toContain('THE SHIFT');
  });

  it('a fleet’s office: that its drivers cannot start, what is missing, and the form in one tap; gone once saved', async () => {
    const { calls, sbg } = aServer(() => ({ data: { on: true, invoices: [], details: { ...NEEDED, missing: ['vat_number'] } } }));
    await mount(<FleetDetailsFirst sbg={sbg} did="did:glos:fleet" />);
    expect(calls[0]).toMatchObject({ kind: 'fleet', id: 'did:glos:fleet' });
    expect(host.textContent).toContain(t('selfBilled.first.fleetTitle'));
    expect(host.textContent).toContain(t('selfBilled.first.still', { what: t('selfBilled.details.vatNumber') }));
    expect(document.querySelector('form')).toBeNull();
    await tap(withText(document, 'button', t('selfBilled.first.go')));
    expect(document.querySelector('form')).not.toBeNull();
    await submit();
    expect(document.body.textContent).not.toContain(t('selfBilled.first.fleetTitle'));
    expect(document.querySelector('form')).toBeNull();
  });

  it('a fleet with nothing missing sees nothing of it', async () => {
    await mount(<FleetDetailsFirst sbg={aServer(() => ({ data: { on: true, invoices: [], details: DONE } })).sbg} did="did:glos:fleet" />);
    expect(host.innerHTML).toBe('');
  });
});
