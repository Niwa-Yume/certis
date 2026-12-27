import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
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
  reportStolen,
  resetDatabase,
} from './helpers';

// La maison reste en lien : garantie, contact choisi, montres en circulation, avis (ADR-0026).
type Watch = {
  warrantyUntil: string;
  service: { dueBack: string | null };
  [key: string]: unknown;
};

describe('The link between a house and the people who wear its watches (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let house: Issuer;
  let owner: User;

  const terms = (user: User, body: object) =>
    http(app).put('/house').set(auth(user)).send(body);
  const overview = async (user: User = house) =>
    (await http(app).get('/house').set(auth(user)).expect(200)).body;
  const notices = async (user: User) =>
    (await http(app).get('/notices').set(auth(user)).expect(200))
      .body as Record<string, string>[];
  const record = async (user: User, id: string) =>
    (await http(app).get(`/assets/${id}`).set(auth(user)).expect(200))
      .body as Watch;
  const stock = async () =>
    ((await mint(app, house)).body as { id: string }).id;
  const pass = async (from: User, to: User, id: string, extra = {}) => {
    const nonce = await nonceValue(issueTransferNonce(app, from, id));
    return http(app)
      .post(`/assets/${id}/claim`)
      .set(auth(to))
      .send({ nonce, ...extra })
      .expect(201);
  };
  const monthsFrom = (n: number) => {
    const d = new Date();
    d.setUTCMonth(d.getUTCMonth() + n);
    return d.toISOString().slice(0, 7);
  };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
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

  it('L1: the warranty starts at the handover, enters the signed story, and follows the watch', async () => {
    await terms(house, { warrantyMonths: 24, serviceYears: 5 }).expect(200);
    const id = await stock();
    expect((await record(house, id)).warrantyUntil).toBeNull();

    await pass(house, owner, id);
    const mine = await record(owner, id);
    expect(mine.warrantyUntil.slice(0, 7)).toBe(monthsFrom(24));

    // La maison change ses conditions : une garantie déjà donnée ne bouge pas.
    await terms(house, { warrantyMonths: 12, serviceYears: 5 }).expect(200);
    const buyer = await registerUser(app);
    await pass(owner, buyer, id);
    expect((await record(buyer, id)).warrantyUntil).toBe(mine.warrantyUntil);

    // L'acheteur la lit en vérifiant, et elle est couverte par la signature.
    const nonce = await nonceValue(issueVerifyNonce(app, buyer, id));
    const { body } = await authenticate(app, id, nonce).expect(200);
    expect(body.valid).toBe(true);
    expect(body.warrantyUntil).toBe(mine.warrantyUntil);
    expect(JSON.stringify(body.proof.events)).toContain(mine.warrantyUntil);
  });

  it('L2: a house that sets no terms promises nothing', async () => {
    const id = await stock();
    await pass(house, owner, id);
    expect(await record(owner, id)).toEqual(
      expect.objectContaining({ warrantyUntil: null, nextService: null }),
    );
  });

  it('L3: the house learns who wears its watch only if the owner says so, and only as long as they say so', async () => {
    const id = await stock();
    await pass(house, owner, id);
    expect((await record(owner, id)).houseContact).toBe(false);
    expect((await overview()).contacts).toEqual([]);

    await http(app)
      .put(`/assets/${id}/contact`)
      .set(auth(owner))
      .send({ allowed: true })
      .expect(200);
    expect((await overview()).contacts).toEqual([
      expect.objectContaining({
        email: owner.email,
        piece: expect.objectContaining({ id }),
      }),
    ]);
    // Une autre maison n'en voit rien.
    expect((await overview(await createIssuer(app))).contacts).toEqual([]);

    await http(app)
      .put(`/assets/${id}/contact`)
      .set(auth(owner))
      .send({ allowed: false })
      .expect(200);
    expect((await overview()).contacts).toEqual([]);
  });

  it('L4: consent never follows the watch: the next owner starts from no', async () => {
    const id = await stock();
    await pass(house, owner, id, { houseContact: true });
    expect((await overview()).contacts).toHaveLength(1);

    const buyer = await registerUser(app);
    await pass(owner, buyer, id);
    expect((await overview()).contacts).toEqual([]);
    expect((await record(buyer, id)).houseContact).toBe(false);
    // L'ancien propriétaire ne décide plus.
    await http(app)
      .put(`/assets/${id}/contact`)
      .set(auth(owner))
      .send({ allowed: true })
      .expect(404);
  });

  it('L5: the house sees its watches in circulation as counts, without any name', async () => {
    await terms(house, { warrantyMonths: 24, serviceYears: 5 }).expect(200);
    await stock();
    const kept = await stock();
    const resold = await stock();
    await pass(house, owner, kept);
    await pass(house, owner, resold);
    const buyer = await registerUser(app);
    await pass(owner, buyer, resold);

    const view = await overview();
    expect(view).toEqual(
      expect.objectContaining({
        warrantyMonths: 24,
        serviceYears: 5,
        inStock: 1,
        withOwners: 2,
        resold: 1,
        serviceDue: 0,
        stolen: 0,
      }),
    );
    expect(JSON.stringify(view)).not.toContain(owner.email);
    expect(JSON.stringify(view)).not.toContain(buyer.email);
  });

  it('L6: only a house account reads or sets this', async () => {
    await http(app).get('/house').set(auth(owner)).expect(403);
    await terms(owner, { warrantyMonths: 24, serviceYears: 5 }).expect(403);
    await terms(house, { warrantyMonths: -1, serviceYears: 5 }).expect(400);
    await terms(house, { warrantyMonths: 24, serviceYears: 99 }).expect(400);
  });

  it('L7: notices tell the owner what is happening, most pressing first', async () => {
    await terms(house, { warrantyMonths: 24, serviceYears: 5 }).expect(200);
    const id = await stock();
    await pass(house, owner, id);
    const kinds = async () =>
      (await notices(owner)).filter((n) => n.assetId === id).map((n) => n.kind);
    expect(await kinds()).toEqual([]);

    await http(app)
      .post(`/assets/${id}/service-requests`)
      .set(auth(owner))
      .send({})
      .expect(201);
    const [request] = (
      await http(app).get('/service-requests').set(auth(house)).expect(200)
    ).body as { id: string }[];
    const dueBack = new Date(Date.now() + 40 * 86_400_000).toISOString();
    await http(app)
      .post(`/service-requests/${request.id}/receive`)
      .set(auth(house))
      .send({ dueBack })
      .expect(201);
    expect(await notices(owner)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'workshop', assetId: id, dueBack }),
      ]),
    );

    await http(app)
      .post(`/service-requests/${request.id}/return`)
      .set(auth(house))
      .send({ note: 'Révision complète' })
      .expect(201);
    expect(await kinds()).toEqual(['returned']);

    await http(app)
      .post(`/assets/${id}/shares`)
      .set(auth(owner))
      .send({ hours: 24, history: true })
      .expect(201);
    await reportStolen(app, owner, id).expect(201);
    expect(await kinds()).toEqual(['stolen', 'returned', 'share']);
  });

  it('L8: five years after the last visit, the owner is told, and the house can count it', async () => {
    await terms(house, { warrantyMonths: 24, serviceYears: 5 }).expect(200);
    const id = await stock();
    await pass(house, owner, id);
    // Le journal refuse UPDATE : on recule l'échéance en raccourcissant l'intervalle lu.
    await prisma.issuer.update({
      where: { id: house.issuerId },
      data: { serviceYears: 0 },
    });
    expect(await notices(owner)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'serviceDue', assetId: id }),
      ]),
    );
    expect((await overview()).serviceDue).toBe(1);
  });

  it('L9: the workshop promises a return date only if the house gives one', async () => {
    const id = await stock();
    await pass(house, owner, id);
    await http(app)
      .post(`/assets/${id}/service-requests`)
      .set(auth(owner))
      .send({})
      .expect(201);
    const [request] = (
      await http(app).get('/service-requests').set(auth(house)).expect(200)
    ).body as { id: string }[];
    await http(app)
      .post(`/service-requests/${request.id}/receive`)
      .set(auth(house))
      .send({})
      .expect(201);
    expect((await record(owner, id)).service.dueBack).toBeNull();
  });
});
