import { Injectable } from '@nestjs/common';
import { Asset, Event, Issuer, ServiceRequest } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AssetService } from './asset.service';
import { nextServiceOf, warrantyOf } from './terms';

const DAY = 86_400_000;
// Prévenir assez tôt pour prendre rendez-vous, pas des mois à l'avance.
const SERVICE_NOTICE = 60 * DAY;
const WARRANTY_NOTICE = 90 * DAY;
// Une révision rendue reste annoncée un mois : le temps de rouvrir l'app.
const RETURNED_NOTICE = 30 * DAY;

export type HouseTerms = {
  warrantyMonths: number | null;
  resaleWarrantyMonths?: number | null;
  serviceYears: number | null;
};

/** Du plus pressant au moins pressant : l'ordre d'affichage. */
const KINDS = [
  'stolen',
  'pending',
  'workshop',
  'returned',
  'serviceDue',
  'warrantyEnds',
  'share',
  'recovery',
] as const;
export type Notice = {
  kind: (typeof KINDS)[number];
  assetId?: string;
  piece?: string;
  house?: string;
  at?: string;
  dueBack?: string | null;
};

const soon = (iso: string | null, ahead: number) =>
  iso !== null && Date.parse(iso) <= Date.now() + ahead;

type Followed = Asset & {
  issuer: Issuer;
  events: Event[];
  services: ServiceRequest[];
};

/**
 * Le lien entre une maison et ceux qui portent ses montres (ADR-0026) : ses conditions, ses montres
 * en circulation, les contacts qu'on lui a laissés, et les avis que lit chacun en ouvrant l'app.
 * Les avis se calculent à chaque lecture, depuis ce que la base sait déjà : rien à purger, rien à relancer.
 */
@Injectable()
export class HouseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly assets: AssetService,
  ) {}

  setTerms(
    issuerId: string,
    { warrantyMonths, resaleWarrantyMonths = null, serviceYears }: HouseTerms,
  ) {
    return this.prisma.issuer.update({
      where: { id: issuerId },
      data: { warrantyMonths, resaleWarrantyMonths, serviceYears },
      select: {
        warrantyMonths: true,
        resaleWarrantyMonths: true,
        serviceYears: true,
      },
    });
  }

  /**
   * Les montres de la maison, en nombres. Aucun nom, sauf ceux des propriétaires qui l'ont choisi.
   * shortcut: tout le parc est lu à chaque ouverture ; à remplacer par des agrégats au-delà de quelques milliers de pièces.
   */
  async overview(issuerId: string) {
    const issuer = await this.prisma.issuer.findUniqueOrThrow({
      where: { id: issuerId },
    });
    const pieces = await this.prisma.asset.findMany({
      where: { issuerId },
      include: {
        owner: { select: { email: true, issuerId: true } },
        events: { orderBy: { seq: 'asc' } },
      },
      orderBy: { createdAt: 'asc' },
    });
    const out = pieces.filter((p) => p.owner.issuerId !== issuerId);
    const due = (p: { events: Event[] }) =>
      soon(nextServiceOf(p.events, issuer.serviceYears), SERVICE_NOTICE);
    return {
      name: issuer.name,
      warrantyMonths: issuer.warrantyMonths,
      resaleWarrantyMonths: issuer.resaleWarrantyMonths,
      serviceYears: issuer.serviceYears,
      inStock: pieces.length - out.length,
      withOwners: out.length,
      resold: out.filter((p) => this.resold(p)).length,
      serviceDue: out.filter(due).length,
      stolen: out.filter((p) => p.status === 'STOLEN').length,
      contacts: out
        .filter((p) => p.houseContact)
        .map((p) => ({
          email: p.owner.email,
          resold: this.resold(p),
          nextService: nextServiceOf(p.events, issuer.serviceYears),
          serviceDue: due(p),
          piece: { id: p.id, name: p.name, reference: p.reference },
        })),
    };
  }

  /** Passée de main en main après sa première vente. La remise par la maison n'est pas une revente. */
  private resold({ id, issuedById, events }: Asset & { events: Event[] }) {
    const mint = events[0]?.data as { owner?: string } | undefined;
    const fromStock =
      issuedById !== null && this.assets.isActor(id, issuedById, mint?.owner);
    const moves = events.filter((e) => e.type === 'TRANSFER').length;
    return moves - (fromStock ? 1 : 0) > 0;
  }

  /** Ce que cette personne doit savoir en ouvrant l'app, du plus pressant au moins pressant. */
  async notices(userId: string): Promise<Notice[]> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    const pieces = await this.prisma.asset.findMany({
      where: {
        ownerId: userId,
        // Le stock d'une maison n'est pas une collection : ses avis sont dans sa vue d'ensemble.
        ...(user.issuerId ? { issuerId: { not: user.issuerId } } : {}),
        issuer: { trial: false },
      },
      include: {
        issuer: true,
        events: { orderBy: { seq: 'asc' } },
        services: {
          where: { ownerId: userId },
          orderBy: { requestedAt: 'desc' },
          take: 1,
        },
      },
    });
    const shares = await this.prisma.share.findMany({
      where: { ownerId: userId, expiresAt: { gt: new Date() } },
      include: { asset: true },
    });
    const pending = (await this.assets.findAll(userId)).filter(
      (p) => p.pending,
    );
    const all: Notice[] = [
      ...pieces.flatMap((p) => this.pieceNotices(p)),
      ...pending.map((p) => ({
        kind: 'pending' as const,
        assetId: p.id,
        piece: p.name,
        // Là où la pièce attend : la boutique qui l'a préparée, sinon la maison.
        house: p.by ?? p.brand,
      })),
      ...shares
        .filter((s) => s.asset.ownerId === userId)
        .map((s) => ({
          kind: 'share' as const,
          assetId: s.assetId,
          piece: s.asset.name,
          at: s.expiresAt.toISOString(),
        })),
      ...(user.recoveryHash ? [] : [{ kind: 'recovery' as const }]),
    ];
    return all.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
  }

  private pieceNotices(p: Followed): Notice[] {
    const base = { assetId: p.id, piece: p.name, house: p.issuer.name };
    const [service] = p.services;
    const next = nextServiceOf(p.events, p.issuer.serviceYears);
    const warranty = warrantyOf(p.events);
    const stolenAt = [...p.events]
      .reverse()
      .find((e) => e.type === 'STOLEN_REPORTED')?.at;
    const list: (Notice | false)[] = [
      p.status === 'STOLEN' && {
        ...base,
        kind: 'stolen',
        at: stolenAt?.toISOString(),
      },
      service?.status === 'IN_WORKSHOP' && {
        ...base,
        kind: 'workshop',
        at: service.receivedAt?.toISOString(),
        dueBack: service.dueBack?.toISOString() ?? null,
      },
      service?.status === 'RETURNED' &&
        service.returnedAt !== null &&
        Date.now() - service.returnedAt.getTime() < RETURNED_NOTICE && {
          ...base,
          kind: 'returned',
          at: service.returnedAt.toISOString(),
        },
      p.status === 'ACTIVE' &&
        (!service || service.status === 'RETURNED') &&
        soon(next, SERVICE_NOTICE) && {
          ...base,
          kind: 'serviceDue',
          at: next!,
        },
      soon(warranty, WARRANTY_NOTICE) &&
        Date.parse(warranty!) > Date.now() && {
          ...base,
          kind: 'warrantyEnds',
          at: warranty!,
        },
    ];
    return list.filter((n): n is Notice => n !== false);
  }
}
