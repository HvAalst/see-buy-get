// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { forgetSteps, pathDone, sendSteps, startSteps, useStep, wentWrong } from './steps';

/*
 * 2026-12-27 — A STEP COUNTED BY THE SCREEN IT IS ON (steps.ts, useStep): as it changes, and put aside when the screen is gone. A sign-in form of a
 * hub's staff stands inside the hub's own sign-in screen, which then counts nothing itself: it must not put the form's step aside.
 */
type Got = Array<{ step: string; n: number; ok: number; codes?: string[] }>;

function Form({ at }: { at: 'ask' | 'device' }) {
  useStep('sign-in', at);
  return null;
}
function Around({ inside, at }: { inside: boolean; at: 'ask' | 'device' }) {
  useStep('sign-in', !inside && 'ask');
  return inside ? <Form at={at} /> : null;
}

describe('a step on screen', () => {
  let host: HTMLElement;
  let got: Got;
  const draw = (el: preact.ComponentChildren) => act(async () => render(el, host));
  beforeEach(() => {
    host = document.body.appendChild(document.createElement('div'));
    got = [];
    forgetSteps();
    startSteps({ baseUrl: '', clientId: 'mdp/v1', headers: () => ({}), fetch: (async (_u: string, i: RequestInit) => (got.push(...(JSON.parse(i.body as string).steps as Got)), new Response('{"counting":true}'))) as unknown as typeof fetch });
  });
  afterEach(async () => {
    await draw(null);
    host.remove();
    forgetSteps();
  });
  const of = (step: string) => got.filter((s) => s.step === step).map((s) => [s.n, s.ok, s.codes ?? []]);

  it('a form inside another screen counts on, whatever the screen around it says; gone from the screen, nothing more is counted on it', async () => {
    await draw(<Around inside={false} at="ask" />);
    await draw(<Around inside at="ask" />);
    wentWrong('NOT_FOUND');
    await draw(<Around inside at="device" />);
    await sendSteps();
    // One go: the same step on the two screens is reached once.
    expect([of('sign-in'), of('sign-in/ask'), of('sign-in/device')]).toEqual([[[1, 0, []]], [[1, 1, ['NOT_FOUND']]], [[1, 0, []]]]);
    got = [];
    await draw(null);
    wentWrong('TIMEOUT');
    await sendSteps();
    expect(got).toEqual([]);
  });

  it('done while the step is still drawn: finished once, and drawn again it is not begun again', async () => {
    await draw(<Form at="ask" />);
    pathDone('sign-in');
    await draw(<Form at="ask" />);
    await sendSteps();
    expect([of('sign-in'), of('sign-in/ask')]).toEqual([[[1, 1, []]], [[1, 1, []]]]);
  });
});
