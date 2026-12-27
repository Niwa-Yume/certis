import { color, cssVariables, motion } from './tokens';

// Feuille globale du web. Les composants y posent leurs mouvements par attribut (`data-…`, voir `data()` dans
// components/ui.tsx) : tout ce qui bouge est ici, et s'arrête d'un coup sous prefers-reduced-motion.
export const webCss = `
    ${cssVariables}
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

    /* Le reflet qui traverse une face quand elle se retourne. */
    @keyframes glint { from { transform: translateX(-120%); } to { transform: translateX(120%); } }
    [data-glint] { animation: glint ${motion.turn}ms 200ms cubic-bezier(.4,0,.2,1) both; }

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
