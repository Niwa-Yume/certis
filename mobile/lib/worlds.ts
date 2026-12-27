import { theme } from '../theme/tokens';

export type Colours = { dial?: string | null; case?: string | null };

// Une pièce, une teinte : le mur, le fond gravé et l'ombre viennent de la couleur du cadran, sinon de celle du
// boîtier. Des tons moyens, que la lampe éclaire et assombrit (lib/matiere.ts) ; `onDeep` et `mist` y passent
// 4,5:1, y compris sous le carreau de fenêtre le plus clair.
const WORLDS: [RegExp, string][] = [
    [/bleu|blue/i, '#2B4263'],
    [/vert|green/i, '#2F4A3D'],
    [/bordeaux|rouge|burgundy|red/i, '#5B2A31'],
    [/saumon|salmon|or rose|or jaune|pink gold|yellow gold|bronze/i, '#6B4836'],
    [/brun|marron|chocolat|brown/i, '#5E3F2E'],
    [/gris|ardoise|argent|gr[ae]y|slate|silver/i, '#585C60'],
];
/** Sans couleur connue : la teinte de la maison. */
export const PLAIN = theme === 'neutral' ? '#43494C' : '#463730';

export function worldOf(specs?: Colours | null): string {
    for (const text of [specs?.dial, specs?.case]) {
        const found = text ? WORLDS.find(([words]) => words.test(text)) : undefined;
        if (found) return found[1];
    }
    return PLAIN;
}

/** Le guillochage du cadran, agrandi en mur : le côté d'un carreau, en part de la hauteur ; 0 sans tapisserie. */
export function tileOf(specs?: Colours | null): number {
    const dial = specs?.dial ?? '';
    if (!/tapisserie/i.test(dial)) return 0;
    return /m[ée]ga/i.test(dial) ? 0.074 : /grande/i.test(dial) ? 0.062 : 0.042;
}

/** La même teinte à l'ombre : le fond sous la matière, et tout ce qu'on voit sans WebGL. */
export function shade(hex: string, by = 0.42): string {
    return '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * by).toString(16).padStart(2, '0')).join('');
}
