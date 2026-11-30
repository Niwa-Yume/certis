import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { IssuerService } from '../src/issuer/issuer.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { UserService } from '../src/user/user.service';

// Fait d'un compte l'émetteur d'une maison, avec sa propre clé (ADR-0003).
// Non destructif, donc utilisable sur une base de production : c'est l'accueil d'une maison.
// Le compte de la maison se crée ici, avec ISSUER_PASSWORD : c'est le seul compte hors invitation (ADR-0020).
// Usage : npm run issuer:grant -- <e-mail du compte> "<nom de l'émetteur>" ["<nom affiché>" "<rôle>" "<photo>"]
// Les trois derniers donnent un visage aux pièces que ce compte inscrira : le client le voit.
async function main() {
  const [rawEmail, name, displayName, title, photoUrl] = process.argv.slice(2);
  if (!rawEmail || !name) {
    console.error(
      'Usage : npm run issuer:grant -- <e-mail> "<nom de l\'émetteur>"',
    );
    process.exitCode = 2;
    return;
  }
  const email = rawEmail.trim().toLowerCase();
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });
  try {
    const prisma = app.get(PrismaService);
    const issuers = app.get(IssuerService);
    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      const password = process.env.ISSUER_PASSWORD;
      if (!password) {
        throw new Error(
          `Aucun compte ${email} : pour le créer, donnez son mot de passe dans ISSUER_PASSWORD.`,
        );
      }
      user = await app.get(UserService).create(email, password);
    }
    const issuer =
      (await prisma.issuer.findFirst({ where: { name } })) ??
      (await issuers.create(name));
    await issuers.grant(user.id, issuer.id);
    if (displayName) {
      await prisma.user.update({
        where: { id: user.id },
        data: { displayName, title: title ?? null, photoUrl: photoUrl ?? null },
      });
    }
    console.log(
      `${user.email} inscrit désormais au nom de « ${issuer.name} ».`,
    );
  } finally {
    await app.close();
  }
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
