import { color } from '../theme/tokens';

export type Colours = { dial?: string | null; case?: string | null };

// La vitrine prend la couleur de la pièce : celle du cadran, sinon celle du boîtier. Des teintes presque
// noires, pour que la photo reste ce qu'il y a de plus clair ; `onDeep` et `mist` y passent 4,5:1.
const WORLDS: [RegExp, string][] = [
    [/bleu|blue/i, '#0D1724'],
    [/vert|green/i, '#0D1B16'],
    [/bordeaux|rouge|burgundy|red/i, '#221013'],
    [/saumon|salmon|or rose|or jaune|pink gold|yellow gold|bronze/i, '#21160F'],
    [/brun|marron|chocolat|brown/i, '#1C120D'],
    [/gris|ardoise|argent|gr[ae]y|slate|silver/i, '#16191B'],
];

export function worldOf(specs?: Colours | null): string {
    for (const text of [specs?.dial, specs?.case]) {
        const found = text ? WORLDS.find(([words]) => words.test(text)) : undefined;
        if (found) return found[1];
    }
    return color.deep;
}
