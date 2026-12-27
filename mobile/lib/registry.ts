import { longDate } from './format';
import { tr } from './i18n';

// Vocabulaire du registre (ADR-0006), partagé par la fiche du propriétaire et le rapport public.

export type EventType = 'MINT' | 'TRANSFER' | 'SERVICE' | 'STOLEN_REPORTED' | 'RECOVERED';

export type Specs = Record<'movement' | 'case' | 'dial' | 'bracelet', string | null>;

/** Une pièce telle que l'API la montre avant toute vérification : invitation, remise, carte. */
export type Piece = {
    name: string; brand: string; model: string; reference: string; imageUrl: string | null; imageCutout: boolean;
    /** La minuterie du passeport : vingt caractères, soixante traits (ADR-0023). */
    seal: string; specs: Specs;
};

export const SPEC_LABELS: [keyof Specs, string][] = [
    ['movement', tr.spec.movement],
    ['case', tr.spec.case],
    ['dial', tr.spec.dial],
    ['bracelet', tr.spec.bracelet],
];

/**
 * Un maillon, tel que l'API le raconte. `house` : la maison a remis la pièce, ou l'a reprise. `soldAt` :
 * elle était déjà vendue à son inscription (ADR-0028). `you` : le lecteur est celui qui a reçu la pièce.
 */
export type StoryEvent = { type: EventType; at: string; note?: string; house?: 'handover' | 'return'; soldAt?: string; you?: boolean };

/** Libellé et précision d'un maillon. */
export function describeEvent({ type, note, house, soldAt, you }: StoryEvent, issuer: string) {
    if (type === 'MINT') return { label: tr.event.MINT, note: soldAt ? tr.event.soldBefore(issuer, longDate(`${soldAt}T12:00`)) : issuer };
    if (type === 'TRANSFER' && house) return { label: you ? tr.event.received : tr.event[house], note: you ? tr.event[house] : '' };
    if (type === 'TRANSFER' && you) return { label: tr.event.received, note: '' };
    return { label: tr.event[type], note: type === 'SERVICE' ? note ?? '' : '' };
}

/** Fichier de preuve pour le vérificateur indépendant (tools/verify) : téléchargement côté web. */
export function downloadJson(name: string, data: unknown) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
}
