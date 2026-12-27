import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { Platform, type View } from 'react-native';
import { cran } from './son';

const web = Platform.OS === 'web';
const DETENT = 6; // degrés : soixante crans par tour, comme une lunette


/**
 * Retourner la pièce, à la main ou d'un bouton. L'angle vit dans la feuille de style (`--turn`), hors de React :
 * l'écran n'apprend que la face montrée. La pièce a un poids : lâchée, elle finit son demi-tour.
 */
export function useTurn(turned: boolean, onTurn: (() => void) | undefined, reduced: boolean | null) {
    const stage = useRef<View>(null);
    const live = useRef({ angle: turned ? 180 : 0, speed: 0, goal: turned ? 180 : 0, held: false, frame: 0, last: 0, soft: false });
    const turn = useRef(onTurn);
    turn.current = onTurn;

    const show = useCallback(() => {
        const el = stage.current as unknown as HTMLElement | null;
        if (!web || !el?.style) return;
        const { angle } = live.current;
        const cos = Math.cos((angle * Math.PI) / 180);
        el.style.setProperty('--turn', `${angle.toFixed(2)}deg`);
        // Ce qu'il reste de largeur à l'ombre, et la face qui la porte.
        el.style.setProperty('--open', Math.max(0.04, Math.abs(cos)).toFixed(3));
        el.style.setProperty('--front', cos >= 0 ? '1' : '0');
        el.style.setProperty('--sheen', (Math.sin((angle * Math.PI) / 180) * 100).toFixed(1));
    }, []);
    useLayoutEffect(show, [show]);

    const run = useCallback(() => {
        const s = live.current;
        if (s.frame) return;
        s.last = performance.now();
        const step = (time: number) => {
            const dt = Math.min(0.032, (time - s.last) / 1000);
            s.last = time;
            const from = s.angle;
            if (!s.held) {
                const k = s.soft ? 30 : 62, c = s.soft ? 9.6 : 13;
                s.speed += (-k * (s.angle - s.goal) - c * s.speed) * dt;
                s.angle += s.speed * dt;
                if (Math.abs(s.angle - s.goal) < 0.05 && Math.abs(s.speed) < 0.6) { s.angle = s.goal; s.speed = 0; }
            }
            if (Math.floor(from / DETENT) !== Math.floor(s.angle / DETENT)) cran(Math.min(1, Math.abs(s.speed) / 400));
            show();
            s.frame = s.held || s.angle !== s.goal ? requestAnimationFrame(step) : 0;
        };
        s.frame = requestAnimationFrame(step);
    }, [show]);

    // L'écran (ou le bouton) demande une face : on continue dans le même sens, plus lentement qu'à la main.
    useEffect(() => {
        const s = live.current;
        const showing = Math.abs(Math.round(s.goal / 180)) % 2 === 1;
        if (showing === turned) return;
        s.goal += 180;
        s.soft = true;
        if (reduced !== false || !web) { s.angle = s.goal; s.speed = 0; show(); return; }
        run();
    }, [turned, reduced, run, show]);

    useEffect(() => {
        const el = stage.current as unknown as HTMLElement | null;
        if (!web || !el || !onTurn || reduced !== false) return;
        const s = live.current;
        let start: { x: number; angle: number; id: number } | null = null;
        let trail: { x: number; t: number }[] = [];
        const perPixel = () => 180 / Math.max(260, Math.min(el.clientWidth, 620));
        const down = (e: PointerEvent) => {
            if (e.button !== 0) return;
            start = { x: e.clientX, angle: s.angle, id: e.pointerId };
            trail = [{ x: e.clientX, t: e.timeStamp }];
        };
        const move = (e: PointerEvent) => {
            if (!start || e.pointerId !== start.id) return;
            const dx = e.clientX - start.x;
            if (!s.held) {
                if (Math.abs(dx) < 5) return;
                s.held = true;
                el.setPointerCapture(e.pointerId);
                el.dataset.held = '';
                run();
            }
            const angle = start.angle + dx * perPixel();
            s.speed = angle - s.angle ? (angle - s.angle) * 60 : 0;
            s.angle = angle;
            trail.push({ x: e.clientX, t: e.timeStamp });
            trail = trail.filter((p) => e.timeStamp - p.t < 90);
        };
        const up = (e: PointerEvent) => {
            if (!start || e.pointerId !== start.id) return;
            start = null;
            if (!s.held) return;
            s.held = false;
            delete el.dataset.held;
            const first = trail[0], lastOne = trail[trail.length - 1];
            const span = Math.max(1, lastOne.t - first.t);
            s.speed = ((lastOne.x - first.x) / span) * 1000 * perPixel();
            const before = Math.abs(Math.round(s.goal / 180)) % 2 === 1;
            s.goal = Math.round((s.angle + s.speed * 0.2) / 180) * 180;
            s.soft = false;
            if ((Math.abs(Math.round(s.goal / 180)) % 2 === 1) !== before) turn.current?.();
            run();
        };
        el.addEventListener('pointerdown', down);
        el.addEventListener('pointermove', move);
        el.addEventListener('pointerup', up);
        el.addEventListener('pointercancel', up);
        return () => {
            el.removeEventListener('pointerdown', down);
            el.removeEventListener('pointermove', move);
            el.removeEventListener('pointerup', up);
            el.removeEventListener('pointercancel', up);
        };
    }, [onTurn, reduced, run]);

    useEffect(() => { const s = live.current; return () => cancelAnimationFrame(s.frame); }, []);
    return stage;
}
