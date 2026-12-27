import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * À quel titre un compte tient une pièce (ADR-0029) :
 * - `owner` : son propriétaire, hors du stock de la maison ;
 * - `house` : elle est en stock, et tout compte de la maison agit pour elle ;
 * - `retailer` : elle est en stock, et la maison l'a confiée à ce détaillant.
 */
export type Hold = 'owner' | 'house' | 'retailer';

const HELD = {
  issuer: true,
  owner: { select: { issuerId: true } },
  retailer: true,
} satisfies Prisma.AssetInclude;
export type HeldAsset = Prisma.AssetGetPayload<{ include: typeof HELD }>;

/** En stock : la pièce appartient encore à un compte de la maison qui l'a signée. */
export const inStock = (asset: {
  issuerId: string;
  owner: { issuerId: string | null };
}) => asset.owner.issuerId === asset.issuerId;

/** Une seule règle dit qui tient une pièce : la fiche, les QR, l'invitation et la cession la relisent en base. */
@Injectable()
export class CustodyService {
  constructor(private readonly prisma: PrismaService) {}

  async read(
    assetId: string,
    userId: string,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<{ asset: HeldAsset | null; hold: Hold | null }> {
    const asset = await client.asset.findUnique({
      where: { id: assetId },
      include: HELD,
    });
    return {
      asset,
      hold: asset && (await this.holdOf(asset, userId, client)),
    };
  }

  async holdOf(
    asset: HeldAsset,
    userId: string,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<Hold | null> {
    if (!inStock(asset)) return asset.ownerId === userId ? 'owner' : null;
    const user = await client.user.findUnique({ where: { id: userId } });
    if (user?.role === 'ISSUER' && user.issuerId === asset.issuerId)
      return 'house';
    const { retailer } = asset;
    return retailer?.userId === userId && !retailer.revokedAt
      ? 'retailer'
      : null;
  }
}
