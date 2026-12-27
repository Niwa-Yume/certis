import { Easing, Platform } from 'react-native';

// Identité « Le revers » (docs/adr/0023-le-revers.md). L'interface est en acier et en encre : la couleur
// vient de la montre, par sa photo et par la teinte de sa vitrine (lib/worlds.ts). Le vert ne dit que
// « vérifié », le rouge que « déclarée volée » ou « refusé ». `lume` est ce vert, dans la nuit : seulement
// sur une surface sombre, et seulement pour ce qui est signé.
// Chaque jeu existe de jour et de nuit, avec la même hiérarchie ; tous les couples texte/fond passent 4,5:1.
const neutralLight = {
    paper: '#E9ECEB', // fond de page : acier clair
    card: '#F6F8F7', // surface posée sur le fond
    hover: '#DDE2E0',
    hairline: '#C5CCC9',
    ink: '#121516', // texte, et bouton principal
    inkHover: '#2D3335',
    slate: '#4F5755', // texte secondaire
    deep: '#101213', // vitrine
    onDeep: '#ECEFEE', // texte sur `deep`
    mist: '#A7AEAC', // texte secondaire sur `deep`
    groove: '#3A4043', // trait gravé sur `deep`
    lume: '#8FE3D3',
    alarm: '#FF8F8F', // le rouge, sur `deep`
    verified: '#0B5E50',
    refused: '#A3172A',
    verifiedFill: '#0B5E50', // aplats : une alerte reste rouge de nuit, jamais rose
    refusedFill: '#A3172A',
    onSignal: '#FFFFFF', // texte sur un aplat
};
type Palette = typeof neutralLight;

const neutralDark: Palette = {
    paper: '#0E1011',
    card: '#17191B',
    hover: '#212527',
    hairline: '#2F3436',
    ink: '#E8ECEA',
    inkHover: '#FFFFFF',
    slate: '#9CA4A1',
    deep: '#000000', // de nuit, la vitrine s'enfonce au lieu de s'éclaircir
    onDeep: '#ECEFEE',
    mist: '#A7AEAC',
    groove: '#34393B',
    lume: '#8FE3D3',
    alarm: '#FF8F8F',
    verified: '#8FE3D3',
    refused: '#FF8F8F',
    verifiedFill: '#0B5E50',
    refusedFill: '#A3172A',
    onSignal: '#FFFFFF',
};

// Aux couleurs d'une maison : seule la vitrine change, les composants non. Ici, la céramique brune de la démo.
const palettes = {
    neutral: { light: neutralLight, dark: neutralDark },
    house: {
        light: { ...neutralLight, deep: '#15100E' },
        dark: { ...neutralDark, deep: '#080605' },
    },
};

/** Version aux couleurs d'une maison (défaut) ou version neutre Certis, choisie au build. */
export const theme = process.env.EXPO_PUBLIC_THEME === 'neutral' ? 'neutral' : 'house';
export const palette = palettes[theme];

// Web : des variables CSS, pour que le thème sombre suive le système sans re-rendu.
// shortcut: le natif reste en clair ; à brancher sur useColorScheme si une app native est publiée.
export const color: Palette =
    Platform.OS === 'web'
        ? (Object.fromEntries(Object.keys(neutralLight).map((k) => [k, `var(--${k})`])) as Palette)
        : palette.light;

const vars = (p: Palette) => Object.entries(p).map(([k, v]) => `--${k}:${v};`).join('');
export const cssVariables = `:root{color-scheme:light dark;${vars(palette.light)}}@media (prefers-color-scheme:dark){:root{${vars(palette.dark)}}}@media print{:root{${vars(palette.light)}}}`;

// Une famille, Archivo (SIL OFL), en deux largeurs. La large vient de la gravure au pantographe des fonds
// de boîte : titres, noms de pièces, passeport. La normale sert à lire et à agir.
// Empreintes, clés et liens : la chasse fixe du système, pour comparer caractère par caractère.
export const font = {
    large: 'ArchivoLarge_400',
    body: 'Archivo_400',
    medium: 'Archivo_500',
    semi: 'Archivo_600',
    code: Platform.select({ web: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', ios: 'Menlo', default: 'monospace' }),
};

// Au plus quatre tailles par écran, parmi celles-ci.
export const typeScale = { display: 42, title: 28, section: 20, body: 16, caption: 14 };

// Grille de 8 px ; marges de 24 px sur mobile, 64 px sur ordinateur.
export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 40, xxl: 64, xxxl: 112 };

export const breakpoint = { medium: 600, wide: 1024 };
export const maxContent = 1240;

export const motion = {
    fast: 160, // réponse à un geste
    slow: 320, // entrée d'un contenu
    turn: 900, // retourner la montre
    draw: 1000, // tracer la minuterie
    ease: Easing.out(Easing.cubic),
    // Le pilote natif n'existe pas sur web : Animated y retombe sur JS, sans avertissement.
    native: Platform.OS !== 'web',
};
