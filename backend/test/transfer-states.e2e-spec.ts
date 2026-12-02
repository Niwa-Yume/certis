import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  User,
  auth,
  claim,
  createApp,
  createAsset,
  http,
  issueTransferNonce,
  nonceValue,
  ownerOf,
  registerUser,
  resetDatabase,
} from './helpers';

const status = (app: INestApplication, user: User, id: string, nonce: string) =>
  http(app)
    .post(`/assets/${id}/transfer-offers/status`)
    .set(auth(user))
    .send({ nonce });

const decline = (
  app: INestApplication,
  user: User,
  id: string,
  nonce: string,
) => http(app).post(`/assets/${id}/decline`).set(auth(user)).send({ nonce });

// Une cession a trois issues visibles des deux côtés : en attente, acceptée, refusée (ou expirée).
describe('Transfer offer states (e2e)', () => {
  let app: INestApplication;
  let seller: User;
  let buyer: User;
  let watch: { id: string };

  beforeAll(async () => {
    app = await createApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    seller = await registerUser(app);
    buyer = await registerUser(app);
    watch = await createAsset(app, seller);
  });

  afterAll(async () => {
    await resetDatabase(app);
    await app.close();
  });

  it('is pending once issued', async () => {
    const nonce = await nonceValue(issueTransferNonce(app, seller, watch.id));
    const res = await status(app, seller, watch.id, nonce).expect(200);
    expect(res.body.state).toBe('pending');
  });

  it('is accepted once the buyer claims it', async () => {
    const nonce = await nonceValue(issueTransferNonce(app, seller, watch.id));
    await claim(app, buyer, watch.id, nonce).expect(201);
    // Le vendeur n'est plus propriétaire, mais il peut encore lire l'issue de son offre.
    const res = await status(app, seller, watch.id, nonce).expect(200);
    expect(res.body.state).toBe('accepted');
  });

  it('is declined when the buyer refuses, and can no longer be claimed', async () => {
    const nonce = await nonceValue(issueTransferNonce(app, seller, watch.id));
    await decline(app, buyer, watch.id, nonce).expect(201);

    expect(
      (await status(app, seller, watch.id, nonce).expect(200)).body.state,
    ).toBe('declined');
    const res = await claim(app, buyer, watch.id, nonce).expect(410);
    expect(res.body.message).toMatch(/refusé/);
    expect(await ownerOf(app, watch.id)).toBe(seller.id);
  });

  it('is expired after its lifetime', async () => {
    const nonce = await nonceValue(issueTransferNonce(app, seller, watch.id));
    await app
      .get(PrismaService)
      .authNonce.update({
        where: { nonceValue: nonce },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
    expect(
      (await status(app, seller, watch.id, nonce).expect(200)).body.state,
    ).toBe('expired');
  });

  it('only shows its state to the seller who issued it', async () => {
    const nonce = await nonceValue(issueTransferNonce(app, seller, watch.id));
    await status(app, buyer, watch.id, nonce).expect(403);
  });

  it('cannot be declined by another account when reserved', async () => {
    const nonce = await nonceValue(
      issueTransferNonce(app, seller, watch.id, {
        recipientEmail: buyer.email,
      }),
    );
    const stranger = await registerUser(app);
    await decline(app, stranger, watch.id, nonce).expect(403);
    expect(
      (await status(app, seller, watch.id, nonce).expect(200)).body.state,
    ).toBe('pending');
  });

  it('cannot be declined once accepted', async () => {
    const nonce = await nonceValue(issueTransferNonce(app, seller, watch.id));
    await claim(app, buyer, watch.id, nonce).expect(201);
    await decline(app, buyer, watch.id, nonce).expect(410);
    expect(await ownerOf(app, watch.id)).toBe(buyer.id);
  });
});
