import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  User,
  auth,
  createApp,
  http,
  registerUser,
  resetDatabase,
} from './helpers';

// Un compte perdu, c'est un passeport perdu : un code de secours le rouvre, sans e-mail (ADR-0027).
describe('Recovering an account with its recovery code (e2e)', () => {
  let app: INestApplication;
  let user: User;
  // Tirés au hasard : aucun mot de passe de test n'est écrit ici.
  const chosen = randomUUID();
  const later = randomUUID();

  const newCode = (password = 'Password123!') =>
    http(app).post('/auth/recovery-code').set(auth(user)).send({ password });
  const recover = (body: object) => http(app).post('/auth/recover').send(body);
  const login = (password: string) =>
    http(app).post('/auth/login').send({ email: user.email, password });

  beforeEach(async () => {
    // Une app par test : les limites par minute de ces routes ne se cumulent pas.
    app = await createApp();
    await resetDatabase(app);
    user = await registerUser(app);
  });

  afterEach(async () => {
    await resetDatabase(app);
    await app.close();
  });

  it('C1: the code sets a new password once, and gives a new code', async () => {
    const { body } = (await newCode().expect(201)) as {
      body: { recoveryCode: string };
    };
    expect(body.recoveryCode).toMatch(
      /^([0-9A-HJKMNP-TV-Z]{5}-){3}[0-9A-HJKMNP-TV-Z]{5}$/,
    );

    // Recopié à la main : minuscules, espaces, O pour 0.
    const typed = body.recoveryCode
      .toLowerCase()
      .replace(/-/g, ' ')
      .replace(/0/g, 'o');
    const res = await recover({
      email: user.email,
      code: typed,
      password: chosen,
    }).expect(201);
    expect(res.body).toEqual({
      accessToken: expect.any(String),
      recoveryCode: expect.any(String),
    });
    expect(res.body.recoveryCode).not.toBe(body.recoveryCode);

    await login(chosen).expect(201);
    await login('Password123!').expect(401);
    await recover({
      email: user.email,
      code: body.recoveryCode,
      password: later,
    }).expect(401);
  });

  it('C2: a wrong code, an unknown e-mail and an account without a code give the same answer', async () => {
    const attempt = (email: string) =>
      recover({
        email,
        code: 'AAAAA-BBBBB-CCCCC-DDDDD',
        password: chosen,
      });
    const without = await attempt(user.email).expect(401);
    const unknown = await attempt(`x.${randomUUID()}@certis.test`).expect(401);
    await newCode().expect(201);
    const wrong = await attempt(user.email).expect(401);
    expect(unknown.body).toEqual(without.body);
    expect(wrong.body).toEqual(without.body);
    await login('Password123!').expect(201);
  });

  it('C3: a new code asks for the password, and only its digest is kept', async () => {
    await newCode('wrong-password').expect(403);
    const { body } = await newCode().expect(201);
    const stored = await app
      .get(PrismaService)
      .user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.recoveryHash).toEqual(expect.any(String));
    expect(JSON.stringify(stored)).not.toContain(body.recoveryCode);

    const me = await http(app).get('/auth/me').set(auth(user)).expect(200);
    expect(me.body.recovery).toBe(true);
  });

  it('C4: guessing is slowed down', async () => {
    const tries = Array.from({ length: 6 }, () =>
      recover({
        email: user.email,
        code: 'AAAAA-BBBBB-CCCCC-DDDDD',
        password: chosen,
      }),
    );
    const statuses = (await Promise.all(tries)).map((r) => r.status);
    expect(statuses).toContain(429);
  });
});
