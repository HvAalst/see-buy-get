import { useCallback, useEffect, useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { Button, Sheet } from '../../../shared/ui';
import { Abbreviated } from '../../../shared/ui/Abbr';
import { Listing } from '../../../shared/ui/Listing';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import type { BusinessClient, BusinessView } from '../api';
import type { Authorise, MandateAsk, MandateView } from '../clearing';
import { sectionsFor, type Section } from '../logic';
import { ParticipantPicker } from '../../tower/screens/ParticipantPicker';
import { agentRow, type DirectoryChoice } from '../../tower/directoryChoice';
import { AuthoriseStep, MandateLines, dayOf } from './MandateParts';
import { AskClientSheet, InviteAgentSheet, MandateGuideSheet } from './MandateGuide';

/**
 * DETAILS › AUTHORISATIONS: every authorisation the business gave or holds. The agent accepts; a second signer signs where two sign
 * jointly; either side ends it, at once, and files under way carry on. An owner signs a new one here before any file.
 *
 * 2026-12-29 — AND BOTH SIDES START HERE (the owner: "it should get started from here and not a dead end"): a trader signs with an agent
 * from the list, and where its agent is not in the list, sends it a link to sign up or asks for offers; an agent sends its client a link
 * that opens this panel on it (`asked`). What it all is stands in the step-through (MandateGuide.tsx), not in a paragraph above the list.
 */
export function MandatesPanel({ client, business, owner, mayAct, asked, onGo }: { client: BusinessClient | null; business: BusinessView; owner: boolean; mayAct: boolean; asked?: { handle: string; seq: number }; onGo: (section: Section) => void }) {
  const t = useT();
  const [items, setItems] = useState<MandateView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState<{ id: string; reason: string } | null>(null);
  const [cosigning, setCosigning] = useState<{ m: MandateView; ask: MandateAsk } | null>(null);
  const [picking, setPicking] = useState(false);
  const [agent, setAgent] = useState<{ id: string; name: string } | null>(null);
  const [learning, setLearning] = useState(false);
  const [asking, setAsking] = useState(false);
  const [inviting, setInviting] = useState(false);
  // What came of the last act here, and of a link an agent sent: said in the panel, where it was asked.
  const [said, setSaid] = useState<string | null>(null);
  const [linked, setLinked] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!client) return;
    const r = await client.clearing.mandates();
    if (r.error) return setError(refusalSentence(r.error));
    setItems(r.data?.items ?? []);
  }, [client]);
  useEffect(() => void load(), [load]);
  // Whoever clears holds them; everybody else gives them, and so does an agent that also sends or imports itself.
  const clears = business.activities.includes('clearing_agent');
  const sides = { agent: clears, trader: !clears || (['shipper', 'importer', 'expeditor'] as const).some((a) => business.activities.includes(a)) };
  // Import & export, where the agents are asked for an offer on a file: for a business that has none yet.
  const trades = sectionsFor(business.activities, Boolean(business.clearsIn?.length), business.appointedOn ?? []).includes('trade');
  const agents = async (): Promise<DirectoryChoice[]> => {
    if (!client) return [];
    const r = await client.api.chooseFromDirectory('clearing_agent');
    return (r.data as { items?: DirectoryChoice[] } | null | undefined)?.items ?? [];
  };
  // An agent's link, opened here: the agent found by its public name, then the signing on it — or why not, and what else to do.
  useEffect(() => {
    if (!asked || !client) return;
    let over = false;
    void (async () => {
      setLinked(null);
      const wanted = asked.handle.toLowerCase();
      const [found, given, own] = await Promise.all([agents(), client.clearing.mandates(), client.directory()]);
      if (over) return;
      if (own.data?.handle?.toLowerCase() === wanted) return setLinked(t('business.mandate.asked.own'));
      const a = found.find((x) => x.handle.toLowerCase() === wanted);
      if (!a) return setLinked(t('business.mandate.asked.notFound'));
      const has = given.data?.items.find((m) => m.you === 'trader' && m.agentEntityId === a.id && m.state !== 'ended' && m.state !== 'expired');
      if (has) return setLinked(t('business.mandate.asked.already', { agent: a.name, code: has.code, until: dayOf(has.validUntil) }));
      setError(null);
      setAgent({ id: a.id, name: a.name });
    })();
    return () => {
      over = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked?.seq, client]);
  if (!client || !items) return error ? <p class="cerr"><Abbreviated text={error} /></p> : null;
  const act = async (call: () => Promise<{ error?: unknown }>) => {
    setBusy(true);
    setError(null);
    const r = await call();
    setBusy(false);
    if (r.error) return setError(refusalSentence(r.error as never));
    setEnding(null);
    setCosigning(null);
    setAgent(null);
    await load();
  };
  const sign = async (body: Authorise | undefined) => {
    if (!body || !agent) return setAgent(null);
    setBusy(true);
    setError(null);
    const r = await client.clearing.newMandate({ ...body, agentEntityId: agent.id });
    setBusy(false);
    if (r.error || !r.data) return setError((r.error && refusalSentence(r.error)) || null);
    setSaid(t(r.data.state === 'awaiting_signature' ? 'business.mandate.signedFirst' : 'business.mandate.signed', { agent: agent.name }));
    setLinked(null);
    setAgent(null);
    await load();
  };
  const pick = () => {
    setSaid(null);
    setLearning(false);
    setPicking(true);
  };
  const ask = () => {
    setLearning(false);
    setAsking(true);
  };
  const cosign = async (m: MandateView) => {
    const r = await client.clearing.mandateAsk(m.agentEntityId);
    if (r.error || !r.data) return setError((r.error && refusalSentence(r.error)) || null);
    setCosigning({ m, ask: r.data });
  };
  return (
    <section class="cons__panel" id="authorisations">
      <div class="cons__panelhead">
        <span class="cons__panelt">{t('business.mandate.title')}</span>
        <div class="btnrow">
          {owner && sides.trader ? (
            <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={pick}>
              {t('business.mandate.new')}
            </button>
          ) : null}
          {mayAct && sides.agent ? (
            <button type="button" class={`cbtn cbtn--sm ${owner && sides.trader ? 'cbtn--ghost' : 'cbtn--primary'}`} disabled={busy} onClick={ask}>
              {t('business.mandate.askClient')}
            </button>
          ) : null}
          <Button variant="link" icon="help" full={false} onClick={() => setLearning(true)}>
            {t('business.mandate.learnMore')}
          </Button>
        </div>
      </div>
      {error && !agent ? <p class="cerr"><Abbreviated text={error} /></p> : null}
      {said ? (
        <p class="chint" role="status">
          {said}
        </p>
      ) : null}
      {linked ? (
        <p class="cnote" role="status">
          {linked}
        </p>
      ) : null}
      {learning ? (
        <MandateGuideSheet
          sides={sides}
          owner={owner}
          mayAsk={mayAct}
          trades={trades}
          onSign={pick}
          onAsk={ask}
          onGo={(section) => {
            setLearning(false);
            onGo(section);
          }}
          onClose={() => setLearning(false)}
        />
      ) : null}
      {asking ? (
        <AskClientSheet
          client={client}
          business={business}
          onClose={() => setAsking(false)}
          onGo={(where) => {
            setAsking(false);
            // Its place in the directory is a panel of this same screen.
            if (where === 'directory') document.getElementById('directory')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            else onGo(where);
          }}
        />
      ) : null}
      {inviting ? <InviteAgentSheet business={business} onClose={() => setInviting(false)} /> : null}
      <ParticipantPicker
        open={picking}
        title={t('business.mandate.new')}
        actionLabel={t('business.mandate.choose')}
        onClose={() => setPicking(false)}
        kinds={[
          {
            key: 'agents',
            labelKey: 'business.exports.agent.kind',
            load: async () => {
              const got = await agents();
              return { basis: t('business.exports.agent.basis', { n: got.length }), rows: got.map((a) => agentRow(a, t, { seen: 'business.exports.agent.seen', fresh: 'business.exports.agent.new' })) };
            },
          },
        ]}
        onPick={(row) => {
          setPicking(false);
          setError(null);
          setAgent({ id: row.id, name: row.name });
        }}
        more={
          <div class="linkcol">
            <span class="chint">{t('business.mandate.notListed')}</span>
            <Button
              variant="link"
              icon="send"
              onClick={() => {
                setPicking(false);
                setInviting(true);
              }}
            >
              {t('business.mandate.inviteAgent')}
            </Button>
            {trades ? (
              <>
                <span class="chint">{t('business.mandate.guide.noAgent')}</span>
                <Button variant="link" icon="globe" onClick={() => onGo('trade')}>
                  {t('business.mandate.guide.toTrade')}
                </Button>
              </>
            ) : null}
          </div>
        }
      />
      {agent ? (
        <Sheet open onClose={() => setAgent(null)} title={t('business.mandate.signTitle', { agent: agent.name })}>
          <AuthoriseStep key={agent.id} clearing={client.clearing} agent={agent} inline={false} inSheet startCountry={business.country} busy={busy} onCancel={() => setAgent(null)} onSign={(body) => void sign(body)} />
          {error ? <p class="cerr" role="alert"><Abbreviated text={error} /></p> : null}
        </Sheet>
      ) : null}
      {items.length ? (
        <Listing rows={items} words={(m) => [m.code, m.traderName, m.agentName, ...m.countries]}>
          {(shown) => (
            <div class="crows">
              {shown.map((m) => (
                <div class="crow" key={m.mandateId}>
                  <MandateLines m={m} />
                  <span class="twr-panelend">
                    {m.you === 'agent' && m.state === 'awaiting_agent' && mayAct ? (
                      <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => void act(() => client.clearing.acceptMandate(m.mandateId))}>
                        {t('business.mandate.accept')}
                      </button>
                    ) : null}
                    {m.you === 'trader' && m.state === 'awaiting_signature' && owner ? (
                      <button type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => void cosign(m)}>
                        {t('business.mandate.cosign')}
                      </button>
                    ) : null}
                    {m.state !== 'ended' && m.state !== 'expired' && mayAct && ending?.id !== m.mandateId ? (
                      <button type="button" class="cbtn cbtn--ghost cbtn--sm" disabled={busy} onClick={() => setEnding({ id: m.mandateId, reason: '' })}>
                        {t('business.mandate.end')}
                      </button>
                    ) : null}
                  </span>
                  {ending?.id === m.mandateId ? (
                    <div class="twr-knobs__row">
                      <label class="cfield">
                        <span class="cfield__label">{t('business.mandate.endReason')}</span>
                        <input class="cinput" value={ending.reason} maxLength={300} onInput={(e) => setEnding({ id: m.mandateId, reason: (e.target as HTMLInputElement).value })} />
                        <span class="chint">{t('business.mandate.endHint')}</span>
                      </label>
                      <div class="twr-panelend">
                        <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setEnding(null)}>
                          {t('business.mandate.cancel')}
                        </button>
                        <button type="button" class="cbtn cbtn--danger cbtn--sm" disabled={busy} onClick={() => void act(() => client.clearing.endMandate(m.mandateId, ending.reason.trim() || undefined))}>
                          {t('business.mandate.endConfirm')}
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {cosigning?.m.mandateId === m.mandateId ? (
                    <div class="twr-panelend">
                      {cosigning.ask.signers
                        .filter((s) => s.signing === 'jointly' && !m.signatures.some((x) => x.as === s.name))
                        .map((s) => (
                          <button key={s.name} type="button" class="cbtn cbtn--primary cbtn--sm" disabled={busy} onClick={() => void act(() => client.clearing.cosignMandate(m.mandateId, s.name))}>
                            {t('business.mandate.cosignAs', { name: s.name })}
                          </button>
                        ))}
                      <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setCosigning(null)}>
                        {t('business.mandate.cancel')}
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </Listing>
      ) : (
        <p class="cons__empty">{t(!sides.trader ? 'business.mandate.noneAgent' : owner ? 'business.mandate.none' : 'business.mandate.noneOwner')}</p>
      )}
    </section>
  );
}
