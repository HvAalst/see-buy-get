// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { HoursSheet } from './screens/HomeScreen';
import type { AgentActions, AgentState } from './useAgentApp';
import type { AgentView, WeeklyHours } from './types';

/*
 * 2026-12-17 — A LUNCH BREAK AND HOURS PAST MIDNIGHT IN THE SHOP APP (the coordinator, by the common practice of Google Business
 * Profile): up to three periods a day, one added after a break; a period closing after midnight said in words ("Closes at 02:00 the
 * next day"); a day the server would refuse said in its row, in words, and the hours not sent until it is put right.
 */
const day = { open: '08:00', close: '18:00' };
const WEEK: WeeklyHours = { mon: { open: '08:00', close: '12:00' }, tue: day, wed: day, thu: day, fri: day, sat: day, sun: null };

describe('the hours sheet: periods, past midnight, a row that is wrong', () => {
  let host: HTMLElement;
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const shop = (over: Partial<AgentView> = {}): AgentView => ({ agentId: 'ag_1', did: 'did:glos:agent:1', shopName: 'Mama Njeri', zone: 'Z-A', openState: 'open', pricePerParcel: 1.5, status: 'ACTIVE', balance: 10, openingHours: WEEK, ...over });
  const mount = async (agent: AgentView) => {
    const actions = { saveHours: vi.fn(async () => true) };
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<HoursSheet open onClose={() => undefined} state={{ agent, busy: null } as unknown as AgentState} actions={actions as unknown as AgentActions} onClosures={() => undefined} />, host));
    return actions;
  };
  const group = (name: string) => document.body.querySelector<HTMLElement>(`[role="group"][aria-label="${t(`agent.hours.day.${name}` as never)}"]`)!;
  const times = (name: string) => [...group(name).querySelectorAll<HTMLInputElement>('input[type="time"]')];
  const type = async (input: HTMLInputElement, value: string) =>
    act(async () => {
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  const save = () => withText(document.body, 'button', t('agent.hours.save')) as HTMLButtonElement;

  it('adds hours after a break, and sends both periods of the day', async () => {
    const actions = await mount(shop());
    expect(times('mon')).toHaveLength(2);
    await tap(withText(group('mon'), 'button', t('agent.hours.addPeriod')));
    expect(times('mon')).toHaveLength(4);
    expect(times('mon')[2].value).toBe('13:00');
    await type(times('mon')[3], '18:00');
    await tap(save());
    expect(actions.saveHours).toHaveBeenCalledTimes(1);
    const sent = (actions.saveHours.mock.calls[0] as unknown as [Record<string, unknown>])[0];
    expect(sent.mon).toEqual({ open: '08:00', close: '12:00', more: [{ open: '13:00', close: '18:00' }] });
  });

  it('three periods at most; one taken away again', async () => {
    await mount(shop());
    await tap(withText(group('mon'), 'button', t('agent.hours.addPeriod')));
    await tap(withText(group('mon'), 'button', t('agent.hours.addPeriod')));
    expect(times('mon')).toHaveLength(6);
    expect(withText(group('mon'), 'button', t('agent.hours.addPeriod'))).toBeUndefined();
    await tap(withText(group('mon'), 'button', t('agent.hours.removePeriod')));
    expect(times('mon')).toHaveLength(4);
  });

  it('says a period past midnight in words, on the day it opens', async () => {
    await mount(shop());
    await type(times('fri')[0], '18:00');
    await type(times('fri')[1], '02:00');
    expect(group('fri').textContent).toContain(t('agent.hours.nextDay', { time: '02:00' }));
    expect(group('thu').textContent).not.toContain(t('agent.hours.nextDay', { time: '02:00' }));
    expect(save().disabled).toBe(false);
  });

  it('a day the server would refuse is said in its row, in words, and nothing is sent until it is put right', async () => {
    const actions = await mount(shop());
    await tap(withText(group('mon'), 'button', t('agent.hours.addPeriod')));
    await type(times('mon')[2], '11:00');
    expect(group('mon').textContent).toContain(t('agent.hours.wrong.overlap'));
    expect(times('mon')[2].getAttribute('aria-invalid')).toBe('true');
    expect(document.body.textContent).toContain(t('agent.hours.wrongSave'));
    expect(save().disabled).toBe(true);
    await tap(save());
    expect(actions.saveHours).not.toHaveBeenCalled();
    // Closes when it opens: said too.
    await type(times('mon')[2], '13:00');
    await type(times('tue')[1], '08:00');
    expect(group('mon').textContent).not.toContain(t('agent.hours.wrong.overlap'));
    expect(group('tue').textContent).toContain(t('agent.hours.wrong.same'));
    await type(times('tue')[1], '18:00');
    expect(save().disabled).toBe(false);
  });
});
