import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Asset, Issuer, Retailer } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CustodyService, type Hold, inStock } from '../custody/custody.service';
import { decodeJws, sha256, signJws } from '../crypto/crypto.service';
import { IssuerService } from '../issuer/issuer.service';
import { NonceService } from '../nonce/nonce.service';
import { PassportPayload, RegistryService } from '../registry/registry.service';
import { CreateAssetDto } from './dto/create-asset.dto';
import { pieceNotFound } from '../common/errors';
import { CATALOG, DEMO_HOUSE, DEMO_LINKS } from '../catalog/catalog';
import { nextServiceOf, tell, warrantyFrom, warrantyOf } from './terms';
import { TRIAL_ACCOUNT, TRIAL_ISSUER, TRIAL_PIECE } from './trial';

// Le contrôle du numéro de série suit une vérification réussie, et reste borné (ADR-0005).
const SERIAL_CHECKS = 5;
const SERIAL_WINDOW_MS = 10 * 60_000;

/** Pour le seed : une date d'inscription passée et une photo détourée, hors de l'API. */
const INVITATION_DAYS = 7;

const invitationNotFound = () =>
  new NotFoundException(
    'Cette invitation est introuvable : vérifiez le lien, ou demandez-en une nouvelle à la maison.',
  );
const invitationExpired = () =>
  new GoneException(
    'Cette invitation a expiré : elle ne vaut que sept jours. Demandez-en une nouvelle à la maison.',
  );

/** « claire.vasseur@exemple.ch » → « c•••@exemple.ch » : le client se reconnaît, un tiers non. */
export const maskEmail = (email: string) => {
  const [name, domain] = email.split('@');
  return `${name[0]}•••@${domain}`;
};

/**
 * La minuterie du passeport : les 120 premiers bits de son empreinte, soit 60 traits à quatre longueurs.
 * La même figure s'affiche chez le vendeur et chez l'acheteur (ADR-0023). Elle se recalcule depuis le
 * fichier de preuve ; elle ne dit rien d'autre du passeport.
 */
export const sealOf = (passport: string) => sha256(passport).slice(0, 20);

/** Le détaillant à qui une pièce en stock est confiée. Une fois remise, ce n'est plus une question de lieu. */
const entrustedTo = (
  asset: Asset & {
    owner: { issuerId: string | null };
    retailer: Retailer | null;
  },
) =>
  inStock(asset) && asset.retailer
    ? { id: asset.retailer.id, name: asset.retailer.name }
    : null;

type MintOptions = { at?: Date; imageCutout?: boolean; imageUrl?: string };

@Injectable()
export class AssetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly nonce: NonceService,
    private readonly issuers: IssuerService,
    private readonly registry: RegistryService,
    private readonly custody: CustodyService,
  ) {}

  /**
   * Inscription par l'émetteur (ADR-0003) : il signe le passeport avec sa clé, et le premier maillon
   * de la chaîne est écrit dans la même transaction. Le numéro de série n'est jamais stocké.
   */
  async mint(
    dto: CreateAssetDto,
    issuerUserId: string,
    issuerId: string,
    {
      at = new Date(),
      imageCutout = dto.imageCutout ?? false,
      imageUrl = dto.imageUrl,
    }: MintOptions = {},
  ) {
    let ownerId = issuerUserId;
    if (dto.ownerEmail) {
      const owner = await this.prisma.user.findUnique({
        where: { email: dto.ownerEmail },
      });
      if (!owner) {
        throw new NotFoundException(
          'Aucun compte Certis n’utilise l’e-mail du premier propriétaire : vérifiez-le, ou laissez-le vide pour garder la pièce en stock.',
        );
      }
      ownerId = owner.id;
    }

    const issuer = await this.prisma.issuer.findUniqueOrThrow({
      where: { id: issuerId },
    });
    const { soldAt } = dto;
    this.checkSale(dto);
    // Déjà vendue : la garantie est celle que la maison recopie, jamais ses conditions d'aujourd'hui (ADR-0028).
    // Vendue dès l'inscription : elle part de là (ADR-0026).
    const warrantyUntil = soldAt
      ? dto.warrantyUntil && new Date(dto.warrantyUntil).toISOString()
      : dto.ownerEmail && warrantyFrom(at, issuer.warrantyMonths);
    const id = randomUUID();
    const serialHash = this.issuers.serialHash(issuerId, dto.serial);
    const payload: PassportPayload = {
      v: 2,
      type: 'CertisPassport',
      issuer: { id: issuer.id, name: issuer.name },
      validFrom: at.toISOString(),
      credentialSubject: {
        id,
        brand: dto.brand,
        model: dto.model,
        name: dto.name,
        reference: dto.reference,
        specs: {
          movement: dto.movement ?? null,
          case: dto.case ?? null,
          dial: dto.dial ?? null,
          bracelet: dto.bracelet ?? null,
        },
        serialHash,
        image: imageUrl ?? null,
      },
    };
    const { kid, key } = await this.issuers.signingKey(issuerId);
    const passport = signJws(payload, key, kid, 'certis-passport+jws');

    return this.prisma.$transaction(async (tx) => {
      const asset = await tx.asset.create({
        data: {
          id,
          name: dto.name,
          brand: dto.brand,
          model: dto.model,
          reference: dto.reference,
          caliber: dto.movement,
          caseDescription: dto.case,
          dial: dto.dial,
          bracelet: dto.bracelet,
          status: 'ACTIVE',
          ownerId,
          issuerId,
          issuedById: issuerUserId,
          passport,
          serialHash,
          imageUrl,
          imageCutout,
        },
      });
      await this.registry.append(
        tx,
        asset,
        'MINT',
        {
          issuer: issuerId,
          passport: sha256(passport),
          owner: this.registry.actorRef(id, ownerId),
          ...(soldAt ? { soldAt } : {}),
          ...(warrantyUntil ? { warrantyUntil } : {}),
        },
        at,
      );
      return this.summary({ ...asset, issuer });
    });
  }

  /** Création en cours du compte d'essai : des inscriptions simultanées l'attendent au lieu de la refaire. */
  /** Les dates d'une pièce déjà vendue : la vente est passée, et la garantie finit après elle. */
  private checkSale({ soldAt, warrantyUntil }: CreateAssetDto) {
    if (warrantyUntil && !soldAt) {
      throw new BadRequestException(
        'Une fin de garantie demande la date de la première vente : ajoutez-la, ou laissez les deux champs vides. La garantie partira alors de la remise.',
      );
    }
    if (soldAt && Date.parse(soldAt) > Date.now()) {
      throw new BadRequestException(
        'La date de première vente est dans le futur : corrigez-la, ou laissez-la vide si la pièce n’a pas encore été vendue.',
      );
    }
    if (soldAt && warrantyUntil && warrantyUntil <= soldAt) {
      throw new BadRequestException(
        'La fin de garantie précède la première vente : vérifiez les deux dates sur la carte de garantie.',
      );
    }
  }

  private creatingTrialAccount?: Promise<{ id: string; issuerId: string }>;

  /** Le compte système et l'émetteur des pièces d'essai, créés au premier besoin (ADR-0012). */
  private async trialAccount() {
    const found = await this.prisma.user.findUnique({
      where: { email: TRIAL_ACCOUNT },
    });
    if (found?.issuerId) return { id: found.id, issuerId: found.issuerId };
    this.creatingTrialAccount ??= this.createTrialAccount().finally(() => {
      this.creatingTrialAccount = undefined;
    });
    return this.creatingTrialAccount;
  }

  private async createTrialAccount() {
    const issuer = await this.issuers.create(TRIAL_ISSUER, true);
    const user = await this.prisma.user.create({
      data: {
        email: TRIAL_ACCOUNT,
        // Un mot de passe que personne ne connaît : on ne se connecte pas à ce compte.
        passwordHash: await bcrypt.hash(randomBytes(32).toString('hex'), 10),
        role: 'ISSUER',
        issuerId: issuer.id,
      },
    });
    return { id: user.id, issuerId: issuer.id };
  }

  /** La pièce d'essai d'un nouveau compte : pour tout essayer sans attendre qu'une maison inscrive une montre. */
  async giveTrialPiece(email: string) {
    const account = await this.trialAccount();
    return this.mint(
      { ...TRIAL_PIECE, ownerEmail: email },
      account.id,
      account.issuerId,
    );
  }

  /**
   * Avant l'effacement d'un compte qui ne détient que des pièces d'essai : elles reviennent à Certis,
   * par une cession inscrite dans leur chaîne. S'il détient une vraie pièce, rien ne bouge, et
   * l'effacement sera refusé (S-01).
   */
  async reclaimTrialPieces(userId: string) {
    const owned = await this.prisma.asset.findMany({
      where: { ownerId: userId },
      include: { issuer: true },
    });
    if (owned.length === 0 || owned.some((asset) => !asset.issuer.trial)) {
      return;
    }
    const account = await this.trialAccount();
    for (const asset of owned) {
      await this.prisma.$transaction(async (tx) => {
        await this.registry.append(tx, asset, 'TRANSFER', {
          from: this.registry.actorRef(asset.id, userId),
          to: this.registry.actorRef(asset.id, account.id),
        });
        await tx.asset.update({
          where: { id: asset.id },
          data: { ownerId: account.id },
        });
      });
    }
  }

  async findAll(ownerId: string) {
    const { issuerId } = await this.prisma.user.findUniqueOrThrow({
      where: { id: ownerId },
    });
    const assets = await this.prisma.asset.findMany({
      // Le stock est celui de la maison, pas du compte qui a inscrit la pièce (ADR-0029).
      where: issuerId
        ? { OR: [{ ownerId }, { issuerId, owner: { issuerId } }] }
        : { ownerId },
      include: { issuer: true, owner: true, retailer: true },
      orderBy: { createdAt: 'asc' },
    });
    const pending = await this.pendingFor(ownerId);
    return [
      ...pending.map(({ asset, by }) => ({
        ...this.summary(asset),
        pending: true,
        hold: null,
        by,
        retailer: null,
      })),
      ...assets.map((asset) => ({
        ...this.summary(asset),
        pending: false,
        hold: asset.issuerId === issuerId ? 'house' : 'owner',
        by: null,
        // Où est la pièce : la maison seule le lit, et seulement tant qu'elle est en stock.
        retailer: asset.issuerId === issuerId ? entrustedTo(asset) : null,
      })),
    ];
  }

  /**
   * Les pièces qu'une maison a promises à ce compte, encore à la maison. Seulement celles dont il a
   * présenté le jeton : l'e-mail seul ne suffit pas, l'inscription n'est pas vérifiée (ADR-0019).
   * `by` : la boutique où elle l'attend, si c'est un détaillant qui l'a invité.
   */
  private async pendingFor(userId: string) {
    const invitations = await this.prisma.invitation.findMany({
      where: { acceptedUserId: userId },
      include: {
        asset: { include: { issuer: true, owner: true, retailer: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return invitations
      .filter((i) => inStock(i.asset) && i.asset.status === 'ACTIVE')
      .map((i) => ({ asset: i.asset, by: this.shop(i.asset, i.createdById) }));
  }

  /**
   * Montre en main, sa fiche par son numéro gravé : dix montres d'une même référence ne se distinguent que par lui,
   * et une remise faite sur la mauvaise fiche ne se reprend pas (ADR-0029). Seulement parmi les pièces en stock que
   * ce compte tient. Plusieurs réponses si la maison numérote par référence.
   */
  async findBySerial(serial: string, userId: string) {
    const { issuerId, retailers } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { retailers: { where: { revokedAt: null } } },
    });
    const houses = issuerId ? [issuerId] : retailers.map((r) => r.issuerId);
    const pieces = await this.prisma.asset.findMany({
      where: {
        OR: houses.map((house) => ({
          issuerId: house,
          owner: { issuerId: house },
          serialHash: this.issuers.serialHash(house, serial),
        })),
        ...(issuerId ? {} : { retailerId: { in: retailers.map((r) => r.id) } }),
      },
      orderBy: { createdAt: 'asc' },
    });
    if (!pieces.length) {
      throw new NotFoundException(
        'Aucune pièce que vous avez en stock ne porte ce numéro : relisez-le sur le boîtier. Une pièce déjà remise ou reprise n’y est plus.',
      );
    }
    return pieces.map(({ id, name, reference }) => ({ id, name, reference }));
  }

  /** Vue du propriétaire : la pièce, son émetteur et sa provenance, où il se reconnaît. */
  async findOne(id: string, userId: string) {
    const waiting = (await this.pendingFor(userId)).find(
      (p) => p.asset.id === id,
    );
    const { asset: held, hold } = await this.custody.read(id, userId);
    const asset = waiting?.asset ?? (hold && held);
    if (!asset) throw pieceNotFound();
    const [issuer, events, issuedBy] = await Promise.all([
      this.prisma.issuer.findUniqueOrThrow({ where: { id: asset.issuerId } }),
      this.prisma.event.findMany({
        where: { assetId: id },
        orderBy: { seq: 'asc' },
      }),
      this.face(asset.issuedById),
    ]);
    const me = this.registry.actorRef(id, userId);
    return {
      ...this.summary({ ...asset, issuer }),
      issuer: { id: issuer.id, name: issuer.name },
      issuedBy,
      pending: Boolean(waiting),
      by: waiting?.by ?? null,
      hold: waiting ? null : hold,
      // Le détaillant à qui la pièce est confiée : la maison seule le lit.
      retailer: !waiting && hold === 'house' && held ? entrustedTo(held) : null,
      warrantyUntil: warrantyOf(events),
      nextService: nextServiceOf(events, issuer.serviceYears),
      serviceYears: issuer.serviceYears,
      // Le contact laissé à la maison : un choix du propriétaire, qu'il relit ici.
      houseContact: waiting ? false : asset.houseContact,
      // La dernière demande de révision, et les partages en cours : au propriétaire seulement.
      service: waiting
        ? null
        : await this.prisma.serviceRequest.findFirst({
            where: { assetId: id, ownerId: userId },
            orderBy: { requestedAt: 'desc' },
            select: {
              status: true,
              requestedAt: true,
              receivedAt: true,
              dueBack: true,
              returnedAt: true,
            },
          }),
      shares:
        waiting || hold === 'retailer'
          ? []
          : await this.prisma.share.findMany({
              where: {
                assetId: id,
                ownerId: asset.ownerId,
                expiresAt: { gt: new Date() },
              },
              select: { id: true, history: true, expiresAt: true },
              orderBy: { createdAt: 'desc' },
            }),
      // La carte de la pièce : à son détenteur seulement (maison ou propriétaire), pas au client qui attend.
      cardId: waiting ? null : asset.cardId,
      ...this.house(asset.reference, issuer.name),
      provenance: events.map((e) => ({
        seq: e.seq,
        ...tell(e),
        you: (e.data as Record<string, string>).to === me,
      })),
    };
  }

  /** Passeport et chaîne complète : l'entrée du vérificateur indépendant (tools/verify). */
  async history(id: string, userId: string) {
    return this.registry.export(
      await this.held(id, userId, ['owner', 'house']),
    );
  }

  async verify(id: string, userId: string) {
    const { problem } = await this.registry.verify(
      await this.held(id, userId, ['owner', 'house', 'retailer']),
    );
    return problem ? { valid: false, problem } : { valid: true };
  }

  issueVerification(id: string, ownerId: string) {
    return this.nonce.issue(id, ownerId, 'VERIFY');
  }

  /** Déclaration de vol ou de restitution, par le propriétaire en titre uniquement (ADR-0006). */
  async report(
    id: string,
    userId: string,
    type: 'STOLEN_REPORTED' | 'RECOVERED',
  ) {
    const stolen = type === 'STOLEN_REPORTED';
    return this.prisma.$transaction(async (tx) => {
      const { asset, hold } = await this.custody.read(id, userId, tx);
      if (!asset || !hold || hold === 'retailer') throw pieceNotFound();
      if ((asset.status === 'STOLEN') === stolen) {
        throw new ConflictException(
          stolen
            ? 'Cette montre est déjà déclarée volée : l’alerte est en place, rien d’autre à faire.'
            : 'Cette montre n’est pas déclarée volée : il n’y a pas d’alerte à lever.',
        );
      }
      await this.registry.append(tx, asset, type, {
        by: this.registry.actorRef(id, userId),
      });
      const updated = await tx.asset.update({
        where: { id },
        data: { status: stolen ? 'STOLEN' : 'ACTIVE' },
      });
      return { status: updated.status };
    });
  }

  /** Révision enregistrée et signée par l'émetteur de la pièce, et par lui seul. */
  async recordService(id: string, issuerId: string, note: string) {
    const asset = await this.prisma.asset.findUnique({ where: { id } });
    if (!asset) {
      throw new NotFoundException(
        'Cette pièce est introuvable : vérifiez son lien ou son numéro de registre.',
      );
    }
    if (asset.issuerId !== issuerId) {
      throw new ForbiddenException(
        'Seul l’émetteur de cette pièce peut y enregistrer une révision : elle a été inscrite par une autre maison.',
      );
    }
    await this.prisma.$transaction((tx) =>
      this.registry.append(tx, asset, 'SERVICE', { issuer: issuerId, note }),
    );
    return { recorded: true };
  }

  /**
   * Vérification publique : consomme le QR, puis recalcule passeport, chaîne et cohérence.
   * Ce que voit l'acheteur vient du passeport signé, jamais des colonnes de la base.
   * Aucune identité : la chaîne ne porte que des pseudonymes (ADR-0006).
   */
  async authenticate(id: string, nonceValue: string) {
    await this.nonce.consume(nonceValue, id, 'VERIFY');
    const asset = await this.prisma.asset.findUniqueOrThrow({
      where: { id },
      include: { issuer: true },
    });
    return this.publicView(asset, true);
  }

  /**
   * Ce que voit un tiers : par le QR présenté en personne, ou par un partage du propriétaire.
   * Sans `history`, seulement l'état du passeport : ni chaîne, ni fichier de preuve (ADR-0018).
   */
  async publicView(asset: Asset & { issuer: Issuer }, history: boolean) {
    const verifiedAt = new Date().toISOString();
    const result = await this.registry.verify(asset);
    if (result.problem) {
      return { valid: false, problem: result.problem, verifiedAt };
    }
    const stolenAt = result.stolen
      ? [...result.events].reverse().find((e) => e.type === 'STOLEN_REPORTED')
          ?.at
      : undefined;
    return {
      valid: true,
      verifiedAt,
      status: result.stolen ? 'STOLEN' : 'ACTIVE',
      stolenAt,
      // Pièce d'essai (ADR-0012) : l'interface le dit avant tout le reste.
      trial: asset.issuer.trial,
      // Le visage de la maison : hors du passeport signé, affiché à côté (principe « un visage »).
      issuedBy: await this.face(asset.issuedById),
      passport: result.payload,
      // Indication d'affichage (photo détourée), hors du passeport signé.
      imageCutout: asset.imageCutout,
      seal: sealOf(asset.passport),
      ...(history
        ? {
            warrantyUntil: warrantyOf(result.events),
            provenance: result.events.map(tell),
            proof: {
              passport: asset.passport,
              events: result.events,
              anchors: result.anchors,
              keys: '/.well-known/certis-keys',
            },
          }
        : {}),
    };
  }

  /**
   * L'acheteur compare le numéro gravé sur la pièce à l'empreinte du passeport.
   * Seulement après une vérification réussie avec ce QR, 5 fois au plus en 10 minutes :
   * deviner un numéro exige la coopération répétée du propriétaire (ADR-0005).
   */
  async checkSerial(id: string, nonceValue: string, serial: string) {
    const nonce = await this.prisma.authNonce.findUnique({
      where: { nonceValue },
    });
    const fresh =
      nonce?.usedAt && Date.now() - nonce.usedAt.getTime() < SERIAL_WINDOW_MS;
    if (
      !nonce ||
      nonce.assetId !== id ||
      nonce.purpose !== 'VERIFY' ||
      !fresh
    ) {
      throw new ForbiddenException(
        'Vérifiez d’abord la pièce avec le QR du vendeur : le contrôle du numéro de série n’est ouvert que dans les 10 minutes qui suivent.',
      );
    }
    const { count } = await this.prisma.authNonce.updateMany({
      where: { id: nonce.id, serialChecks: { lt: SERIAL_CHECKS } },
      data: { serialChecks: { increment: 1 } },
    });
    if (count !== 1) {
      throw new HttpException(
        'Nombre de contrôles atteint pour ce QR : demandez-en un nouveau au vendeur.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const asset = await this.prisma.asset.findUniqueOrThrow({ where: { id } });
    const expected = Buffer.from(
      decodeJws<PassportPayload>(asset.passport)?.payload.credentialSubject
        .serialHash ?? '',
    );
    const actual = Buffer.from(this.issuers.serialHash(asset.issuerId, serial));
    return {
      match:
        expected.length === actual.length && timingSafeEqual(expected, actual),
    };
  }

  /** Ce pseudonyme désigne-t-il ce compte, sur cette pièce ? */
  isActor(id: string, userId: string, ref: string | undefined) {
    return ref === this.registry.actorRef(id, userId);
  }

  /** Le propriétaire laisse son contact à la maison, ou le reprend. Pour cette pièce seulement (ADR-0026). */
  async setContact(id: string, ownerId: string, allowed: boolean) {
    await this.held(id, ownerId, ['owner']);
    await this.prisma.asset.update({
      where: { id },
      data: { houseContact: allowed },
    });
    return { houseContact: allowed };
  }

  /**
   * La maison, ou son détaillant, invite le client d'une pièce en stock (ADR-0017, ADR-0029). Le jeton n'est rendu qu'ici :
   * seule son empreinte est gardée. Une nouvelle invitation remplace la précédente.
   */
  async invite(assetId: string, userId: string, email: string) {
    const { role, retailers } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { retailers: { where: { revokedAt: null } } },
    });
    // Le compte d'abord, sans rien dire de la pièce : ce refus ne confirme pas qu'elle existe.
    if (role !== 'ISSUER' && !retailers.length) {
      throw new ForbiddenException(
        'Seuls la maison et ses détaillants peuvent inviter un client : pour vendre votre montre, créez un QR de cession.',
      );
    }
    const asset = await this.held(assetId, userId, ['house', 'retailer']);
    if (asset.status !== 'ACTIVE') throw pieceNotFound();
    const token = randomBytes(32).toString('base64url');
    const cardId = asset.cardId ?? randomBytes(16).toString('base64url');
    const expiresAt = new Date(Date.now() + INVITATION_DAYS * 86_400_000);
    await this.prisma.$transaction([
      this.prisma.invitation.deleteMany({ where: { assetId } }),
      this.prisma.asset.update({ where: { id: assetId }, data: { cardId } }),
      this.prisma.invitation.create({
        data: {
          tokenHash: sha256(token),
          assetId,
          email,
          createdById: userId,
          expiresAt,
        },
      }),
    ]);
    return { token, expiresAt: expiresAt.toISOString(), cardId };
  }

  /** Ce que voit le client qui ouvre son invitation : la pièce, la maison, son e-mail masqué. */
  async invitation(token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: sha256(token) },
      include: {
        asset: { include: { issuer: true, owner: true, retailer: true } },
      },
    });
    if (!invitation) throw invitationNotFound();
    if (invitation.expiresAt < new Date()) throw invitationExpired();
    const { asset } = invitation;
    return {
      id: invitation.id,
      email: invitation.email,
      acceptedUserId: invitation.acceptedUserId,
      view: {
        email: maskEmail(invitation.email),
        house: asset.issuer.name,
        issuedBy: await this.face(asset.issuedById),
        by: this.shop(asset, invitation.createdById),
        piece: this.piece(asset),
        expiresAt: invitation.expiresAt.toISOString(),
      },
    };
  }

  /** La carte remise avec la pièce : au public, seulement l'état du passeport (principe 6). */
  async card(cardId: string) {
    const asset = await this.prisma.asset.findUnique({
      where: { cardId },
      include: { issuer: true, owner: true },
    });
    if (!asset) throw pieceNotFound();
    const piece = this.piece(asset);
    const base = { house: asset.issuer.name, piece };
    // Encore dans le stock de la maison : la carte s'active à la remise.
    if (inStock(asset)) return { ...base, state: 'pending' };
    const result = await this.registry.verify(asset);
    if (result.problem) return { ...base, state: 'unconfirmed' };
    if (!result.stolen) return { ...base, state: 'verified' };
    const report = await this.prisma.event.findFirst({
      where: { assetId: asset.id, type: 'STOLEN_REPORTED' },
      orderBy: { seq: 'desc' },
    });
    return { ...base, state: 'stolen', stolenAt: report?.at.toISOString() };
  }

  /**
   * Ce que voit celui à qui on tend un QR de cession, avant d'accepter : la pièce, sa maison, et si
   * c'est la maison qui la remet. Ne consomme pas le QR. Aucune identité : ni le vendeur, ni le
   * destinataire ; seulement si l'offre est réservée à un compte (ADR-0023).
   */
  async offerPreview(id: string, nonceValue: string) {
    const offer = await this.nonce.peek(nonceValue, id, 'TRANSFER');
    const asset = await this.prisma.asset.findUniqueOrThrow({
      where: { id },
      include: { issuer: true, owner: true, retailer: true },
    });
    return {
      house: asset.issuer.name,
      by: this.shop(asset, offer.issuedById),
      issuedBy: await this.face(asset.issuedById),
      handover: inStock(asset),
      reserved: Boolean(offer.recipientId),
      expiresAt: offer.expiresAt.toISOString(),
      piece: this.piece(asset),
    };
  }

  /**
   * Lie l'invitation au compte qui présente son jeton (ADR-0019). Le compte doit porter l'e-mail invité,
   * et une invitation déjà liée à un autre compte ne change plus de main.
   */
  async bindInvitation(token: string, user: { id: string; email: string }) {
    const { id, email, acceptedUserId } = await this.invitation(token);
    if (email !== user.email) {
      throw new ForbiddenException(
        'Cette invitation est adressée à une autre adresse : connectez-vous avec le compte de l’e-mail invité.',
      );
    }
    if (acceptedUserId && acceptedUserId !== user.id) {
      throw new ConflictException(
        'Cette invitation a déjà été acceptée : demandez-en une nouvelle à la maison.',
      );
    }
    await this.prisma.invitation.update({
      where: { id },
      data: { acceptedUserId: user.id },
    });
    return { linked: true };
  }

  /** Droit à l'effacement : les invitations que ce compte a acceptées disparaissent avec lui. */
  async forgetInvitations(userId: string) {
    await this.prisma.invitation.deleteMany({
      where: { acceptedUserId: userId },
    });
  }

  /** Le visage de la personne qui a inscrit la pièce, si la maison l'a renseigné (hors passeport). */
  private async face(userId: string | null) {
    if (!userId) return null;
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    return user?.displayName
      ? { name: user.displayName, title: user.title, photoUrl: user.photoUrl }
      : null;
  }

  /** Ce que la maison raconte : l'histoire de la référence, et ses liens (catalogue de démo). */
  private house(reference: string, issuerName: string) {
    const entry = CATALOG.find((e) => e.reference === reference);
    return {
      story: entry?.story ?? null,
      links: issuerName === DEMO_HOUSE ? DEMO_LINKS : [],
    };
  }

  /** La boutique qui tend la pièce au client, si ce n'est pas la maison elle-même. */
  private shop(
    asset: Asset & {
      owner: { issuerId: string | null };
      retailer: Retailer | null;
    },
    userId: string,
  ) {
    return inStock(asset) && asset.retailer?.userId === userId
      ? asset.retailer.name
      : null;
  }

  /**
   * La pièce, si ce compte la tient à l'un de ces titres. 404 plutôt que 403, pour ne pas confirmer
   * l'existence d'une montre d'autrui (AUDIT S8).
   */
  async held(id: string, userId: string, holds: Hold[]) {
    const { asset, hold } = await this.custody.read(id, userId);
    if (!asset || !hold || !holds.includes(hold)) throw pieceNotFound();
    return asset;
  }

  summary(asset: Asset & { issuer: Issuer }) {
    return {
      id: asset.id,
      trial: asset.issuer.trial,
      status: asset.status,
      createdAt: asset.createdAt,
      ...this.piece(asset),
    };
  }

  /** La pièce telle qu'on la montre : ce qu'elle est, sa photo, sa minuterie. Rien de son propriétaire. */
  private piece(asset: Asset) {
    return {
      name: asset.name,
      brand: asset.brand,
      model: asset.model,
      reference: asset.reference,
      imageUrl: asset.imageUrl,
      imageCutout: asset.imageCutout,
      seal: sealOf(asset.passport),
      specs: {
        movement: asset.caliber,
        case: asset.caseDescription,
        dial: asset.dial,
        bracelet: asset.bracelet,
      },
    };
  }
}
