import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { EntityService } from '../src/foundation/entity/entity.service';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';
import { AGREED } from './agreed';

/**
 * 2026-12-28 — THE INVITATION BETWEEN A BUSINESS AND ITS CARRIER, OVER THE WIRE (the owner: "build the invitation link both directions").
 * A business our staff checked makes a link; anybody who opens it reads who asks; a fleet signs up with it, our staff check it, and it
 * records the contract, which an owner of the business accepts without a code. The other way: a fleet's contract read from its link by
 * somebody who is not signed in, and linked with it.
 */
describe('an invitation between a business and its carrier, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let operator: Record<string, string> = {};
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    operator = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
  });

  afterAll(async () => {
    await app?.close();
  });

  async function aPerson(tag: string): Promise<{ phone: string; auth: Record<string, string> }> {
    const n = digits();
    const phone = `+2547${n}6`.slice(0, 13);
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `${tag}-${n}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    const enrolled = (await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body;
    return { phone, auth: bearer(enrolled.token.access_token as string) };
  }

  async function aBusiness(name: string, checked: boolean): Promise<{ auth: Record<string, string>; entityId: string; name: string }> {
    const person = await aPerson('inviter');
    const n = digits();
    const made = (await http().post('/v1/sbg/business').set(person.auth).send({ name: `${name} ${n}`, country: 'KE', registrationNo: `REG-INV-${n}`, activities: ['shipper'], yourName: 'Achieng' }).expect(201)).body;
    if (checked) app.get(EntityService).get(made.business.entityId).business!.verification.state = 'verified';
    return { auth: bearer(made.token.access_token), entityId: made.business.entityId, name: made.business.name };
  }

  const bellOf = async (auth: Record<string, string>, kind: string) => (((await http().get('/v1/sbg/notifications/inbox').set(auth).expect(200)).body.items ?? []) as Array<{ kind: string; title: string; link?: string; data?: Record<string, unknown> }>).filter((n) => n.kind === kind);
  const officeOf = async (did: string) => bearer((await http().post('/v1/auth/token').send({ role: 'fleet_manager', did, tenant: did, type: 'client_credentials' }).expect(201)).body.access_token);

  it('goes from a business to a carrier that is new here: signed up, checked, and its contract offered and accepted', async () => {
    const tiles = await aBusiness('Kilimani Tiles', true);
    const unchecked = await aBusiness('Not Checked', false);
    const invites = '/v1/sbg/business/me/carrier-invites';
    // A business nobody checked is told so before it types a name, and refused by the door too. Staff invite for nobody.
    expect((await http().get(invites).set(unchecked.auth).expect(200)).body).toEqual({ items: [], mayInvite: false });
    expect((await http().post(invites).set(unchecked.auth).send({ carrierName: 'Eland' })).body.code).toBe('INVALID_STATE');
    expect((await http().post(invites).set(operator).send({ carrierName: 'Eland' })).status).toBe(403);
    const invite = (await http().post(invites).set(tiles.auth).send({ carrierName: 'Eland Transport' }).expect(201)).body;
    expect(invite).toMatchObject({ carrierName: 'Eland Transport', state: 'sent' });
    expect((await http().get(invites).set(tiles.auth).expect(200)).body).toMatchObject({ mayInvite: true, items: [{ inviteId: invite.inviteId }] });

    // Anybody who opens the link reads who asks, and nothing else.
    const read = (await http().get(`/v1/sbg/invitations/${invite.code}`).expect(200)).body;
    expect(read).toEqual({ kind: 'carrier', state: 'open', from: tiles.name, fromCountry: 'KE', to: 'Eland Transport', until: invite.expiresAt });
    expect((await http().get('/v1/sbg/invitations/ABCDE-FGHJK')).status).toBe(404);

    // The carrier signs its fleet up with it, its papers still to come: the business is told, and reads what it waits for.
    const owner = await aPerson('eland');
    const u = digits();
    const signed = (await http().post('/v1/sbg/fleet/signups').set(owner.auth).send({
      phone: owner.phone, companyName: `Eland Transport ${u}`, jurisdiction: 'KE', contactEmail: `eland-${u}@example.com`, ownerFullName: 'Juma Eland', ownerNationalId: `ID-${u}`, depotAddress: 'Enterprise Road, Nairobi', location: { lat: -1.3, lng: 36.85 },
      requirements: { businessRegistrationNo: `BR-${u}`, transportOperatorLicence: `TOL-${u}`, taxId: `P0${u}` }, carrierInvite: invite.code,
    }).expect(201)).body;
    expect(signed.status).toBe('DRAFT');
    const mine = async () => (await http().get(invites).set(tiles.auth).expect(200)).body.items[0];
    expect(await mine()).toMatchObject({ state: 'papers', fleetName: `Eland Transport ${u}` });
    expect((await bellOf(tiles.auth, 'carrier_invite_used')).map((n) => n.title)).toEqual([`Eland Transport ${u} signed up with your invitation`]);
    expect((await http().get(`/v1/sbg/invitations/${invite.code}`).expect(200)).body.state).toBe('used');
    expect((await http().post(`${invites}/${invite.inviteId}/withdraw`).set(tiles.auth)).body.code).toBe('INVALID_STATE');

    // Our staff check it. From that day it is asked for its contract, in its bell and on its page of contracts.
    const managers = app.get(FleetManagerService);
    managers.submitKyc(signed.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    expect((await mine()).state).toBe('checking');
    // 2026-12-29 — whoever checks it reads who waits for it, until it may work.
    const row = async () => ((await http().get('/v1/sbg/fleet/managers/setting-up').set(operator).expect(200)).body.items as Array<{ did: string; status: string; invitedBy?: string[] }>).find((r) => r.did === signed.did)!;
    expect(await row()).toMatchObject({ status: 'KYC_PENDING', invitedBy: [tiles.name] });
    managers.decideKyc(signed.did, true);
    managers.recordBond(signed.did);
    expect((await mine()).state).toBe('ready');
    expect(await row()).toMatchObject({ status: 'ACTIVE' });
    expect(await row()).not.toHaveProperty('invitedBy');
    const office = await officeOf(signed.did);
    const asks = `/v1/sbg/fleet/managers/${signed.did}/carrier-invites`;
    expect((await http().get(asks).set(office).expect(200)).body.items).toEqual([expect.objectContaining({ entityId: tiles.entityId, name: tiles.name, country: 'KE' })]);
    expect((await bellOf(office, 'contract_asked'))[0]).toMatchObject({ title: `${tiles.name} is waiting for your contract`, data: { entityId: tiles.entityId, name: tiles.name } });
    expect((await bellOf(tiles.auth, 'carrier_invite_ready')).map((n) => n.link)).toEqual(['/?go=contracts']);
    // Staff read it; the owner’s own sign-in and the business do not.
    await http().get(asks).set(operator).expect(200);
    expect((await http().get(asks).set(owner.auth)).status).toBe(403);
    expect((await http().get(asks).set(tiles.auth)).status).toBe(403);

    // It records the contract, no code anywhere; an owner of the business accepts, and the invitation is done.
    const contract = (await http().post(`/v1/sbg/fleet/managers/${signed.did}/contracts`).set(office).send({ shipperName: tiles.name, reference: 'TILES-27', askedBy: tiles.entityId }).expect(201)).body;
    expect((await http().get(asks).set(office).expect(200)).body.items).toEqual([]);
    expect((await http().get(invites).set(tiles.auth).expect(200)).body.items).toEqual([]);
    const accepted = (await http().post(`/v1/sbg/business/me/contracts/${contract.contractId}/accept`).set(tiles.auth).expect(201)).body;
    expect(accepted.shipper).toMatchObject({ entityId: tiles.entityId, linkedBy: 'Achieng' });
  }, 120_000);

  it('is used by a carrier that works here already, and a fleet’s own contract is read and linked from its link', async () => {
    const managers = app.get(FleetManagerService);
    const n = digits();
    const kudu = managers.register({
      companyName: `Kudu Haulage ${n}`, contactPhone: `+2548${n}1`.slice(0, 13), ownerFullName: 'O O', ownerNationalId: `MGR-INV-${n}`, location: { lat: -1.28, lng: 36.82 },
      requirements: { businessRegistrationNo: `BRN-INV-${n}`, transportOperatorLicence: `TOL-INV-${n}`, taxId: `TAX-INV-${n}` },
    });
    managers.submitKyc(kudu.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(kudu.did, true);
    managers.recordBond(kudu.did);
    const office = await officeOf(kudu.did);
    const tiles = await aBusiness('Kilimani Tiles', true);
    const invite = (await http().post('/v1/sbg/business/me/carrier-invites').set(tiles.auth).send({ carrierName: 'Kudu' }).expect(201)).body;
    const use = `/v1/sbg/fleet/managers/${kudu.did}/carrier-invites/use`;
    expect((await http().post(use).set(operator).send({ code: invite.code })).status).toBe(403);
    expect((await http().post(use).set(office).send({ code: 'ABCDE-FGHJK' })).status).toBe(404);
    expect((await http().post(use).set(office).send({ code: invite.code }).expect(201)).body).toMatchObject({ entityId: tiles.entityId, name: tiles.name });
    await http().post(`/v1/sbg/fleet/managers/${kudu.did}/contracts`).set(office).send({ shipperName: tiles.name, askedBy: tiles.entityId }).expect(201);

    // The other way round: the fleet recorded a contract first, and its customer opens the link signed in as nobody.
    const other = await aBusiness('Karen Bricks', false);
    const contract = (await http().post(`/v1/sbg/fleet/managers/${kudu.did}/contracts`).set(office).send({ shipperName: 'Karen Bricks', reference: 'BRICKS-27' }).expect(201)).body;
    const issued = (await http().post(`/v1/sbg/fleet/managers/${kudu.did}/contracts/${contract.contractId}/invite`).set(office).expect(201)).body;
    expect((await http().get(`/v1/sbg/invitations/${issued.code}`).expect(200)).body).toEqual({ kind: 'contract', state: 'open', from: kudu.companyName, fromCountry: 'KE', to: 'Karen Bricks', until: issued.expiresAt, reference: 'BRICKS-27' });
    const linked = (await http().post('/v1/sbg/business/me/contracts/link').set(other.auth).send({ code: issued.code }).expect(201)).body;
    expect(linked).toMatchObject({ fleetName: kudu.companyName, shipper: { entityId: other.entityId } });
    expect((await http().get(`/v1/sbg/invitations/${issued.code}`)).status).toBe(404);
  }, 120_000);
});
