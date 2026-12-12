import { describe, expect, it } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { ConductAgree, conductVersions, type ConductStanding } from './screens/ConductParts';
import { reportBody, reportToSend, todayIso, type ReportForm } from './screens/ReportParts';

/*
 * 2026-12-11 — THE CLEARING AGENT'S CONDUCT (the clearing-agent plan, part 6, D6). The code of conduct is agreed for the company
 * where it publishes what it clears: its lines, each opened on its public page, and one tick; once agreed, when and by whom.
 * And a payment asked for without a receipt is reported on the file: the form sends nothing it cannot send.
 */
const doc = (o: Partial<ConductStanding['documents'][number]> = {}): ConductStanding['documents'][number] =>
  ({ key: 'conduct', kind: 'conduct', number: 2, title: 'Code of conduct for clearing agents', path: '/conduct/', publishedAt: '2026-12-11T08:00:00.000Z', ...o }) as ConductStanding['documents'][number];

describe('the code of conduct in the offer form', () => {
  it('sends the versions on screen, by line', () => {
    expect(conductVersions({ documents: [doc(), doc({ key: 'conduct@KE', number: 1, country: 'KE' })] })).toEqual({ conduct: 2, 'conduct@KE': 1 });
  });

  it('asks for the tick where the company must agree, with each line opened on its page', () => {
    const html = renderToString(<ConductAgree standing={{ documents: [doc()], needed: true }} ticked={false} onTick={() => undefined} />);
    expect(html).toContain('Code of conduct');
    expect(html).toContain('href="/conduct/"');
    expect(html).toContain('version 2');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('until it is agreed, traders do not find you');
  });

  it('says a new version asks again, and once agreed says when and who — with no tick', () => {
    const again = renderToString(<ConductAgree standing={{ documents: [doc()], needed: true, agreedAt: '2026-12-01T08:00:00.000Z' }} ticked={false} onTick={() => undefined} />);
    expect(again).toContain('has a new version');
    const kept = renderToString(<ConductAgree standing={{ documents: [doc()], needed: false, agreedAt: '2026-12-11T08:00:00.000Z', agreedBy: 'Wanjiru' }} ticked={false} onTick={() => undefined} />);
    expect(kept).toContain('Wanjiru');
    expect(kept).not.toContain('type="checkbox"');
  });
});

describe('a payment asked for without a receipt, reported', () => {
  const form = (o: Partial<ReportForm> = {}): ReportForm => ({ about: 'official', askedOn: '2026-12-10', amount: '', currency: '', paid: '', words: 'Asked for cash at the gate', ...o });

  it('sends the words and the day, an amount only with its currency, and whether it was paid only when said', () => {
    expect(reportBody('import', 'imp_1', form())).toEqual({ fileKind: 'import', fileId: 'imp_1', about: 'official', askedOn: '2026-12-10', words: 'Asked for cash at the gate' });
    expect(reportBody('export', 'exp_1', form({ amount: '500,5', currency: 'UGX', paid: 'yes' }))).toEqual({
      fileKind: 'export',
      fileId: 'exp_1',
      about: 'official',
      askedOn: '2026-12-10',
      words: 'Asked for cash at the gate',
      amount: 500.5,
      currency: 'UGX',
      paid: true,
    });
    expect(reportBody('import', 'imp_1', form({ paid: 'no' }))?.paid).toBe(false);
  });

  it('sends nothing without words, without a day, with an amount and no currency, or an amount that is not one', () => {
    expect(reportBody('import', 'imp_1', form({ words: '  ' }))).toBeUndefined();
    expect(reportBody('import', 'imp_1', form({ askedOn: '' }))).toBeUndefined();
    expect(reportBody('import', 'imp_1', form({ amount: '500' }))).toBeUndefined();
    expect(reportBody('import', 'imp_1', form({ amount: 'abc', currency: 'KES' }))).toBeUndefined();
    expect(reportBody('import', 'imp_1', form({ amount: '0', currency: 'KES' }))).toBeUndefined();
  });

  it('sends the file picked beside the report, and nothing of a file where none was (W3)', () => {
    const body = reportBody('import', 'imp_1', { about: 'official', askedOn: '2026-12-10', amount: '', currency: '', paid: '', words: 'Asked at the gate.' })!;
    expect(reportToSend(body, { dataUrl: 'data:application/pdf;base64,JVBERi0=', fileName: 'gate.pdf' })).toEqual({ ...body, dataUrl: 'data:application/pdf;base64,JVBERi0=', fileName: 'gate.pdf' });
    const plain = reportToSend(body, null);
    expect(plain).toEqual(body);
    expect('dataUrl' in plain).toBe(false);
  });

  it('opens the day on today, in the reader’s own day', () => {
    expect(todayIso(new Date(2026, 11, 11, 23, 30))).toBe('2026-12-11');
  });
});
