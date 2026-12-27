import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { IssuerService } from '../src/issuer/issuer.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { RetailerService } from '../src/retailer/retailer.service';
import { RegistryService } from '../src/registry/registry.service';
import {
  Issuer,
  User,
  auth,
  claim,
  createApp,
  createIssuer,
  http,
  issueTransferNonce,
  mint,
  nonceValue,
  ownerOf,
  registerUser,
  resetDatabase,
} from './helpers';

// Le détaillant remet les pièces que la maison lui confie, et rien d'autre (ADR-0029).
type Shop = {
  id: string;
  name: string;
  state: string;
  entrusted: number;
  sold: number;
  lastSale: string | null;
};

describe('A retailer hands over the pieces a house entrusts to it (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let house: Issuer;

  const password = randomUUID();
  const stock = async (from: Issuer = house) =>
    ((await mint(app, from).expect(201)).body as { id: string }).id;
  const invite = async (from: Issuer = house, email = '') =>
    (
      await http(app)
        .post('/house/retailers')
        .set(auth(from))
        .send({
          name: 'Boutique du Lac',
          email: email || `boutique.${randomUUID()}@certis.test`,
        })
        .expect(201)
    ).body as { id: string; token: string };
  const open = (token: string) =>
    http(app).get(`/retailer-invitations/${token}`);
  const link = (token: string, user: User) =>
    http(app).post(`/retailer-invitations/${token}/link`).set(auth(user));
  const entrust = (ids: string[], retailerId: string | null, from = house) =>
    http(app)
      .put('/house/entrusted')
      .set(auth(from))
      .send({ assetIds: ids, retailerId });
  const shops = async (from: Issuer = house) =>
    (await http(app).get('/house/retailers').set(auth(from)).expect(200))
      .body as Shop[];
  const entrusted = async (user: User) =>
    (await http(app).get('/entrusted').set(auth(user)).expect(200)).body as {
      id: string;
      house: string;
    }[];
  const record = (user: User, id: string) =>
    http(app).get(`/assets/${id}`).set(auth(user));
  /** Un détaillant en place, et son compte. */
  const shop = async (from: Issuer = house, account?: User) => {
    const user = account ?? (await registerUser(app));
    const { id, token } = await invite(from, user.email);
    // Par le service : la route est limitée à dix essais par minute.
    await app.get(RetailerService).bind(token, user);
    return { id, user };
  };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    house = await createIssuer(app);
  });

  afterAll(async () => {
    await resetDatabase(app);
    await app.close();
  });

  it('D1: the shop opens its account with the link the house gives it, once', async () => {
    const email = `boutique.${randomUUID()}@certis.test`;
    const { token } = await invite(house, email);
    const { body } = await open(token).expect(200);
    expect(body).toEqual(
      expect.objectContaining({
        house: 'Atelier test',
        name: 'Boutique du Lac',
      }),
    );
    expect(JSON.stringify(body)).not.toContain(email);

    const accept = () =>
      http(app)
        .post(`/retailer-invitations/${token}/accept`)
        .send({ password });
    const account = (await accept().expect(201)).body as {
      accessToken: string;
      recoveryCode: string;
      user: { id: string };
    };
    expect(account.recoveryCode).toEqual(expect.any(String));
    const user = { ...account.user, email, token: account.accessToken };
    expect(await entrusted(user)).toEqual([]);
    const me = await http(app).get('/auth/me').set(auth(user)).expect(200);
    expect(me.body).toEqual(
      expect.objectContaining({ role: 'OWNER', issuer: null, retailer: true }),
    );
    expect((await shops())[0].state).toBe('active');
    await accept().expect(404);
  });

  it('D2: it hands an entrusted piece to a client, whose warranty starts that day', async () => {
    await http(app)
      .put('/house')
      .set(auth(house))
      .send({ warrantyMonths: 60, serviceYears: 5 })
      .expect(200);
    const { id: retailerId, user } = await shop();
    const [mine, kept] = [await stock(), await stock()];
    await entrust([mine], retailerId).expect(200);
    expect(await entrusted(user)).toEqual([
      expect.objectContaining({ id: mine, house: 'Atelier test' }),
    ]);
    expect((await record(user, mine).expect(200)).body.hold).toBe('retailer');
    await record(user, kept).expect(404);

    const nonce = await nonceValue(issueTransferNonce(app, user, mine));
    const preview = await http(app)
      .post(`/assets/${mine}/transfer-offers/preview`)
      .send({ nonce })
      .expect(200);
    expect(preview.body).toEqual(
      expect.objectContaining({ handover: true, by: 'Boutique du Lac' }),
    );
    const email = `client.${randomUUID()}@certis.test`;
    const { body } = await http(app)
      .post(`/assets/${mine}/claim/account`)
      .send({ nonce, email, password })
      .expect(201);
    expect(body.handover).toBe(true);
    const years = new Date(body.warrantyUntil as string).getUTCFullYear();
    expect(years).toBe(new Date().getUTCFullYear() + 5);

    const asset = await prisma.asset.findUniqueOrThrow({ where: { id: mine } });
    expect((await app.get(RegistryService).verify(asset)).problem).toBeNull();

    // La pièce remise n'est plus la sienne, et la maison lit la remise sans lire le client.
    await record(user, mine).expect(404);
    expect(await entrusted(user)).toEqual([]);
    const [seen] = await shops();
    expect(seen).toEqual(expect.objectContaining({ entrusted: 0, sold: 1 }));
    expect(seen.lastSale?.slice(0, 10)).toBe(
      new Date().toISOString().slice(0, 10),
    );
    expect(JSON.stringify(seen)).not.toContain(email);
  });

  it('D3: it can prepare a piece for a client before they come', async () => {
    const { id: retailerId, user } = await shop();
    const id = await stock();
    await entrust([id], retailerId).expect(200);
    const client = await registerUser(app);
    const { body } = await http(app)
      .post(`/assets/${id}/invitations`)
      .set(auth(user))
      .send({ email: client.email })
      .expect(201);
    const view = await http(app).get(`/invitations/${body.token}`).expect(200);
    expect(view.body.by).toBe('Boutique du Lac');
    await http(app)
      .post(`/invitations/${body.token}/link`)
      .set(auth(client))
      .expect(201);
    // La pièce l'attend à la boutique, pas à la maison : la fiche et l'avis le disent.
    expect((await record(client, id).expect(200)).body).toEqual(
      expect.objectContaining({ pending: true, by: 'Boutique du Lac' }),
    );
    const notices = await http(app)
      .get('/notices')
      .set(auth(client))
      .expect(200);
    expect(notices.body).toContainEqual(
      expect.objectContaining({ kind: 'pending', house: 'Boutique du Lac' }),
    );

    const nonce = await nonceValue(
      issueTransferNonce(app, user, id, { recipientEmail: client.email }),
    );
    await claim(app, client, id, nonce).expect(201);
    expect(await ownerOf(app, id)).toBe(client.id);
  });

  it('D4: it does nothing else: no registration, no stock, no house figures, no service, no theft report', async () => {
    const { id: retailerId, user } = await shop();
    const [mine, kept] = [await stock(), await stock()];
    await entrust([mine], retailerId).expect(200);

    await mint(app, user).expect(403);
    for (const path of ['/house', '/house/retailers', '/service-requests'])
      await http(app).get(path).set(auth(user)).expect(403);
    await http(app)
      .put('/house/entrusted')
      .set(auth(user))
      .send({ assetIds: [kept], retailerId })
      .expect(403);
    await http(app)
      .post(`/assets/${mine}/services`)
      .set(auth(user))
      .send({ note: 'x' })
      .expect(403);
    for (const path of ['stolen', 'service-requests'])
      await http(app)
        .post(`/assets/${mine}/${path}`)
        .set(auth(user))
        .send({})
        .expect(404);
    await http(app)
      .post(`/assets/${mine}/shares`)
      .set(auth(user))
      .send({ hours: 24, history: true })
      .expect(404);
    await http(app).get(`/assets/${mine}/history`).set(auth(user)).expect(404);
    await issueTransferNonce(app, user, kept).expect(403);

    // Se la remettre à soi-même ferait partir la garantie sans client.
    const nonce = await nonceValue(issueTransferNonce(app, user, mine));
    await claim(app, user, mine, nonce).expect(409);
    expect(await ownerOf(app, mine)).toBe(house.id);
  });

  it('D5: a piece taken back leaves the shop at once, and its QR is dead', async () => {
    const { id: retailerId, user } = await shop();
    const id = await stock();
    await entrust([id], retailerId).expect(200);
    const nonce = await nonceValue(issueTransferNonce(app, user, id));
    await entrust([id], null).expect(200);

    const client = await registerUser(app);
    await claim(app, client, id, nonce).expect(409);
    await record(user, id).expect(404);
    expect(await ownerOf(app, id)).toBe(house.id);
  });

  it('D6: a shop whose access is withdrawn loses its pieces, which go back to the house', async () => {
    const { id: retailerId, user } = await shop();
    const id = await stock();
    await entrust([id], retailerId).expect(200);
    const nonce = await nonceValue(issueTransferNonce(app, user, id));
    await http(app)
      .delete(`/house/retailers/${retailerId}`)
      .set(auth(house))
      .expect(200);

    await claim(app, await registerUser(app), id, nonce).expect(409);
    await issueTransferNonce(app, user, id).expect(403);
    expect(await entrusted(user)).toEqual([]);
    expect(await shops()).toEqual([]);
    await entrust([id], retailerId).expect(404);
    // La maison la remet elle-même.
    const own = await nonceValue(issueTransferNonce(app, house, id));
    await claim(app, await registerUser(app), id, own).expect(201);
  });

  it('D7: one shop can serve two houses, and neither sees the other', async () => {
    const other = await createIssuer(app, 'Autre maison');
    const { id: first, user } = await shop();
    const { id: second } = await shop(other, user);
    const [a, b] = [await stock(), await stock(other)];
    await entrust([a], first).expect(200);
    await entrust([b], second, other).expect(200);
    expect((await entrusted(user)).map((p) => p.house).sort()).toEqual([
      'Atelier test',
      'Autre maison',
    ]);
    expect(await shops()).toHaveLength(1);

    // Ni la pièce d'une autre maison, ni le détaillant d'une autre maison.
    const c = await stock();
    await entrust([b], first).expect(404);
    await entrust([c], second).expect(404);
    await http(app)
      .delete(`/house/retailers/${second}`)
      .set(auth(house))
      .expect(404);
  });

  it('D8: the link is personal, expires, and a new one replaces it', async () => {
    const user = await registerUser(app);
    const { id, token } = await invite(house, user.email);
    await link(token, await registerUser(app)).expect(403);

    const renewed = (
      await http(app)
        .post(`/house/retailers/${id}/invitation`)
        .set(auth(house))
        .expect(201)
    ).body as { token: string };
    await open(token).expect(404);
    await prisma.retailer.update({
      where: { id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await open(renewed.token).expect(410);
    await link(renewed.token, user).expect(410);
    expect((await shops())[0].state).toBe('expired');

    // Le compte d'une maison ne devient pas détaillant : son stock et ses pièces confiées se mélangeraient.
    const rival = await createIssuer(app, 'Autre maison');
    const { token: forRival } = await invite(house, rival.email);
    await link(forRival, rival).expect(409);
    // Deux accès pour la même adresse : un seul suffit.
    await http(app)
      .post('/house/retailers')
      .set(auth(house))
      .send({ name: 'Doublon', email: user.email })
      .expect(409);
  });

  it('D9: a shop that deletes its account gives its pieces back', async () => {
    const { id: retailerId, user } = await shop();
    const id = await stock();
    await entrust([id], retailerId).expect(200);
    await http(app)
      .delete('/auth/me')
      .set(auth(user))
      .send({ password: 'Password123!' })
      .expect(204);
    expect(await shops()).toEqual([]);
    const asset = await prisma.asset.findUniqueOrThrow({ where: { id } });
    expect(asset.retailerId).toBeNull();
    expect(asset.ownerId).toBe(house.id);
  });

  it('D10: the accounts of one house share its stock', async () => {
    const colleague = await registerUser(app);
    await app.get(IssuerService).grant(colleague.id, house.issuerId);
    const id = await stock();
    const list = await http(app)
      .get('/assets')
      .set(auth(colleague))
      .expect(200);
    expect((list.body as { id: string }[]).map((p) => p.id)).toContain(id);
    expect((await record(colleague, id).expect(200)).body.hold).toBe('house');

    // Elle est déjà à la maison : se la passer n'écrit rien dans son histoire.
    const inside = await nonceValue(issueTransferNonce(app, house, id));
    await claim(app, colleague, id, inside).expect(409);

    const client = await registerUser(app);
    const nonce = await nonceValue(issueTransferNonce(app, colleague, id));
    const { body } = await claim(app, client, id, nonce).expect(201);
    expect(body.handover).toBe(true);
    const asset = await prisma.asset.findUniqueOrThrow({ where: { id } });
    expect((await app.get(RegistryService).verify(asset)).problem).toBeNull();
    await record(colleague, id).expect(404);
  });

  it('D11: the house reads in its stock which shop has each piece; the shop does not read the others', async () => {
    const { id: retailerId, user } = await shop();
    const [out, here] = [await stock(), await stock()];
    await entrust([out], retailerId).expect(200);
    const list = async (who: User) =>
      (await http(app).get('/assets').set(auth(who)).expect(200)).body as {
        id: string;
        hold: string | null;
        retailer: { id: string; name: string } | null;
      }[];
    const pieces = await list(house);
    expect(pieces.find((p) => p.id === out)?.retailer).toEqual({
      id: retailerId,
      name: 'Boutique du Lac',
    });
    expect(pieces.find((p) => p.id === here)?.retailer).toBeNull();
    expect(pieces.find((p) => p.id === here)?.hold).toBe('house');
    expect((await list(user)).map((p) => p.id)).not.toContain(out);
  });

  it('D12: the engraved number opens the right passport, among the pieces one holds in stock', async () => {
    const { id: retailerId, user } = await shop();
    const register = async (serial: string) =>
      ((await mint(app, house, { serial }).expect(201)).body as { id: string })
        .id;
    // Deux montres de la même référence : seul leur numéro les distingue.
    const [first, second] = [
      await register('GC-0001'),
      await register('GC-0002'),
    ];
    const kept = await register('GC-0003');
    await entrust([first, second], retailerId).expect(200);
    const find = (who: User, serial: string) =>
      http(app).post('/assets/find').set(auth(who)).send({ serial });

    expect((await find(user, 'gc 0002').expect(200)).body).toEqual([
      expect.objectContaining({ id: second, name: 'Montre test' }),
    ]);
    expect((await find(house, 'GC-0003').expect(200)).body).toEqual([
      expect.objectContaining({ id: kept }),
    ]);
    // Une maison peut numéroter par référence : le même numéro rend alors les deux pièces, à départager.
    const twin = await register('GC-0003');
    expect((await find(house, 'GC-0003').expect(200)).body).toEqual([
      expect.objectContaining({ id: kept }),
      expect.objectContaining({ id: twin }),
    ]);
    // Ni une pièce restée à la maison, ni une pièce remise, ni par un compte sans stock.
    await find(user, 'GC-0003').expect(404);
    const client = await registerUser(app);
    const nonce = await nonceValue(issueTransferNonce(app, user, first));
    await claim(app, client, first, nonce).expect(201);
    await find(user, 'GC-0001').expect(404);
    await find(house, 'GC-0001').expect(404);
    await find(client, 'GC-0001').expect(404);
  });
});
