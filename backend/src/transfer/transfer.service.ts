import { pieceNotFound } from '../common/errors';
import {
  ConflictException,
  ForbiddenException,
  GoneException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Event, Issuer, Prisma } from '@prisma/client';
import { warrantyFrom, warrantyOf } from '../asset/terms';
import { CustodyService, inStock } from '../custody/custody.service';
import { PrismaService } from '../prisma/prisma.service';
import { NonceService } from '../nonce/nonce.service';
import { RegistryService } from '../registry/registry.service';

// Tant qu'une pièce est déclarée volée, elle ne change pas de mains (ADR-0006).
const stolen = () =>
  new HttpException(
    'Cette montre est déclarée volée : elle ne peut pas changer de propriétaire. Si elle a été retrouvée, son propriétaire peut lever l’alerte.',
    HttpStatus.LOCKED,
  );

@Injectable()
export class TransferService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly nonce: NonceService,
    private readonly registry: RegistryService,
    private readonly custody: CustodyService,
  ) {}

  /** Étape 1 : le propriétaire émet une offre (QR), éventuellement réservée à un destinataire. */
  async createOffer(assetId: string, ownerId: string, recipientEmail?: string) {
    const { asset, hold } = await this.custody.read(assetId, ownerId);
    if (hold && asset?.status === 'STOLEN') throw stolen();

    let recipientId: string | undefined;
    if (recipientEmail) {
      const recipient = await this.prisma.user.findUnique({
        where: { email: recipientEmail },
      });
      if (!recipient) {
        throw new NotFoundException(
          'Aucun compte Certis n’utilise cet e-mail : vérifiez-le, ou laissez-le vide. L’acheteur créera son compte en scannant le QR.',
        );
      }
      recipientId = recipient.id;
      // Remise d'une pièce invitée : réservée au compte qui a présenté le jeton, pas à l'e-mail (ADR-0019).
      const invitation = await this.prisma.invitation.findFirst({
        where: { assetId, email: recipientEmail },
      });
      if (invitation && invitation.acceptedUserId !== recipient.id) {
        throw new ConflictException(
          'Le client n’a pas encore accepté l’invitation : il doit l’ouvrir avec le QR remis en boutique avant la remise.',
        );
      }
    }
    return this.nonce.issue(assetId, ownerId, 'TRANSFER', recipientId);
  }

  /** Le vendeur suit son offre : en attente, acceptée, refusée ou expirée. Lui seul la lit. */
  async offerState(assetId: string, nonceValue: string, userId: string) {
    const offer = await this.prisma.authNonce.findUnique({
      where: { nonceValue },
    });
    if (
      !offer ||
      offer.assetId !== assetId ||
      offer.purpose !== 'TRANSFER' ||
      offer.issuedById !== userId
    ) {
      throw new ForbiddenException(
        'Seul le propriétaire qui a créé ce QR peut suivre sa cession.',
      );
    }
    const state = offer.used
      ? 'accepted'
      : offer.declinedAt
        ? 'declined'
        : offer.expiresAt <= new Date()
          ? 'expired'
          : 'pending';
    return { state, expiresAt: offer.expiresAt };
  }

  /** Le destinataire refuse : l'offre meurt tout de suite, et le vendeur le voit. */
  async decline(assetId: string, nonceValue: string, userId: string) {
    const offer = await this.prisma.authNonce.findUnique({
      where: { nonceValue },
    });
    if (!offer || offer.assetId !== assetId || offer.purpose !== 'TRANSFER') {
      throw new ForbiddenException(
        'Ce QR ne correspond pas à cette pièce : demandez au propriétaire d’en créer un nouveau.',
      );
    }
    if (offer.recipientId && offer.recipientId !== userId) {
      throw new ForbiddenException(
        'Cette cession est réservée à un autre compte : seul ce compte peut l’accepter ou la refuser.',
      );
    }
    const now = new Date();
    const { count } = await this.prisma.authNonce.updateMany({
      where: {
        id: offer.id,
        used: false,
        declinedAt: null,
        expiresAt: { gt: now },
      },
      data: { declinedAt: now },
    });
    if (count !== 1) {
      throw new GoneException(
        offer.used
          ? 'Cette cession a déjà été acceptée : elle ne peut plus être refusée.'
          : 'Cette cession n’est plus en cours : rien à refuser.',
      );
    }
    return { id: assetId, declined: true };
  }

  /** Étape 2 : le destinataire scanne le QR et accepte. Tout ou rien, une seule fois. */
  claim(
    assetId: string,
    nonceValue: string,
    newOwnerId: string,
    houseContact = false,
  ) {
    return this.prisma.$transaction((tx) =>
      this.claimIn(tx, assetId, nonceValue, newOwnerId, houseContact),
    );
  }

  /** La même étape, dans la transaction de l'appelant : le compte de l'acheteur naît avec elle (ADR-0025). */
  async claimIn(
    tx: Prisma.TransactionClient,
    assetId: string,
    nonceValue: string,
    newOwnerId: string,
    houseContact: boolean,
  ) {
    const { asset, hold: mine } = await this.custody.read(
      assetId,
      newOwnerId,
      tx,
    );
    if (!asset) throw pieceNotFound();
    if (asset.status === 'STOLEN') throw stolen();
    // Ni à soi-même, ni entre comptes d'une maison, ni un détaillant pour son compte : la garantie partirait sans client.
    if (mine) {
      throw new ConflictException(
        {
          owner:
            'Vous êtes déjà propriétaire de cette montre : ce QR sert à la céder à quelqu’un d’autre.',
          house:
            'Cette pièce est déjà dans le stock de votre maison : ce QR sert à la remettre à un client.',
          retailer:
            'Cette pièce vous est confiée : ce QR sert à la remettre à un client, pas à votre propre compte.',
        }[mine],
      );
    }

    const offer = await this.nonce.consume(
      nonceValue,
      assetId,
      'TRANSFER',
      newOwnerId,
      tx,
    );

    // Celui qui a créé le QR tient-il encore la pièce ? Un accès de détaillant retiré, ou une pièce reprise, le rend caduc.
    const giver = await this.custody.holdOf(asset, offer.issuedById, tx);
    // Garde optimiste : rien n'a bougé depuis cette lecture, ni le propriétaire, ni le détaillant.
    // Le contact laissé à la maison ne suit pas la pièce : le nouveau propriétaire repart de non (ADR-0026).
    const taker = await tx.user.findUniqueOrThrow({
      where: { id: newOwnerId },
    });
    const returned = taker.issuerId === asset.issuerId;
    const moved = giver
      ? await tx.asset.updateMany({
          where: {
            id: assetId,
            ownerId: asset.ownerId,
            retailerId: asset.retailerId,
            status: 'ACTIVE',
          },
          data: {
            ownerId: newOwnerId,
            houseContact,
            // Remise par la maison elle-même, ou revenue en stock : aucun détaillant n'y est pour rien.
            ...(giver === 'house' || returned ? { retailerId: null } : {}),
          },
        })
      : { count: 0 };
    if (moved.count !== 1) {
      throw new ConflictException(
        inStock(asset)
          ? 'Cette pièce n’est plus confiée à ce détaillant : ce QR ne vaut plus. Demandez-en un nouveau à la maison.'
          : 'La montre a changé de propriétaire depuis la création de ce QR : il ne vaut plus. Demandez-en un nouveau au propriétaire actuel.',
      );
    }

    const handover = giver !== 'owner';
    const house = handover ? 'handover' : returned ? 'return' : null;
    const events = await tx.event.findMany({
      where: { assetId },
      orderBy: { seq: 'asc' },
    });
    // La garantie part de la remise par la maison, et entre dans la chaîne signée. Une revente ne la touche pas.
    const warrantyUntil = handover
      ? warrantyFrom(new Date(), this.warrantyMonths(events, asset.issuer))
      : null;
    // Le passeport ne change pas : la cession est un maillon de la chaîne, signé par la plateforme.
    await this.registry.append(tx, asset, 'TRANSFER', {
      // Une pièce en stock part au nom du compte qui l'y détient, même remise par un collègue ou un détaillant.
      from: this.registry.actorRef(assetId, asset.ownerId),
      to: this.registry.actorRef(assetId, newOwnerId),
      ...(house ? { house } : {}),
      ...(warrantyUntil ? { warrantyUntil } : {}),
    });
    // Remise : la pièce quitte le stock de sa maison. L'e-mail invité ne sert plus, on l'oublie.
    await tx.invitation.deleteMany({ where: { assetId } });
    return {
      id: assetId,
      transferred: true,
      handover,
      // Celle que porte la pièce désormais : la nouvelle, ou une plus longue déjà signée.
      warrantyUntil:
        [warrantyUntil, warrantyOf(events)]
          .filter((date) => date !== null)
          .sort()
          .at(-1) ?? null,
    };
  }

  /** Reprise puis remise par sa maison : la garantie d'occasion. Déjà vendue à l'inscription : rien ne repart (ADR-0028). */
  private warrantyMonths(events: Event[], issuer: Issuer) {
    const told = events.map((e) => e.data as Record<string, string>);
    if (told.some((data) => data.house === 'return'))
      return issuer.resaleWarrantyMonths;
    return told[0]?.soldAt ? null : issuer.warrantyMonths;
  }
}
