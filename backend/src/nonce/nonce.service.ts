import { pieceNotFound } from '../common/errors';
import { ForbiddenException, GoneException, Injectable } from '@nestjs/common';
import { AuthNonce, NoncePurpose, Prisma } from '@prisma/client';
import { CustodyService } from '../custody/custody.service';
import { PrismaService } from '../prisma/prisma.service';
import { randomUUID } from 'crypto';

// Vérification : scan pendant l'inspection. Transfert : l'acheteur doit se connecter puis confirmer.
const TTL_SECONDS: Record<NoncePurpose, number> = { VERIFY: 60, TRANSFER: 300 };

@Injectable()
export class NonceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly custody: CustodyService,
  ) {}

  /** Seul celui qui tient la pièce émet un nonce : son propriétaire, sa maison, ou son détaillant (AUDIT S2, ADR-0029). */
  async issue(
    assetId: string,
    issuerId: string,
    purpose: NoncePurpose,
    recipientId?: string,
  ) {
    const { asset, hold } = await this.custody.read(assetId, issuerId);
    if (!asset) throw pieceNotFound();
    if (!hold) {
      throw new ForbiddenException(
        'Seul le propriétaire de cette pièce peut créer ce QR : connectez-vous avec le compte qui la détient.',
      );
    }

    const nonce = await this.prisma.authNonce.create({
      data: {
        nonceValue: randomUUID(),
        purpose,
        assetId,
        issuedById: issuerId,
        recipientId,
        expiresAt: new Date(Date.now() + TTL_SECONDS[purpose] * 1000),
      },
    });
    return { nonce: nonce.nonceValue, expiresAt: nonce.expiresAt };
  }

  /**
   * Consomme un nonce lié à cet actif et à cette finalité (AUDIT S3, S4), une seule fois (S5).
   * Les contrôles de liaison portent sur des champs immuables ; l'unicité de la consommation
   * repose sur un UPDATE conditionnel, que PostgreSQL réévalue après verrou : un seul gagnant.
   */
  async consume(
    nonceValue: string,
    assetId: string,
    purpose: NoncePurpose,
    consumerId?: string,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const nonce = await this.bound(nonceValue, assetId, purpose, client);
    if (nonce.recipientId && nonce.recipientId !== consumerId) {
      throw new ForbiddenException(
        'Cette cession est réservée à un autre compte : connectez-vous avec l’e-mail indiqué par le vendeur, ou demandez-lui un nouveau QR.',
      );
    }

    const now = new Date();
    const { count } = await client.authNonce.updateMany({
      where: {
        id: nonce.id,
        used: false,
        declinedAt: null,
        expiresAt: { gt: now },
      },
      data: { used: true, usedAt: now },
    });
    if (count !== 1) {
      // Encore valide à la lecture mais refusé à l'écriture : quelqu'un l'a consommé entre-temps.
      throw this.gone(nonce, now);
    }
    return nonce;
  }

  /** Lit un QR encore valable sans le consommer : montrer la pièce avant que le client l'accepte. */
  async peek(nonceValue: string, assetId: string, purpose: NoncePurpose) {
    const nonce = await this.bound(nonceValue, assetId, purpose, this.prisma);
    const now = new Date();
    if (nonce.used || nonce.declinedAt || nonce.expiresAt <= now) {
      throw this.gone(nonce, now);
    }
    return nonce;
  }

  /** Le nonce, s'il est bien lié à cette pièce et à cette finalité. */
  private async bound(
    nonceValue: string,
    assetId: string,
    purpose: NoncePurpose,
    client: Prisma.TransactionClient | PrismaService,
  ) {
    const nonce = await client.authNonce.findUnique({ where: { nonceValue } });
    if (!nonce || nonce.assetId !== assetId || nonce.purpose !== purpose) {
      throw new ForbiddenException(
        'Ce QR ne correspond pas à cette pièce, ou à une autre action : demandez au propriétaire d’en créer un nouveau.',
      );
    }
    return nonce;
  }

  private gone(nonce: AuthNonce, now: Date) {
    if (nonce.declinedAt) {
      return new GoneException(
        'Cette cession a été refusée : ce QR ne vaut plus. Demandez au propriétaire d’en créer un nouveau.',
      );
    }
    return new GoneException(
      !nonce.used && nonce.expiresAt <= now
        ? 'Ce QR a expiré : il ne vaut que quelques minutes. Demandez-en un nouveau au propriétaire.'
        : 'Ce QR a déjà servi : il ne vaut qu’une fois. Demandez-en un nouveau au propriétaire.',
    );
  }
}
