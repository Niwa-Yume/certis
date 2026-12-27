import { Platform } from 'react-native';

// De la collection à la fiche, la photo de la montre glisse à sa place au lieu de disparaître (View
// Transitions). Sans support, ou si la personne réduit les animations, on navigue comme d'habitude.
const NAME = 'piece';
const LIMIT = 400; // ms : au-delà, la page suivante s'affiche telle quelle, l'écran ne reste jamais figé

type WithTransition = Document & { startViewTransition?: (update: () => Promise<void>) => unknown };

export function passTo(photo: unknown, navigate: () => void) {
    const el = photo as HTMLElement | null;
    if (Platform.OS !== 'web' || !el || !(document as WithTransition).startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return navigate();
    }
    el.style.setProperty('view-transition-name', NAME);
    (document as WithTransition).startViewTransition!(async () => {
        navigate();
        const until = Date.now() + LIMIT;
        while (Date.now() < until && !document.querySelector('[data-piece-photo]')) await new Promise((r) => setTimeout(r, 16));
        // L'écran d'avant reste monté derrière : deux éléments ne peuvent pas porter le même nom.
        el.style.removeProperty('view-transition-name');
    });
}
export const PASSAGE = NAME;
