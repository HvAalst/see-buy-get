import { Abbreviated } from '../../../shared/ui/Abbr';
import { MandatesPanel } from './MandatesPanel';
import { LicencesPanel } from './LicenceParts';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { useT } from '../../../shared/i18n';
import { ContactCardPanel } from '../../tower/screens/ContactCardPanel';
import { NewPlace, type SiteView } from '../../tower/screens/SitePicker';
import type { BusinessActivity, BusinessClient, BusinessView } from '../api';
import { ACTIVITIES, mayAct, mayManage } from '../logic';
import { baysOf, dayName, loadsLine, WEEK, weekForm, type SiteWeek, type WeekForm } from '../../fleet/sites';
import type { BusinessActions } from '../useBusinessApp';
import { ACTIVITY_LABEL, ACTIVITY_SUB } from './ChooseScreen';
import { Gs1Panel } from './Gs1Panel';
import { GlnField } from './GlnField';
import { SystemPanel } from './SystemPanel';
import { KeysPanel } from './KeysPanel';
import { DirectoryPanel } from './DirectoryPanel';
import { AddressFields, addressPartName } from '../../../shared/account/AddressFields';
import { addressBody, anyPart, missingPart, sameAddress, type AddressFormat, type AddressParts } from '../../../shared/account/address';
import { refusalSentence } from '../../../shared/ui/ErrorNote';
import type { SbgError } from '../../../lib/sbg';

/**
 * WHAT THE BUSINESS SAYS ABOUT ITSELF — its name and numbers, what it does, how to reach it, the places it uses.
 *
 * The name and the registration number are what SeeBuyGet checked, so changing either puts the business back to
 * unchecked — and the form says that before it is saved, not after. What it does and its tax number are its own to
 * change at any time.
 */
/** 2026-12-11 — a panel a notice or a desk row opens Business details at (`?go=licences`, `?go=authorisations`). */
/** 2026-12-29 — and the agent whose link asked for an authorisation (`?authorise=<its public name>`). */
export type DetailsPanel = { id: 'licences' | 'authorisations'; seq: number; agent?: string };

export function DetailsScreen({ business, actions, client, focus, onFocused }: { business: BusinessView; actions: BusinessActions; client: BusinessClient | null; focus?: DetailsPanel | null; onFocused?: () => void }) {
  const t = useT();
  // The panel asked for, brought into view once it has read its list (each panel draws only then): looked for a few seconds,
  // then let go, so a panel with nothing to show does not hold the ask.
  useEffect(() => {
    if (!focus) return;
    let tries = 0;
    const timer = setInterval(() => {
      const panel = document.getElementById(focus.id);
      tries += 1;
      if (!panel && tries < 40) return;
      clearInterval(timer);
      panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      onFocused?.();
    }, 75);
    return () => clearInterval(timer);
  }, [focus?.seq]);
  // Kept after the panel is let go: the agent of a link is looked up while the panel comes into view.
  const [agentAsked, setAgentAsked] = useState<{ handle: string; seq: number } | undefined>(undefined);
  useEffect(() => {
    if (focus?.agent) setAgentAsked({ handle: focus.agent, seq: focus.seq });
  }, [focus?.seq]);
  const owner = mayManage(business.you.role);
  // Its address in its country's parts (the owner, 2026-11-01: "it goes on invoices"): its own country first.
  const partsOf = (b: BusinessView): AddressParts => (b.addressParts ? { ...b.addressParts } : { country: b.country });
  const [form, setForm] = useState({ name: business.name, registrationNo: business.registrationNo, taxNo: business.taxNo ?? '', addressParts: partsOf(business), activities: business.activities });
  const [addressFormat, setAddressFormat] = useState<AddressFormat | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sites, setSites] = useState<SiteView[] | null>(null);
  // The place whose loading hours and bays are being written, and what is written so far.
  const [loadingOf, setLoadingOf] = useState<string | null>(null);
  const [bays, setBays] = useState('');
  const [keepsHours, setKeepsHours] = useState(false);
  const [week, setWeek] = useState<WeekForm>(weekForm(undefined));
  const [placeBusy, setPlaceBusy] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  // A new place, outside a form; and a count the directory panel reads again on.
  const [addingPlace, setAddingPlace] = useState(false);
  const [placesRev, setPlacesRev] = useState(0);
  const works = mayAct(business.you.role);

  useEffect(() => {
    setForm({ name: business.name, registrationNo: business.registrationNo, taxNo: business.taxNo ?? '', addressParts: partsOf(business), activities: business.activities });
  }, [business]);

  const loadSites = useCallback(async () => {
    if (!client) return;
    const r = await (client.api as never as { sites: (id: string) => Promise<{ data?: unknown; error?: unknown }> }).sites(business.entityId);
    setSites(r.error || !r.data ? [] : ((r.data as { sites: SiteView[] }).sites ?? []));
  }, [client, business.entityId]);

  useEffect(() => {
    void loadSites();
  }, [loadSites]);

  const editLoading = (s: SiteView) => {
    setLoadingOf(s.siteId);
    setBays(s.loading?.bays ? String(s.loading.bays) : '');
    setKeepsHours(Boolean(s.loading?.hours));
    setWeek(weekForm(s.loading?.hours as SiteWeek | undefined));
    setPlaceError(null);
  };
  /** 2026-11-09 — a place's GLN, given or cleared; the list read again. */
  const saveGln = async (siteId: string, gln: string | null) => {
    if (!client) return { error: null };
    const api = client.api as never as { setSiteGln: (entityId: string, siteId: string, gln: string | null) => Promise<{ data?: unknown; error?: SbgError | null }> };
    const r = await api.setSiteGln(business.entityId, siteId, gln);
    if (!r.error) void loadSites();
    return r;
  };
  const saveLoading = async (siteId: string) => {
    if (!client) return;
    setPlaceBusy(true);
    setPlaceError(null);
    const api = client.api as never as { setSiteLoading: (entityId: string, siteId: string, body: Record<string, unknown>) => Promise<{ data?: unknown; error?: SbgError | null }> };
    const r = await api.setSiteLoading(business.entityId, siteId, { hours: keepsHours ? week : null, bays: baysOf(bays) });
    setPlaceBusy(false);
    if (r.error || !r.data) return setPlaceError((r.error && refusalSentence(r.error)) || null);
    setLoadingOf(null);
    actions.say(t('business.places.saved'));
    void loadSites();
  };

  const identityChanges = form.name.trim() !== business.name || form.registrationNo.trim() !== business.registrationNo;
  const addressChanged = !sameAddress(form.addressParts, partsOf(business));
  const addressMissing = addressChanged && anyPart(form.addressParts) ? missingPart(form.addressParts, addressFormat) : null;
  const dirty = identityChanges || form.taxNo.trim() !== (business.taxNo ?? '') || addressChanged || form.activities.join() !== business.activities.join();
  const checked = business.check.state !== 'unverified';
  const toggle = (a: BusinessActivity) => setForm((f) => ({ ...f, activities: f.activities.includes(a) ? f.activities.filter((x) => x !== a) : [...f.activities, a] }));

  const save = async (e: Event) => {
    e.preventDefault();
    if (!client || !dirty || addressMissing) return;
    setBusy(true);
    setError(null);
    const r = await client.update({
      ...(form.name.trim() !== business.name ? { name: form.name.trim() } : {}),
      ...(form.registrationNo.trim() !== business.registrationNo ? { registrationNo: form.registrationNo.trim() } : {}),
      ...(form.taxNo.trim() !== (business.taxNo ?? '') ? { taxNo: form.taxNo.trim() || null } : {}),
      // Nothing filled in is no address; otherwise its parts, which the server checks and prints as one line.
      ...(addressChanged ? (anyPart(form.addressParts) ? { addressParts: addressBody(form.addressParts.country, form.addressParts, addressFormat) } : { addressParts: null }) : {}),
      ...(form.activities.join() !== business.activities.join() ? { activities: form.activities } : {}),
    });
    setBusy(false);
    if (r.error || !r.data) return setError((r.error && refusalSentence(r.error)) || null);
    actions.setBusiness(r.data);
    actions.say(t('business.details.saved'));
  };

  return (
    <>
      <header class="cons__head">
        <h1 class="cons__title">{t('business.details.title')}</h1>
        <p class="cons__lede">{t('business.details.lede')}</p>
      </header>

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('business.details.factsTitle')}</span>
        </div>
        {owner ? (
          <form onSubmit={(e) => void save(e)}>
            <label class="cfield">
              <span class="cfield__label">{t('business.new.name')}</span>
              <input class="cinput" value={form.name} onInput={(e) => setForm((prev) => ({ ...prev, name: (e.target as HTMLInputElement).value }))} />
            </label>
            <div class="biz-two">
              <label class="cfield">
                <span class="cfield__label">{t('business.new.registrationNo')}</span>
                <input class="cinput" value={form.registrationNo} onInput={(e) => setForm((prev) => ({ ...prev, registrationNo: (e.target as HTMLInputElement).value }))} />
              </label>
              <label class="cfield">
                <span class="cfield__label">{t('business.new.taxNo')}</span>
                <input class="cinput" value={form.taxNo} onInput={(e) => setForm((prev) => ({ ...prev, taxNo: (e.target as HTMLInputElement).value }))} />
              </label>
            </div>
            <fieldset class="cfield">
              <legend class="cfield__label">{t('business.details.address')}</legend>
              <span class="chint">{t('business.details.addressHint')}</span>
              {/* Typed as one line before: shown, so it can be put into its parts rather than lost. */}
              {business.address && !business.addressParts ? <span class="chint">{t('account.address.before', { address: business.address })}</span> : null}
              {client ? (
                <AddressFields
                  id="biz-address"
                  look="console"
                  value={form.addressParts}
                  onChange={(addressParts) => setForm((prev) => ({ ...prev, addressParts }))}
                  loadFormat={(country) => client.addressFormat(country)}
                  loadCountries={() => client.countries()}
                  onFormat={setAddressFormat}
                />
              ) : null}
              {addressMissing ? <span class="chint">{t('account.address.missing', { part: addressPartName(t, addressMissing).toLowerCase() })}</span> : null}
            </fieldset>
            <fieldset class="cfield biz-acts">
              <legend class="cfield__label">{t('business.new.activities')}</legend>
              {ACTIVITIES.map((a) => (
                <label class="cfield--check biz-act" key={a}>
                  <input type="checkbox" checked={form.activities.includes(a)} onChange={() => toggle(a)} />
                  <span>
                    <strong>{t(ACTIVITY_LABEL[a])}</strong>
                    <span class="chint">{t(ACTIVITY_SUB[a])}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            {identityChanges && checked ? <p class="cons__caveat">{t('business.details.recheck')}</p> : null}
            {error ? <p class="cerr"><Abbreviated text={error} /></p> : null}
            <div class="twr-panelend">
              <button type="submit" class="cbtn cbtn--primary" disabled={busy || !dirty || !form.activities.length}>
                {t('business.details.save')}
              </button>
            </div>
          </form>
        ) : (
          <dl class="cons__facts">
            <div class="cons__fact">
              <dt class="cons__factk">{t('business.new.name')}</dt>
              <dd class="cons__factv">{business.name}</dd>
            </div>
            <div class="cons__fact">
              <dt class="cons__factk">{t('business.new.registrationNo')}</dt>
              <dd class="cons__factv">{business.registrationNo}</dd>
            </div>
            {business.taxNo ? (
              <div class="cons__fact">
                <dt class="cons__factk">{t('business.new.taxNo')}</dt>
                <dd class="cons__factv">{business.taxNo}</dd>
              </div>
            ) : null}
            <div class="cons__fact">
              <dt class="cons__factk">{t('business.details.address')}</dt>
              <dd class="cons__factv">{business.address ?? t('business.details.addressNone')}</dd>
            </div>
            <div class="cons__fact">
              <dt class="cons__factk">{t('business.new.activities')}</dt>
              <dd class="cons__factv">{business.activities.map((a) => t(ACTIVITY_LABEL[a])).join(', ')}</dd>
            </div>
          </dl>
        )}
      </section>

      {/* How anybody reaches them, published on their page and in every directory — once they are checked. */}
      <ContactCardPanel entityId={business.entityId} who={business.you.name} client={client as never} onPinned={() => setPlacesRev((n) => n + 1)} />

      {/* Its place in SeeBuyGet's public logistics directory, and its own line there (2026-10-30): an owner's to say. */}
      <DirectoryPanel client={client} owner={owner} actions={actions} placesRev={placesRev} />

      {/* 2026-12-11 — the authorisations between it and its clearing agents (the clearing-agent plan, part 2): given or held. */}
      <MandatesPanel client={client} business={business} owner={owner} mayAct={business.you.role !== 'viewer'} asked={agentAsked} onGo={actions.go} />

      {/* 2026-12-11 — its clearing licences, checked against each authority's list by two of our staff (the clearing-agent plan, part 3). */}
      <LicencesPanel client={client} mayAct={business.you.role !== 'viewer'} agent={business.activities.includes('clearing_agent')} />

      {/* The global barcode on its packages, beside ours: a GS1 company prefix is the business's own to give. */}
      <Gs1Panel business={business} actions={actions} client={client} owner={owner} />

      {/* Its own system, told each step of its loads (round 10): the address and secret an owner’s, the messages everybody’s to read. */}
      <SystemPanel actions={actions} client={client} owner={owner} works={works} />

      {/* Its keys, for its own systems to post and read its loads (round 12): an owner's to make and take away. */}
      <KeysPanel client={client} owner={owner} />

      <section class="cons__panel">
        <div class="cons__panelhead">
          <span class="cons__panelt">{t('tower.settings.placesTitle')}</span>
          {sites ? <span class="chint">{t('tower.settings.placesCount', { n: sites.length })}</span> : null}
        </div>
        <p class="cons__lede">{t('business.details.placesLede')}</p>
        {works ? (
          <div class="twr-panelend">
            <button type="button" class="cbtn cbtn--ghost cbtn--sm" onClick={() => setAddingPlace(true)}>
              {t('business.places.add')}
            </button>
          </div>
        ) : null}
        {addingPlace ? (
          <NewPlace
            kind="delivery"
            entityId={business.entityId}
            api={(client?.api ?? null) as never}
            title={t('business.places.addTitle')}
            onClose={() => setAddingPlace(false)}
            onSaved={() => {
              setAddingPlace(false);
              setPlacesRev((n) => n + 1);
              actions.say(t('business.places.added'));
              void loadSites();
            }}
          />
        ) : null}
        {sites === null ? (
          <p class="cons__empty">{t('business.loading')}</p>
        ) : sites.length === 0 ? (
          <p class="cons__empty">{t('tower.settings.placesNone')}</p>
        ) : (
          <div class="crows">
            {sites.map((s) => (
              <div class="crow" key={s.siteId}>
                <span class="crow__body">
                  <span class="crow__top">
                    <span class="crow__name">{s.name}</span>
                    <span class="ctag ctag--quiet">{t(s.kind === 'port' ? 'tower.settings.kindPort' : 'tower.settings.kindDelivery')}</span>
                  </span>
                  <span class="crow__sub">{s.from === 'pin' ? t('tower.sites.fromPin') : t('tower.sites.fromAddress', { address: s.address ?? '' })}</span>
                  {/* WHEN GOODS ARE LOADED HERE: a place of its own only, and its own word — read by its carriers' plans. */}
                  {s.kind === 'delivery' ? <span class="crow__sub">{loadsLine({ loadingBays: s.loading?.bays, hours: s.loading?.hours as SiteWeek | undefined }, t) ?? t('business.places.noLoading')}</span> : null}
                  {/* 2026-11-09 — the place's GLN: printed as the place on notes, and the ship-to on labels of goods sent here. */}
                  <GlnField id={`place-gln-${s.siteId}`} value={s.gln} may={works && Boolean(client)} none={t('business.places.gln.none')} setKey="business.places.gln.set" hint={t('business.places.gln.hint')} onSave={(gln) => saveGln(s.siteId, gln)} onSaved={(said) => actions.say(said)} />
                  {loadingOf === s.siteId ? (
                    <div style="margin-top:10px">
                      <span class="chint">{t('business.places.loadingHint')}</span>
                      <div class="twr-knobs__row">
                        <label class="twr-knob cfield">
                          <span class="cfield__label">{t('business.places.bays')}</span>
                          <input id={`place-bays-${s.siteId}`} class="cinput" inputMode="numeric" maxLength={2} value={bays} onInput={(e) => setBays((e.target as HTMLInputElement).value)} />
                        </label>
                      </div>
                      <label class="cfield cfield--check" style="margin-top:8px">
                        <input id={`place-hours-${s.siteId}`} type="checkbox" checked={keepsHours} onChange={(e) => setKeepsHours((e.target as HTMLInputElement).checked)} />
                        <span>{t('business.places.keepsHours')}</span>
                      </label>
                      {keepsHours
                        ? WEEK.map((d) => {
                            const day = week[d];
                            const name = dayName(d);
                            const setDay = (value: { open: string; close: string } | null) => setWeek((was) => ({ ...was, [d]: value }));
                            return (
                              <div class="twr-knobs__row" key={d}>
                                <label class="twr-knob cfield cfield--check">
                                  <input id={`place-open-${d}`} type="checkbox" checked={Boolean(day)} onChange={(e) => setDay((e.target as HTMLInputElement).checked ? { open: '08:00', close: '18:00' } : null)} />
                                  <span>{day ? name : t('business.places.closedOn', { day: name })}</span>
                                </label>
                                {day ? (
                                  <>
                                    <label class="twr-knob cfield">
                                      <span class="cfield__label">{t('fleet.sites.opens')}</span>
                                      <input class="cinput" type="time" aria-label={`${name} ${t('fleet.sites.opens')}`} value={day.open} onChange={(e) => setDay({ open: (e.target as HTMLInputElement).value, close: day.close })} />
                                    </label>
                                    <label class="twr-knob cfield">
                                      <span class="cfield__label">{t('fleet.sites.closes')}</span>
                                      <input class="cinput" type="time" aria-label={`${name} ${t('fleet.sites.closes')}`} value={day.close} onChange={(e) => setDay({ open: day.open, close: (e.target as HTMLInputElement).value })} />
                                    </label>
                                  </>
                                ) : null}
                              </div>
                            );
                          })
                        : <span class="chint">{t('business.places.anyHour')}</span>}
                      {placeError ? <p class="cerr"><Abbreviated text={placeError} /></p> : null}
                      <div style="display:flex;gap:8px;margin-top:10px">
                        <button type="button" class="cbtn cbtn--primary" disabled={placeBusy} onClick={() => void saveLoading(s.siteId)}>
                          {t('business.places.save')}
                        </button>
                        <button type="button" class="cbtn cbtn--ghost" disabled={placeBusy} onClick={() => setLoadingOf(null)}>
                          {t('business.places.cancel')}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </span>
                {s.kind === 'delivery' && works && loadingOf !== s.siteId ? (
                  <button type="button" class="cbtn cbtn--ghost" onClick={() => editLoading(s)}>
                    {t('business.places.loadingCta')}
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
