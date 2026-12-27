import { Event } from '@prisma/client';

// Les conditions de la maison, lues dans la chaîne signée (ADR-0026, ADR-0028).

type Link = Pick<Event, 'type' | 'data'> & { at: Date | string };

const after = (from: Date, months: number) => {
  const until = new Date(from);
  until.setUTCMonth(until.getUTCMonth() + months);
  return until.toISOString();
};

const told = (e: Link) => e.data as Record<string, string | undefined>;

/** La fin de garantie d'une pièce remise à cette date, ou null si la maison n'en a pas fixé. */
export const warrantyFrom = (at: Date, months: number | null) =>
  months ? after(at, months) : null;

/**
 * La garantie inscrite dans la chaîne. Une pièce rachetée puis revendue par sa maison peut en porter
 * plusieurs : la plus longue vaut, parce qu'une promesse signée ne se raccourcit pas (ADR-0028).
 */
export const warrantyOf = (events: Link[]) =>
  events
    .flatMap((e) => told(e).warrantyUntil ?? [])
    .sort()
    .at(-1) ?? null;

/**
 * La prochaine révision : l'intervalle de la maison, compté depuis sa dernière intervention, ou depuis
 * la première vente d'une pièce inscrite des années après.
 */
export const nextServiceOf = (events: Link[], years: number | null) => {
  if (years === null) return null;
  const last = [...events]
    .reverse()
    .find((e) => e.type === 'SERVICE' || e.type === 'MINT');
  return last
    ? after(new Date(told(last).soldAt ?? last.at), years * 12)
    : null;
};

/** Ce qu'un maillon raconte à un lecteur : ni compte, ni empreinte. */
export const tell = (e: Link) => {
  const { note, house, soldAt } = told(e);
  return {
    type: e.type,
    at: e.at,
    ...(e.type === 'SERVICE' ? { note } : {}),
    // La maison remet la pièce, ou la reprend. Sans ce mot : une cession entre propriétaires.
    ...(e.type === 'TRANSFER' && house ? { house } : {}),
    ...(e.type === 'MINT' && soldAt ? { soldAt } : {}),
  };
};
