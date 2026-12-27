import { Event } from '@prisma/client';

// Les conditions de la maison, lues dans la chaîne signée (ADR-0026).

type Link = Pick<Event, 'type' | 'data'> & { at: Date | string };

const after = (from: Date, months: number) => {
  const until = new Date(from);
  until.setUTCMonth(until.getUTCMonth() + months);
  return until.toISOString();
};

/** La fin de garantie d'une pièce remise à cette date, ou null si la maison n'en a pas fixé. */
export const warrantyFrom = (at: Date, months: number | null) =>
  months ? after(at, months) : null;

/** La garantie inscrite dans la chaîne : à l'inscription au nom d'un client, ou à la remise. */
export const warrantyOf = (events: Link[]) =>
  events
    .map((e) => (e.data as Record<string, string>).warrantyUntil)
    .find(Boolean) ?? null;

/** La prochaine révision : l'intervalle de la maison, compté depuis sa dernière intervention. */
export const nextServiceOf = (events: Link[], years: number | null) => {
  if (years === null) return null;
  const last = [...events]
    .reverse()
    .find((e) => e.type === 'SERVICE' || e.type === 'MINT');
  return last ? after(new Date(last.at), years * 12) : null;
};
