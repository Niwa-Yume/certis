import {
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Retailer } from '@prisma/client';
import { randomBytes } from 'crypto';
import { AssetService, maskEmail } from '../asset/asset.service';
import { pieceNotFound } from '../common/errors';
import { sha256 } from '../crypto/crypto.service';
import { inStock } from '../custody/custody.service';
import { PrismaService } from '../prisma/prisma.service';

const LINK_DAYS = 7;

const retailerNotFound = () =>
  new NotFoundException(
    'Ce détaillant est introuvable, ou son accès a été retiré : rechargez la liste des détaillants.',
  );
const linkNotFound = () =>
  new NotFoundException(
    'Ce lien de détaillant est introuvable ou a déjà servi : demandez-en un nouveau à la maison.',
  );

/** Le lien d'accès : son jeton n'est rendu qu'une fois, à la maison ; seule son empreinte est gardée. */
const newLink = () => {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + LINK_DAYS * 86_400_000);
  return { token, expiresAt, data: { tokenHash: sha256(token), expiresAt } };
};

/**
 * Les détaillants d'une maison (ADR-0029). La pièce confiée reste à la maison, dans la chaîne comme en
 * base : le détaillant la remet en son nom. Il ne lit ni le stock, ni les chiffres, ni les clients.
 */
@Injectable()
export class RetailerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly assets: AssetService,
  ) {}

  // shortcut: une boutique, un compte. Plusieurs vendeurs se partagent le même ; à séparer si une maison le demande.
  async invite(issuerId: string, name: string, email: string) {
    const known = await this.prisma.retailer.findFirst({
      where: { issuerId, email, revokedAt: null },
    });
    if (known) {
      throw new ConflictException(
        'Un détaillant a déjà un accès avec cette adresse : créez-lui un nouveau lien, ou retirez d’abord cet accès.',
      );
    }
    const { token, expiresAt, data } = newLink();
    const { id } = await this.prisma.retailer.create({
      data: { issuerId, name, email, ...data },
    });
    return { id, token, expiresAt: expiresAt.toISOString() };
  }

  /** Lien perdu ou expiré : un nouveau, qui annule le précédent. */
  async renew(issuerId: string, id: string) {
    const retailer = await this.ofHouse(issuerId, id);
    if (retailer.userId) {
      throw new ConflictException(
        'Ce détaillant a déjà ouvert son accès : il se connecte avec son e-mail et son mot de passe.',
      );
    }
    const { token, expiresAt, data } = newLink();
    await this.prisma.retailer.update({ where: { id }, data });
    return { id, token, expiresAt: expiresAt.toISOString() };
  }

  /** Ce que lit la maison : combien de pièces elle a confiées, combien ont été remises, et quand. Aucun client. */
  async list(issuerId: string) {
    const retailers = await this.prisma.retailer.findMany({
      where: { issuerId, revokedAt: null },
      include: {
        assets: {
          include: {
            owner: { select: { issuerId: true } },
            events: { where: { type: 'TRANSFER' }, orderBy: { seq: 'asc' } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    return retailers.map((r) => {
      const sold = r.assets.filter((a) => !inStock(a));
      const sales = sold.flatMap((a) =>
        a.events
          .filter((e) => (e.data as { house?: string }).house === 'handover')
          .slice(-1)
          .map((e) => e.at.toISOString()),
      );
      return {
        id: r.id,
        name: r.name,
        email: r.email,
        state: r.userId
          ? 'active'
          : r.expiresAt < new Date()
            ? 'expired'
            : 'invited',
        entrusted: r.assets.length - sold.length,
        sold: sold.length,
        lastSale: sales.sort().at(-1) ?? null,
      };
    });
  }

  /** L'accès retiré vaut tout de suite : les pièces reviennent à la maison, et un QR déjà montré ne sert plus. */
  async revoke(issuerId: string, id: string) {
    await this.ofHouse(issuerId, id);
    await this.prisma.$transaction((tx) => this.withdraw(tx, { id }));
    return { revoked: true };
  }

  /** Droit à l'effacement : le compte d'un détaillant part avec ses accès, et l'adresse avec lui. */
  forget(tx: Prisma.TransactionClient, userId: string) {
    return this.withdraw(tx, { userId });
  }

  private async withdraw(
    tx: Prisma.TransactionClient,
    where: Prisma.RetailerWhereInput,
  ) {
    const retailers = await tx.retailer.findMany({ where });
    const ids = retailers.map((r) => r.id);
    const held = await tx.asset.findMany({
      where: { retailerId: { in: ids } },
      include: { owner: { select: { issuerId: true } } },
    });
    await tx.asset.updateMany({
      where: { id: { in: held.filter(inStock).map((a) => a.id) } },
      data: { retailerId: null },
    });
    // La ligne reste, sans adresse : les pièces déjà remises gardent le nom de la boutique.
    await tx.retailer.updateMany({
      where: { id: { in: ids } },
      data: { revokedAt: new Date(), tokenHash: null, userId: null, email: '' },
    });
  }

  /** La maison confie des pièces de son stock, ou les reprend (`null`). Tout ou rien. */
  async entrust(
    issuerId: string,
    assetIds: string[],
    retailerId: string | null,
  ) {
    if (retailerId) {
      const retailer = await this.ofHouse(issuerId, retailerId);
      if (!retailer.userId) {
        throw new ConflictException(
          'Ce détaillant n’a pas encore ouvert son accès : attendez qu’il ouvre son lien, puis confiez-lui la pièce.',
        );
      }
    }
    const ids = [...new Set(assetIds)];
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.asset.updateMany({
        where: { id: { in: ids }, issuerId, owner: { issuerId } },
        data: { retailerId },
      });
      if (count !== ids.length) throw pieceNotFound();
      return { moved: count };
    });
  }

  /** Ce que voit le détaillant en ouvrant l'app : les pièces confiées, toutes maisons confondues. */
  async entrusted(userId: string) {
    const pieces = await this.prisma.asset.findMany({
      where: { retailer: { userId, revokedAt: null } },
      include: { issuer: true, owner: { select: { issuerId: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return pieces
      .filter(inStock)
      .map((p) => ({ ...this.assets.summary(p), house: p.issuer.name }));
  }

  /** Ce que montre le lien avant tout compte : la maison et la boutique, l'adresse masquée. */
  async open(token: string) {
    const retailer = await this.byToken(token);
    return {
      email: retailer.email,
      view: {
        house: retailer.issuer.name,
        name: retailer.name,
        email: maskEmail(retailer.email),
        expiresAt: retailer.expiresAt.toISOString(),
      },
    };
  }

  /** Le compte qui présente le jeton devient ce détaillant. Il doit porter l'adresse invitée. */
  async bind(token: string, user: { id: string; email: string }) {
    const retailer = await this.byToken(token);
    if (retailer.email !== user.email) {
      throw new ForbiddenException(
        'Ce lien est adressé à une autre adresse : connectez-vous avec le compte de l’e-mail invité.',
      );
    }
    const account = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    if (account.role === 'ISSUER') {
      throw new ConflictException(
        'Ce compte est celui d’une maison : pour un accès de détaillant, demandez un lien pour une autre adresse.',
      );
    }
    // Le jeton ne sert qu'une fois, même présenté deux fois au même instant.
    const { count } = await this.prisma.retailer.updateMany({
      where: { id: retailer.id, tokenHash: sha256(token) },
      data: { userId: user.id, tokenHash: null },
    });
    if (count !== 1) throw linkNotFound();
    return { linked: true };
  }

  private async byToken(token: string) {
    const retailer = await this.prisma.retailer.findUnique({
      where: { tokenHash: sha256(token) },
      include: { issuer: true },
    });
    if (!retailer) throw linkNotFound();
    if (retailer.expiresAt < new Date()) {
      throw new GoneException(
        'Ce lien de détaillant a expiré : il ne vaut que sept jours. Demandez-en un nouveau à la maison.',
      );
    }
    return retailer;
  }

  private async ofHouse(issuerId: string, id: string): Promise<Retailer> {
    const retailer = await this.prisma.retailer.findFirst({
      where: { id, issuerId, revokedAt: null },
    });
    if (!retailer) throw retailerNotFound();
    return retailer;
  }
}
