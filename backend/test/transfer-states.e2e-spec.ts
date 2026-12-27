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
  issueVerifyNonce,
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

const preview = (app: INestApplication, id: string, nonce: string) =>
  http(app).post(`/assets/${id}/transfer-offers/preview`).send({ nonce });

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
    await app.get(PrismaService).authNonce.update({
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

  // Le client doit voir ce qu'on lui remet avant d'accepter (ADR-0023).
  it('shows the piece to whoever holds the QR, without consuming it nor naming anyone', async () => {
    const nonce = await nonceValue(
      issueTransferNonce(app, seller, watch.id, {
        recipientEmail: buyer.email,
      }),
    );
    const { body } = await preview(app, watch.id, nonce).expect(200);
    expect(body).toMatchObject({ handover: false, reserved: true });
    expect(body.piece.reference).toEqual(expect.any(String));
    expect(body.piece.seal).toMatch(/^[\w-]{20}$/);
    const text = JSON.stringify(body);
    for (const secret of [seller.email, buyer.email, seller.id, buyer.id])
      expect(text).not.toContain(secret);
    await claim(app, buyer, watch.id, nonce).expect(201);
  });

  it('shows nothing once the offer is over, or for another purpose', async () => {
    const declined = await nonceValue(
      issueTransferNonce(app, seller, watch.id),
    );
    await decline(app, buyer, watch.id, declined).expect(201);
    await preview(app, watch.id, declined).expect(410);

    const check = await nonceValue(issueVerifyNonce(app, seller, watch.id));
    await preview(app, watch.id, check).expect(403);

    const other = await createAsset(app, seller);
    const nonce = await nonceValue(issueTransferNonce(app, seller, other.id));
    await preview(app, watch.id, nonce).expect(403);
  });
});
