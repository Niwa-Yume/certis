import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../src/prisma/prisma.service';
import { RegistryService } from '../src/registry/registry.service';
import {
  User,
  auth,
  createApp,
  createAsset,
  createIssuer,
  http,
  issueTransferNonce,
  mint,
  nonceValue,
  ownerOf,
  registerUser,
  reportStolen,
  resetDatabase,
} from './helpers';

// L'acheteur de seconde main n'a pas de compte : le QR de cession lui en ouvre un (ADR-0025).
describe('Resale to a buyer without an account (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let seller: User;
  let watch: { id: string };

  const newEmail = () => `acheteur.${randomUUID()}@certis.test`;
  const join = (id: string, body: Record<string, unknown>) =>
    http(app)
      .post(`/assets/${id}/claim/account`)
      .send({ password: 'Password123!', ...body });

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(app);
    seller = await registerUser(app);
    watch = await createAsset(app, seller);
  });

  afterAll(async () => {
    await resetDatabase(app);
    await app.close();
  });

  it('R1: a live transfer QR creates the buyer’s account and gives them the watch, in one go', async () => {
    const nonce = await nonceValue(issueTransferNonce(app, seller, watch.id));
    const email = newEmail();

    const { body } = await join(watch.id, { nonce, email }).expect(201);
    expect(body).toEqual(
      expect.objectContaining({
        accessToken: expect.any(String),
        recoveryCode: expect.any(String),
        transferred: true,
        handover: false,
      }),
    );

    const buyer = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(buyer.role).toBe('OWNER');
    expect(await ownerOf(app, watch.id)).toBe(buyer.id);
    const asset = await prisma.asset.findUniqueOrThrow({
      where: { id: watch.id },
    });
    expect((await app.get(RegistryService).verify(asset)).problem).toBeNull();

    // Le compte ne contient que cette pièce : pas de pièce d'essai.
    const mine = await http(app)
      .get('/assets')
      .set(auth({ id: buyer.id, email, token: body.accessToken }))
      .expect(200);
    expect(mine.body).toEqual([expect.objectContaining({ id: watch.id })]);
  });

  it('R2: without a live QR for this very watch, no account is created', async () => {
    const email = newEmail();
    await join(watch.id, { nonce: randomUUID(), email }).expect(403);

    const other = await createAsset(app, seller);
    const elsewhere = await nonceValue(
      issueTransferNonce(app, seller, other.id),
    );
    await join(watch.id, { nonce: elsewhere, email }).expect(403);

    const verify = await nonceValue(
      http(app).post(`/assets/${watch.id}/verifications`).set(auth(seller)),
    );
    await join(watch.id, { nonce: verify, email }).expect(403);

    const late = await nonceValue(issueTransferNonce(app, seller, watch.id));
    await prisma.authNonce.updateMany({
      where: { nonceValue: late },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await join(watch.id, { nonce: late, email }).expect(410);

    expect(await prisma.user.count({ where: { email } })).toBe(0);
    expect(await ownerOf(app, watch.id)).toBe(seller.id);
  });

  it('R3: an offer reserved for someone else opens no account', async () => {
    const friend = await registerUser(app);
    const nonce = await nonceValue(
      issueTransferNonce(app, seller, watch.id, {
        recipientEmail: friend.email,
      }),
    );
    const email = newEmail();
    await join(watch.id, { nonce, email }).expect(403);
    expect(await prisma.user.count({ where: { email } })).toBe(0);
    expect(await ownerOf(app, watch.id)).toBe(seller.id);
  });

  it('R4: a stolen watch opens no account, and the QR stays unused', async () => {
    const nonce = await nonceValue(issueTransferNonce(app, seller, watch.id));
    await reportStolen(app, seller, watch.id).expect(201);
    const email = newEmail();
    await join(watch.id, { nonce, email }).expect(423);
    expect(await prisma.user.count({ where: { email } })).toBe(0);
  });

  it('R5: an e-mail that already has an account is told to sign in; the QR still works', async () => {
    const friend = await registerUser(app);
    const nonce = await nonceValue(issueTransferNonce(app, seller, watch.id));
    const { body } = await join(watch.id, {
      nonce,
      email: friend.email,
    }).expect(409);
    expect(body.message).toMatch(/connectez-vous/);
    await http(app)
      .post(`/assets/${watch.id}/claim`)
      .set(auth(friend))
      .send({ nonce })
      .expect(201);
  });

  it('R6: two people with the same QR: one gets the watch, the other gets nothing, not even an account', async () => {
    const nonce = await nonceValue(issueTransferNonce(app, seller, watch.id));
    const emails = [newEmail(), newEmail()];
    const answers = await Promise.all(
      emails.map((email) => join(watch.id, { nonce, email })),
    );
    expect(answers.map((r) => r.status).sort()).toEqual([201, 410]);
    expect(await prisma.user.count({ where: { email: { in: emails } } })).toBe(
      1,
    );
  });

  it('R7: the seller who types an unknown e-mail learns how to go on without it', async () => {
    const { body } = await issueTransferNonce(app, seller, watch.id, {
      recipientEmail: newEmail(),
    }).expect(404);
    expect(body.message).toMatch(/laissez/i);
    expect(body.message).not.toMatch(/invitation/i);
  });

  it('R8: a house can hand over to a client who never opened an invitation', async () => {
    // Une app neuve : la limite par minute de cette route est déjà atteinte par les tests ci-dessus.
    await app.close();
    app = await createApp();
    const house = await createIssuer(app);
    const { id } = (await mint(app, house)).body as { id: string };
    const nonce = await nonceValue(issueTransferNonce(app, house, id));
    const { body } = await join(id, { nonce, email: newEmail() }).expect(201);
    expect(body.handover).toBe(true);
  });
});
