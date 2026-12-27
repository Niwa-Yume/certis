import { INestApplication } from '@nestjs/common';
import { IssuerService } from '../src/issuer/issuer.service';
import {
  Issuer,
  User,
  auth,
  authenticate,
  createApp,
  createIssuer,
  http,
  issueTransferNonce,
  issueVerifyNonce,
  mint,
  nonceValue,
  registerUser,
  resetDatabase,
} from './helpers';

// Une montre revient à sa maison, ou y entre des années après sa vente (ADR-0028).
type Link = { type: string; house?: string; soldAt?: string };
type Watch = {
  warrantyUntil: string | null;
  nextService: string | null;
  provenance: Link[];
};

describe('A watch comes back to its house, or joins the register long after its sale (e2e)', () => {
  let app: INestApplication;
  let house: Issuer;
  let owner: User;

  const terms = (body: object) =>
    http(app).put('/house').set(auth(house)).send(body).expect(200);
  const record = async (user: User, id: string) =>
    (await http(app).get(`/assets/${id}`).set(auth(user)).expect(200))
      .body as Watch;
  const register = async (body = {}) =>
    ((await mint(app, house, body).expect(201)).body as { id: string }).id;
  const pass = async (from: User, to: User, id: string) => {
    const nonce = await nonceValue(issueTransferNonce(app, from, id));
    const { body } = await http(app)
      .post(`/assets/${id}/claim`)
      .set(auth(to))
      .send({ nonce })
      .expect(201);
    return body as { handover: boolean; warrantyUntil: string | null };
  };
  const month = (date: Date, months: number) => {
    const d = new Date(date);
    d.setUTCMonth(d.getUTCMonth() + months);
    return d.toISOString().slice(0, 7);
  };

  beforeAll(async () => {
    app = await createApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    house = await createIssuer(app);
    owner = await registerUser(app);
  });

  afterAll(async () => {
    await resetDatabase(app);
    await app.close();
  });

  it('B1: bought back and sold again by its house, the watch carries the new warranty, not the old one', async () => {
    await terms({
      warrantyMonths: 6,
      resaleWarrantyMonths: 24,
      serviceYears: 5,
    });
    const id = await register();
    await pass(house, owner, id);
    await pass(owner, house, id);

    const buyer = await registerUser(app);
    const claimed = await pass(house, buyer, id);
    expect(claimed.handover).toBe(true);
    expect(claimed.warrantyUntil?.slice(0, 7)).toBe(month(new Date(), 24));
    const mine = await record(buyer, id);
    expect(mine.warrantyUntil).toBe(claimed.warrantyUntil);

    // L'acheteur suivant lit la même en vérifiant.
    const nonce = await nonceValue(issueVerifyNonce(app, buyer, id));
    const { body } = await authenticate(app, id, nonce).expect(200);
    expect(body.valid).toBe(true);
    expect(body.warrantyUntil).toBe(claimed.warrantyUntil);
  });

  it('B2: a warranty already given is never shortened by the second sale', async () => {
    await terms({
      warrantyMonths: 60,
      resaleWarrantyMonths: 24,
      serviceYears: 5,
    });
    const id = await register();
    const first = await pass(house, owner, id);
    await pass(owner, house, id);
    const buyer = await registerUser(app);
    expect((await pass(house, buyer, id)).warrantyUntil).toBe(
      first.warrantyUntil,
    );
    expect((await record(buyer, id)).warrantyUntil).toBe(first.warrantyUntil);
  });

  it('B3: without terms for pre-owned pieces, the house promises nothing new', async () => {
    await terms({ warrantyMonths: null, serviceYears: null });
    const id = await register();
    await pass(house, owner, id);
    await pass(owner, house, id);
    await terms({ warrantyMonths: 24, serviceYears: null });
    const buyer = await registerUser(app);
    expect((await pass(house, buyer, id)).warrantyUntil).toBeNull();
    expect((await record(buyer, id)).warrantyUntil).toBeNull();
  });

  it('B4: the signed story says who handed it over: the house, or one owner to the next', async () => {
    const id = await register();
    await pass(house, owner, id);
    await pass(owner, house, id);
    const buyer = await registerUser(app);
    await pass(house, buyer, id);
    const next = await registerUser(app);
    await pass(buyer, next, id);

    const story = (await record(next, id)).provenance;
    expect(story.map((e) => [e.type, e.house])).toEqual([
      ['MINT', undefined],
      ['TRANSFER', 'handover'],
      ['TRANSFER', 'return'],
      ['TRANSFER', 'handover'],
      ['TRANSFER', undefined],
    ]);
    const nonce = await nonceValue(issueVerifyNonce(app, next, id));
    const { body } = await authenticate(app, id, nonce).expect(200);
    expect(
      (body.provenance as Link[]).map((e) => e.house).filter(Boolean),
    ).toEqual(['handover', 'return', 'handover']);
  });

  it('B5: a watch sold years ago joins the register with its sale date: no warranty starts again', async () => {
    await terms({
      warrantyMonths: 24,
      resaleWarrantyMonths: 24,
      serviceYears: 5,
    });
    const soldAt = '2020-03-14';
    const id = await register({ soldAt });
    // Les conditions d'aujourd'hui n'étaient peut-être pas celles de la vente : rien n'est promis à sa place.
    expect((await pass(house, owner, id)).warrantyUntil).toBeNull();

    const mine = await record(owner, id);
    expect(mine.warrantyUntil).toBeNull();
    expect(mine.nextService?.slice(0, 7)).toBe('2025-03');
    expect(mine.provenance[0]).toEqual(
      expect.objectContaining({ type: 'MINT', soldAt }),
    );
  });

  it('B6: if its first warranty is still running, the house writes its end date, and the handover keeps it', async () => {
    await terms({
      warrantyMonths: 60,
      resaleWarrantyMonths: 24,
      serviceYears: 5,
    });
    const soldAt = `${month(new Date(), -6)}-01`;
    const warrantyUntil = `${month(new Date(), 18)}-01`;
    const id = await register({ soldAt, warrantyUntil });
    await pass(house, owner, id);
    expect((await record(owner, id)).warrantyUntil?.slice(0, 10)).toBe(
      warrantyUntil,
    );
  });

  it('B7: impossible dates are refused, and the message says which one', async () => {
    const later = new Date(Date.now() + 2 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const refused = async (body: object) =>
      (await mint(app, house, { ...body }).expect(400)).body.message as string;
    expect(await refused({ soldAt: later })).toContain('première vente');
    expect(await refused({ soldAt: 'mars 2020' })).toContain(
      'Date de la première vente : saisissez une date complète',
    );
    expect(
      await refused({ soldAt: '2020-03-14', warrantyUntil: '2019-01-01' }),
    ).toContain('fin de garantie');
    // Sans date de vente, la garantie part de la remise : une date saisie n'aurait pas de sens.
    expect(await refused({ warrantyUntil: later })).toContain('première vente');
  });

  it('B8: a piece bought back can be handed over by any account of the house', async () => {
    await terms({
      warrantyMonths: 24,
      resaleWarrantyMonths: 12,
      serviceYears: 5,
    });
    const colleague = await registerUser(app);
    await app.get(IssuerService).grant(colleague.id, house.issuerId);
    const id = await register({ soldAt: '2020-03-14' });
    await pass(house, owner, id);
    await pass(owner, colleague, id);
    const buyer = await registerUser(app);
    expect((await pass(house, buyer, id)).warrantyUntil?.slice(0, 7)).toBe(
      month(new Date(), 12),
    );
  });
});
