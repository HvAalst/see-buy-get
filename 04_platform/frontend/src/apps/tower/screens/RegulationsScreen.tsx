import { ctag } from '../../../shared/ui/ctag';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { countryNameIn } from '../../../shared/documents/documents';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Listing } from '../../../shared/ui/Listing';
import { useLocale, useT } from '../../../shared/i18n';
import { momentWords } from '../connections';
import { STATE_WORDS, rulesAside, holdReady, numberName, numberReady, reviewBounds, ruleAsks, ruleChangeLine, ruleName, type HeldState, type NationalRuleRow, type NationalRules, type RuleNumberRow } from '../nationalRules';
import { holds, offered } from '../staffRoles';
import type { TowerActions, TowerState } from '../useTowerApp';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import type { SbgError } from '../../../lib/sbg';

/**
 * 2026-11-30 — REGULATIONS (the owner: "When regulations change we should be able to 'On Hold' the regulation via the
 * country staff console"; then "yes, build it on those conditions"). Each rule one country's law asks for: the state it
 * is in, who set it aside, why, on what source and until which day, its numbers, and its changes. An administrator of
 * that country sets it to warn only or on hold at once; a second, different one confirms; either enforces it again.
 * A member of staff is shown the rules of the countries they work in (the server takes the others out).
 */
type Write = (key: string, write: () => Promise<{ error?: SbgError | null }>) => void;

export function RegulationsScreen({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const t = useT();
  const locale = useLocale();
  const client = actions.client();
  const who = state.who?.name;
  const writer = state.who?.mode !== 'operator' || holds(state.who.roles, 'admin');
  const [view, setView] = useState<NationalRules | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Read again when another country is picked at the top of the console (2026-12-08): the request goes with the pick, and
  // until now the rules of the country picked before stayed on screen until it was opened again.
  const picked = state.picked ?? null;
  // Only the latest read is shown: an answer for the country picked before, coming late, is dropped.
  const asked = useRef(0);
  const load = useCallback(async () => {
    if (!client) return;
    const mine = ++asked.current;
    const r = (await client.api.nationalRules()) as unknown as { data?: NationalRules; error?: SbgError | null };
    if (mine !== asked.current) return;
    if (r.error || !r.data) return setError((r.error && refusalSentence(r.error)) || t('tower.conn.unread'));
    setError(null);
    setView(r.data);
  }, [client]);

  useEffect(() => {
    void load();
  }, [load, picked]);

  const by = who ? { by: who } : {};
  const change: Write = (key, write) => {
    setBusy(key);
    void write().then(async (r) => {
      setBusy(null);
      if (r.error) return setError(refusalSentence(r.error));
      setError(null);
      await load();
    });
  };

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('tower.rules.title')}</h1>
        <p class="cons__lede">{t('tower.rules.lede')}</p>
      </header>
      {error ? (
        <p class="cerr" role="alert">
          <Abbreviated text={error} />
        </p>
      ) : null}
      {view === null ? (
        error ? null : (
          <p class="cons__empty">{t('tower.imports.loading')}</p>
        )
      ) : (
        <RegulationsBody
          view={view}
          writer={writer}
          busy={busy}
          now={Date.now()}
          picked={picked}
          nameOf={(code) => countryNameIn(code, locale)}
          onHold={(r, body) => (client ? change(`${r.id}:hold`, () => client.api.holdNationalRule(r.country, r.id, { ...body, ...by })) : undefined)}
          onConfirm={(r) => (client ? change(`${r.id}:confirm`, () => client.api.confirmNationalRule(r.country, r.id, { ...by })) : undefined)}
          onEnforce={(r, reason) => (client ? change(`${r.id}:enforce`, () => client.api.enforceNationalRule(r.country, r.id, { reason, ...by })) : undefined)}
          onNumber={(r, body) => (client ? change(`${r.id}:number`, () => client.api.setNationalRuleNumber(r.country, r.id, { ...body, ...by })) : undefined)}
        />
      )}
    </>
  );
}

/**
 * The overview's line: which national rules are not enforced now, for every member of staff of those countries — a hold
 * is otherwise seen only on this screen and in an email. Nothing while every rule is enforced, or while it cannot be read.
 */
export function RulesAsideLine({ state, actions }: { state: TowerState; actions: TowerActions }) {
  const client = actions.client();
  const [view, setView] = useState<NationalRules | null>(null);
  useEffect(() => {
    let live = true;
    void (client?.api.nationalRules() as unknown as Promise<{ data?: NationalRules; error?: unknown }> | undefined)?.then((r) => {
      if (live && !r.error && r.data) setView(r.data);
    });
    return () => {
      live = false;
    };
  }, [client, state.readAt]);
  return <RulesAsideNote aside={rulesAside(view)} onOpen={offered('rules', state.who?.mode === 'operator' ? state.who.roles : undefined) ? () => actions.go('rules') : undefined} />;
}

export function RulesAsideNote({ aside, onOpen }: { aside: NationalRuleRow[]; onOpen?: () => void }) {
  const t = useT();
  if (aside.length === 0) return null;
  return (
    <p class="cerr" role="status" style="max-width:96ch">
      <b>{t('tower.rules.asideLine', { n: aside.length })}</b> {aside.map((r) => `${ruleName(r.id, t)} (${t(STATE_WORDS[r.state].labelKey)})`).join('; ')}.{' '}
      {onOpen ? (
        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={onOpen}>
          {t('tower.rules.open')}
        </button>
      ) : null}
    </p>
  );
}

/** What the screen shows once the rules are read. */
export function RegulationsBody({
  view,
  writer,
  busy,
  now,
  picked,
  nameOf,
  onHold,
  onConfirm,
  onEnforce,
  onNumber,
}: {
  view: NationalRules;
  writer: boolean;
  busy: string | null;
  now: number;
  /** The country picked at the top of the console, if one is: then only its rules are read, and "none" names it. */
  picked?: string | null;
  nameOf: (code: string) => string;
  onHold: (rule: NationalRuleRow, body: { state: HeldState; reason: string; source: string; reviewOn: string }) => void;
  onConfirm: (rule: NationalRuleRow) => void;
  onEnforce: (rule: NationalRuleRow, reason: string) => void;
  onNumber: (rule: NationalRuleRow, body: { key: string; value: number; reason: string; source: string }) => void;
}) {
  const t = useT();
  if (view.rules.length === 0) return <p class="cons__empty">{picked ? t('tower.rules.nonePicked', { country: nameOf(picked) }) : t('tower.rules.none')}</p>;
  return (
    <>
      {!writer ? <p class="chint">{t('tower.rules.readOnly')}</p> : null}
      <Listing rows={view.rules} words={(r) => [ruleName(r.id, t), nameOf(r.country), r.country, r.authority, r.law, t(STATE_WORDS[r.state].labelKey)]}>
        {(shown) => shown.map((r) => <RuleCard key={r.id} rule={r} view={view} writer={writer} busy={busy} now={now} nameOf={nameOf} onHold={onHold} onConfirm={onConfirm} onEnforce={onEnforce} onNumber={onNumber} />)}
      </Listing>
    </>
  );
}

function RuleCard({
  rule,
  view,
  writer,
  busy,
  now,
  nameOf,
  onHold,
  onConfirm,
  onEnforce,
  onNumber,
}: {
  rule: NationalRuleRow;
  view: NationalRules;
  writer: boolean;
  busy: string | null;
  now: number;
  nameOf: (code: string) => string;
  onHold: (rule: NationalRuleRow, body: { state: HeldState; reason: string; source: string; reviewOn: string }) => void;
  onConfirm: (rule: NationalRuleRow) => void;
  onEnforce: (rule: NationalRuleRow, reason: string) => void;
  onNumber: (rule: NationalRuleRow, body: { key: string; value: number; reason: string; source: string }) => void;
}) {
  const t = useT();
  const words = STATE_WORDS[rule.state];
  const h = rule.hold;
  // One form open at a time on a rule: setting it aside (to which state), enforcing it again, or changing a number.
  const [open, setOpen] = useState<{ kind: 'hold'; state: HeldState } | { kind: 'enforce' } | { kind: 'number'; key: string } | null>(null);
  const [reason, setReason] = useState('');
  const [source, setSource] = useState('');
  const [reviewOn, setReviewOn] = useState('');
  const [value, setValue] = useState('');
  const bounds = reviewBounds(now, view.reviewMaxDays);
  const start = (next: typeof open) => {
    setReason('');
    setSource('');
    setReviewOn('');
    setValue('');
    setOpen(next);
  };
  const working = busy !== null;
  const whyFields = (withSource: boolean) => (
    <>
      <label class="cfield">
        <span class="cfield__label">{t('tower.rules.form.reason')}</span>
        <textarea class="cinput" rows={2} maxLength={500} value={reason} onInput={(e) => setReason(e.currentTarget.value)} />
      </label>
      {withSource ? (
        <label class="cfield">
          <span class="cfield__label">{t('tower.rules.form.source')}</span>
          <input class="cinput" maxLength={300} value={source} onInput={(e) => setSource(e.currentTarget.value)} />
        </label>
      ) : null}
    </>
  );
  const numberOpen: RuleNumberRow | undefined = open?.kind === 'number' ? rule.numbers.find((n) => n.key === open.key) : undefined;

  return (
    <section class="cons__panel">
      <div class="cons__panelhead">
        <span class="cons__panelt">{ruleName(rule.id, t)}</span>
        <span class={ctag(words.tone)}>{t(words.labelKey)}</span>
      </div>
      {ruleAsks(rule.id, t) ? <p class="chint">{ruleAsks(rule.id, t)}</p> : null}
      <dl class="cons__facts">
        <div class="cons__fact">
          <dt class="cons__factk">{t('tower.rules.fact.country')}</dt>
          <dd class="cons__factv">{nameOf(rule.country)}</dd>
        </div>
        <div class="cons__fact">
          <dt class="cons__factk">{t('tower.rules.fact.authority')}</dt>
          <dd class="cons__factv">{rule.authority}</dd>
        </div>
        <div class="cons__fact">
          <dt class="cons__factk">{t('tower.rules.fact.law')}</dt>
          <dd class="cons__factv">
            <Abbreviated text={rule.law} />
          </dd>
        </div>
        <div class="cons__fact">
          <dt class="cons__factk">{t('tower.rules.fact.now')}</dt>
          <dd class="cons__factv">{t(words.meansKey)}</dd>
        </div>
        {h ? (
          <>
            <div class="cons__fact">
              <dt class="cons__factk">{t('tower.rules.fact.by')}</dt>
              <dd class="cons__factv">
                {h.by} · {momentWords(h.since)}
              </dd>
            </div>
            <div class="cons__fact">
              <dt class="cons__factk">{t('tower.rules.fact.reason')}</dt>
              <dd class="cons__factv">{h.reason}</dd>
            </div>
            <div class="cons__fact">
              <dt class="cons__factk">{t('tower.rules.fact.source')}</dt>
              <dd class="cons__factv">{h.source}</dd>
            </div>
            <div class="cons__fact">
              <dt class="cons__factk">{t('tower.rules.fact.review')}</dt>
              <dd class="cons__factv">{h.reviewOn}</dd>
            </div>
            <div class="cons__fact">
              <dt class="cons__factk">{t('tower.rules.fact.confirmed')}</dt>
              <dd class="cons__factv">{h.confirmedBy ? `${h.confirmedBy} · ${momentWords(h.confirmedAt ?? '')}` : t('tower.rules.unconfirmed', { when: momentWords(h.lapsesAt ?? '') })}</dd>
            </div>
          </>
        ) : null}
      </dl>

      {rule.can.length === 0 ? <p class="chint">{t('tower.rules.never')}</p> : null}

      {writer && open === null ? (
        <div class="twr-panelend">
          {h && !h.confirmedBy ? (
            h.mine ? (
              <span class="chint">{t('tower.rules.confirmOwn')}</span>
            ) : (
              <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={working} onClick={() => onConfirm(rule)}>
                {t('tower.rules.confirm')}
              </button>
            )
          ) : null}
          {h ? (
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={working} onClick={() => start({ kind: 'enforce' })}>
              {t('tower.rules.enforce')}
            </button>
          ) : null}
          {rule.can
            .filter((s) => s !== rule.state)
            .map((s) => (
              <button key={s} type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={working} onClick={() => start({ kind: 'hold', state: s })}>
                {t(s === 'hold' ? 'tower.rules.setHold' : 'tower.rules.setWarn')}
              </button>
            ))}
        </div>
      ) : null}

      {open?.kind === 'hold' ? (
        <div>
          <p class="chint">{t(open.state === 'hold' ? 'tower.rules.holdHint' : 'tower.rules.warnHint', { days: view.unconfirmedDays })}</p>
          {whyFields(true)}
          <label class="cfield">
            <span class="cfield__label">{t('tower.rules.form.review', { n: view.reviewMaxDays })}</span>
            <input class="cinput" type="date" min={bounds.min} max={bounds.max} value={reviewOn} onInput={(e) => setReviewOn(e.currentTarget.value)} />
          </label>
          <div class="twr-panelend">
            <button
              type="button"
              class="cbtn cbtn--primary cbtn--sm"
              disabled={working || !holdReady({ reason, source, reviewOn }, bounds)}
              onClick={() => {
                onHold(rule, { state: open.state, reason: reason.trim(), source: source.trim(), reviewOn });
                setOpen(null);
              }}
            >
              {t(open.state === 'hold' ? 'tower.rules.setHold' : 'tower.rules.setWarn')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setOpen(null)}>
              {t('common.cancel')}
            </button>
          </div>
        </div>
      ) : null}

      {open?.kind === 'enforce' ? (
        <div>
          <p class="chint">{t('tower.rules.enforceHint')}</p>
          {whyFields(false)}
          <div class="twr-panelend">
            <button
              type="button"
              class="cbtn cbtn--primary cbtn--sm"
              disabled={working || reason.trim().length < 10}
              onClick={() => {
                onEnforce(rule, reason.trim());
                setOpen(null);
              }}
            >
              {t('tower.rules.enforce')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setOpen(null)}>
              {t('common.cancel')}
            </button>
          </div>
        </div>
      ) : null}

      {rule.numbers.length ? (
        <>
          <p class="ctbl__strong">{t('tower.rules.numbers')}</p>
          {rule.numbers.map((n) => (
            <p key={n.key} class="chint">
              <b>{numberName(n.key, t)}</b>: {n.value}
              {n.value !== n.written ? ` · ${t('tower.rules.number.written', { written: n.written })}` : ''}
              {writer && open === null ? (
                <span style="margin-inline-start:8px">
                  <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={working} onClick={() => start({ kind: 'number', key: n.key })}>
                    {t('tower.rules.number.change')}
                  </button>
                </span>
              ) : null}
            </p>
          ))}
        </>
      ) : null}

      {numberOpen ? (
        <div>
          <p class="chint">{t('tower.rules.number.hint')}</p>
          <label class="cfield">
            <span class="cfield__label">
              {numberName(numberOpen.key, t)} ({t('tower.rules.number.bounds', { min: numberOpen.min, max: numberOpen.max })})
            </span>
            <input class="cinput" inputMode="numeric" maxLength={8} value={value} onInput={(e) => setValue(e.currentTarget.value)} />
          </label>
          {whyFields(true)}
          <div class="twr-panelend">
            <button
              type="button"
              class="cbtn cbtn--primary cbtn--sm"
              disabled={working || !numberReady(numberOpen, { value, reason, source })}
              onClick={() => {
                onNumber(rule, { key: numberOpen.key, value: Number(value), reason: reason.trim(), source: source.trim() });
                setOpen(null);
              }}
            >
              {t('tower.rules.number.save')}
            </button>
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setOpen(null)}>
              {t('common.cancel')}
            </button>
          </div>
        </div>
      ) : null}

      <p class="ctbl__strong">{t('tower.rules.changes')}</p>
      {rule.changes.length === 0 ? <p class="chint">{t('tower.rules.noChanges')}</p> : null}
      <Listing rows={rule.changes} words={(c) => [momentWords(c.at), ruleChangeLine(c, t), c.source]}>
        {(shown) =>
          shown.map((c) => (
            <p key={c.id} class="chint">
              {momentWords(c.at)} · {ruleChangeLine(c, t)}
              {c.source ? ` · ${c.source}` : ''}
            </p>
          ))
        }
      </Listing>
    </section>
  );
}
