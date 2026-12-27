import { color, cssVariables, motion } from './tokens';

// Feuille globale du web. Les composants y posent leurs mouvements par attribut (`data-…`, voir `data()` dans
// components/ui.tsx) : tout ce qui bouge est ici, et s'arrête d'un coup sous prefers-reduced-motion.
/** Le satiné de l'acier : des traits horizontaux presque invisibles, tirés au hasard, en une tuile. */
export function satin(): string {
    const w = 420, h = 180;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 'none';
    for (let i = 0; i < 1100; i++) {
        const long = 30 + Math.random() * 170, x = Math.random() * w, y = Math.floor(Math.random() * h);
        ctx.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${0.02 + Math.random() * 0.05})` : `rgba(18,21,22,${0.003 + Math.random() * 0.008})`;
        // La tuile se raccorde à droite.
        ctx.fillRect(x, y, long, 1);
        if (x + long > w) ctx.fillRect(x - w, y, long, 1);
    }
    return `url(${canvas.toDataURL('image/png')})`;
}

export const webCss = `
    ${cssVariables}
    :root { --steel: linear-gradient(118deg, rgba(255,255,255,.5), rgba(255,255,255,0) 42%, rgba(18,21,22,.05)), var(--satin, none); }
    @media (prefers-color-scheme: dark) { :root { --steel: linear-gradient(118deg, rgba(255,255,255,.055), rgba(255,255,255,0) 46%, rgba(0,0,0,.3)); } }
    @media print { :root { --steel: none; } }
    body { background-color: ${color.paper}; font-variant-numeric: tabular-nums; -webkit-print-color-adjust: exact; print-color-adjust: exact; }

    /* Focus : anneau double (encre puis fond), visible sur le papier comme dans la vitrine. */
    :focus { outline: none; }
    :focus-visible { outline: 2px solid ${color.ink}; outline-offset: 2px; box-shadow: 0 0 0 2px ${color.paper}; }
    [data-dark] :focus-visible { outline-color: ${color.onDeep}; box-shadow: 0 0 0 2px ${color.deep}; }

    /* La minuterie se trace dans le sens des aiguilles. */
    @property --sweep { syntax: '<angle>'; inherits: false; initial-value: 360deg; }
    @keyframes ring-draw { from { --sweep: 0deg; } to { --sweep: 360deg; } }
    [data-ring=draw] {
        -webkit-mask-image: conic-gradient(#000 var(--sweep), transparent calc(var(--sweep) + 1deg));
        mask-image: conic-gradient(#000 var(--sweep), transparent calc(var(--sweep) + 1deg));
        animation: ring-draw ${motion.draw}ms cubic-bezier(.6,0,.2,1) both;
    }
    /* Signature rompue : la moitié basse glisse, les deux figures ne se répondent plus. */
    @keyframes ring-break { from { transform: none; } to { transform: rotate(9deg) translateY(2.5%); } }
    [data-ring=break] { animation: ring-break 420ms 260ms cubic-bezier(.3,0,.1,1) both; }

    /* L'attente : une trotteuse à 28 800 alternances par heure, soit huit pas par seconde. */
    @keyframes beat { to { transform: rotate(360deg); } }
    [data-beat] { animation: beat 5s steps(40) infinite; }

    /* La pièce qu'on retourne. L'angle, l'ombre et le reflet sont des variables que posent lib/tourner.ts et
       components/Piece.tsx : la lampe et la main bougent sans qu'un composant soit rendu. */
    [data-turn] { touch-action: pan-y; cursor: grab; user-select: none; -webkit-user-select: none; }
    [data-turn][data-held] { cursor: grabbing; }
    [data-turn] img { -webkit-user-drag: none; }
    [data-face] { backface-visibility: hidden; -webkit-backface-visibility: hidden; will-change: transform; }
    [data-face=front] { transform: perspective(1800px) rotateX(var(--lean-x, 0deg)) rotateY(calc(var(--turn, 0deg) + var(--lean-y, 0deg))); }
    [data-face=back] { transform: perspective(1800px) rotateX(var(--lean-x, 0deg)) rotateY(calc(var(--turn, 0deg) + 180deg + var(--lean-y, 0deg))); }

    /* L'ombre portée : la silhouette de la photo, noircie et adoucie, ou celle du tirage et du disque. */
    [data-shade] { transform: translate3d(var(--sx, 20px), var(--sy, 24px), 0) scaleX(var(--open, 1)); will-change: transform; }
    [data-shade=piece] { filter: brightness(0) blur(22px); opacity: calc(.62 * var(--front, 1)); }
    [data-shade=dos] { filter: brightness(0) blur(26px); opacity: calc(.6 * (1 - var(--front, 0))); }
    [data-shade=print] { background: #000; filter: blur(20px); opacity: calc(.55 * var(--front, 1)); }
    [data-shade=disc] { border-radius: 50%; background: radial-gradient(closest-side, rgba(0,0,0,.72) 82%, transparent); opacity: calc(1 - var(--front, 0)); }

    /* Le métal prend la lumière : une bande claire, découpée à la forme de la montre, qui glisse avec l'angle. */
    [data-gleam] {
        --at: calc(50% + (var(--gleam, 0) + var(--sheen, 0) * 1.1) * 1%);
        background-image: linear-gradient(104deg, transparent calc(var(--at) - 26%), rgba(255,250,240,.55) var(--at), transparent calc(var(--at) + 26%));
        mix-blend-mode: soft-light;
        mask-size: 100% 100%; -webkit-mask-size: 100% 100%;
    }
    [data-gleam=glass] { mix-blend-mode: screen; opacity: .16; }

    /* Un bouton a une arête et une course : il s'enfonce, et sa surface prend la lumière une fois au survol. */
    [data-key] { overflow: hidden; }
    [data-key]::after {
        content: ''; position: absolute; inset: 0; pointer-events: none; border-radius: inherit;
        background-image: linear-gradient(104deg, transparent 38%, rgba(255,255,255,.26) 50%, transparent 62%); transform: translateX(-110%);
    }
    @keyframes sweep { from { transform: translateX(-110%); } to { transform: translateX(110%); } }
    @media (hover: hover) { [data-key]:hover::after { animation: sweep 760ms cubic-bezier(.3,0,.2,1); } }
    [data-key=solid] { box-shadow: inset 0 1px 0 rgba(255,255,255,.24), inset 0 -1px 0 rgba(0,0,0,.42), 0 1px 2px rgba(0,0,0,.28); }
    [data-key=solid]:active { box-shadow: inset 0 2px 4px rgba(0,0,0,.42), inset 0 -1px 0 rgba(255,255,255,.10); }

    /* Un panneau qui glisse devant le précédent : il a une épaisseur, qui prend la lumière, et porte son ombre. */
    [data-panel] { box-shadow: 0 -1px 0 rgba(255,255,255,.28), 0 -26px 60px rgba(0,0,0,.42); }

    /* L'ouverture de l'accueil : les mots se posent ligne à ligne pendant que la lampe s'allume. */
    @keyframes rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
    [data-rise] { animation: rise 900ms cubic-bezier(.2,.7,.2,1) both; }

    /* Un contenu qui remplace un autre après un geste : il se pose, sans glisser depuis le bas de l'écran. */
    @keyframes settle { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
    [data-settle] { animation: settle ${motion.slow}ms cubic-bezier(.2,.7,.2,1) both; }

    /* La photo suit de la collection à la fiche. */
    ::view-transition-group(piece) { animation-duration: 420ms; animation-timing-function: cubic-bezier(.4,0,.1,1); }
    ::view-transition-old(root), ::view-transition-new(root) { animation-duration: 200ms; }

    @media (prefers-reduced-motion: reduce) {
        *, ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { transition: none !important; animation: none !important; }
        /* Sans animation, la rupture doit rester lisible. */
        [data-ring=break] { transform: rotate(9deg) translateY(2.5%); }
        [data-key]::after { display: none; }
    }

    @media print {
        html, body, #root { height: auto !important; }
        #root * { overflow: visible !important; }
        /* La carte de la pièce, imprimée seule par la maison (lot 4). */
        body:has(#piece-card) * { visibility: hidden; }
        #piece-card, #piece-card * { visibility: visible; }
        #piece-card { position: absolute; left: 0; top: 0; }
    }
`;
