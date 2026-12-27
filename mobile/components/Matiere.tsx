import { type CSSProperties, createElement, useEffect, useRef } from 'react';
import { Platform, type StyleProp, View, type ViewStyle } from 'react-native';
import { type Lamp, lamp, useLamp } from '../lib/lumiere';
import { type Surface, matterAvailable, matterSlow, paint } from '../lib/matiere';
import { useReducedMotion } from './ui';

export const LUME = '#8FE3D3';

type Animated = 'power' | 'glowing' | 'drawn' | 'broken' | 'pane';
const ANIMATED: Animated[] = ['power', 'glowing', 'drawn', 'broken', 'pane'];

export type MatiereProps = Pick<Surface, 'width' | 'height' | 'form' | 'tint'> & Partial<Omit<Surface, 'light' | 'raise' | 'warmth' | 'second'>> & {
    /** Une lampe à part, tenue au-dessus de cette surface : direction dans le plan. Sinon, celle de l'app. */
    from?: { x: number; y: number } | null;
    /** La lampe fait le tour, comme un horloger qui examine une pièce. */
    orbit?: boolean;
    /** Battre la seconde dans la matière lumineuse, huit fois par seconde. */
    beating?: boolean;
    /** Durée des changements d'état, en ms ; `delay` avant de tracer la figure à l'arrivée. */
    duration?: number; delay?: number;
    /** Partir d'une figure vide, et la tracer. */
    draw?: boolean;
    style?: StyleProp<ViewStyle>;
};

// Toutes les surfaces à refaire passent dans une seule image, au rythme de l'écran.
const dirty = new Set<() => void>();
let scheduled = 0;
let quality = 1;
let before = 0;
let slow = 0;
let settle: ReturnType<typeof setTimeout> | undefined;
const visible = new Set<() => void>();

function flush(time: number) {
    scheduled = 0;
    // Une machine qui ne suit pas peint plus petit pendant le mouvement, et net dès l'arrêt.
    const gap = time - before;
    before = time;
    // Au-delà de 110 ms, ce n'est pas une image lente : c'est la seconde qui bat, ou une surface au repos.
    if (gap < 110) slow = gap > 26 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 8 && quality > 0.5) { quality = Math.max(0.5, quality - 0.2); slow = 0; }
    const work = [...dirty];
    dirty.clear();
    work.forEach((f) => f());
    if (quality < 1) {
        clearTimeout(settle);
        settle = setTimeout(() => {
            const kept = quality;
            quality = 1;
            visible.forEach((f) => f());
            quality = kept;
        }, 160);
    }
}
function queue(f: () => void) {
    dirty.add(f);
    if (!scheduled) scheduled = requestAnimationFrame(flush);
}

const PIXELS = 2.4e6; // au plus, par surface : au-delà, le grain ne gagne rien
const ease = (t: number) => 1 - (1 - t) ** 3;
const NO_TICKS = new Array(60).fill(0);
const mix = (a: string, b: string, t: number) =>
    '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');

/**
 * Une surface éclairée : un mur en relief ou un fond de boîte gravé. Décorative, donc absente pour un lecteur
 * d'écran. Sans WebGL2 ou en natif, elle s'efface : la teinte du dessous et la figure en SVG prennent le relais.
 */
export default function Matiere(props: MatiereProps) {
    const reduced = useReducedMotion();
    if (Platform.OS !== 'web' || !matterAvailable()) return null;
    return <Canvas {...props} reduced={reduced ?? true} />;
}

function Canvas({ reduced, style, ...props }: MatiereProps & { reduced: boolean }) {
    const node = useRef<HTMLCanvasElement | null>(null);
    const latest = useRef(props);
    latest.current = props;
    const light = useRef<Lamp>(lamp());
    const aim = useRef<{ x: number; y: number } | null>(null);
    const values = useRef<Record<Animated, number> | null>(null);
    const second = useRef(-1);
    const hue = useRef(props.tint);
    const shown = useRef(false);

    const goal = (key: Animated): number => {
        const p = latest.current;
        return key === 'power' ? p.power ?? 1 : key === 'drawn' ? p.drawn ?? 60 : key === 'pane' ? p.pane ?? 1 : p[key] ?? 0;
    };
    if (!values.current) {
        values.current = Object.fromEntries(ANIMATED.map((k) => [k, goal(k)])) as Record<Animated, number>;
        if (props.draw && !reduced && !matterSlow()) values.current.drawn = 0;
    }

    const render: () => void = useRef(() => {
        const p = latest.current, l = light.current, v = values.current!;
        if (!node.current || !shown.current || p.width < 2 || p.height < 2) return;
        const at = aim.current ?? l;
        const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(PIXELS / (p.width * p.height))) * quality;
        const cx = p.cx ?? p.width / 2, cy = p.cy ?? p.height / 2;
        const painted = paint(node.current, {
            width: p.width, height: p.height, cx, cy, radius: p.radius ?? 0, form: p.form, ticks: p.ticks ?? NO_TICKS, tint: hue.current,
            wx: p.wx ?? cx, wy: p.wy ?? cy, tile: p.tile ?? 0, quiet: p.quiet,
            light: [at.x, at.y], raise: l.raise, warmth: l.warmth, glow: p.glow ?? LUME, second: second.current, grain: p.grain ?? 0.03,
            ...v,
        }, scale);
        if (!painted) queue(render);
    }).current;

    useLamp((l) => {
        light.current = l;
        if (shown.current && !(matterSlow() && node.current?.dataset.done)) queue(render);
    });

    // Une surface hors de l'écran ne se peint pas ; elle se met à jour quand elle arrive.
    useEffect(() => {
        const el = node.current;
        if (!el) return;
        const seen = new IntersectionObserver(([entry]) => {
            shown.current = entry.isIntersecting;
            if (entry.isIntersecting) { visible.add(render); queue(render); el.dataset.done = '1'; } else visible.delete(render);
        }, { rootMargin: '10%' });
        seen.observe(el);
        return () => { seen.disconnect(); visible.delete(render); dirty.delete(render); };
    }, [render]);

    // Tailles, teinte et figure : on repeint. États : on glisse de l'ancien au nouveau.
    const { power = 1, glowing = 0, drawn = 60, broken = 0, pane = 1, duration = 700, delay = 0 } = props;
    const firstDelay = useRef(delay);
    useEffect(() => {
        const v = values.current!;
        const from = { ...v };
        const to = { power, glowing, drawn, broken, pane };
        if (reduced || matterSlow()) {
            Object.assign(v, to);
            queue(render);
            return;
        }
        const wait = firstDelay.current;
        firstDelay.current = 0;
        let id = 0;
        const begin = performance.now() + wait;
        const step = (time: number) => {
            const t = Math.min(1, Math.max(0, (time - begin) / duration));
            for (const k of ANIMATED) v[k] = from[k] + (to[k] - from[k]) * (k === 'drawn' ? t : ease(t));
            queue(render);
            if (t < 1) id = requestAnimationFrame(step);
        };
        id = requestAnimationFrame(step);
        return () => cancelAnimationFrame(id);
    }, [reduced, power, glowing, drawn, broken, pane, duration, render]);

    // Une autre couleur de cadran : le mur se reteint, il ne saute pas.
    useEffect(() => {
        const from = hue.current, to = props.tint;
        if (from === to) return;
        if (reduced || matterSlow()) { hue.current = to; queue(render); return; }
        let id = 0;
        const begin = performance.now();
        const step = (time: number) => {
            const t = Math.min(1, Math.max(0, (time - begin) / 900));
            hue.current = t < 1 ? mix(from, to, ease(t)) : to;
            queue(render);
            if (t < 1) id = requestAnimationFrame(step);
        };
        id = requestAnimationFrame(step);
        return () => cancelAnimationFrame(id);
    }, [props.tint, reduced, render]);

    // La lampe tenue à la main vient et repart en glissant.
    const fx = props.from?.x, fy = props.from?.y;
    useEffect(() => {
        const l = light.current;
        const from = aim.current ?? { x: l.x, y: l.y };
        const to = fx === undefined || fy === undefined ? null : { x: fx, y: fy };
        if (!to && !aim.current) return;
        if (reduced || matterSlow()) { aim.current = to; queue(render); return; }
        let id = 0;
        const a = Math.atan2(from.y, from.x);
        const begin = performance.now();
        const step = (time: number) => {
            const t = Math.min(1, (time - begin) / 520);
            const end = to ?? light.current;
            // Par le plus court des deux côtés du disque.
            const turn = Math.atan2(Math.sin(Math.atan2(end.y, end.x) - a), Math.cos(Math.atan2(end.y, end.x) - a));
            const b = a + turn * ease(t);
            aim.current = t < 1 || to ? { x: Math.cos(b), y: Math.sin(b) } : null;
            queue(render);
            if (t < 1) id = requestAnimationFrame(step);
        };
        id = requestAnimationFrame(step);
        return () => cancelAnimationFrame(id);
    }, [fx, fy, reduced, render]);

    const orbiting = Boolean(props.orbit) && !reduced;
    useEffect(() => {
        if (!orbiting || matterSlow()) return;
        const l = light.current;
        const a = Math.atan2(l.y, l.x), begin = performance.now();
        let id = 0;
        const step = (time: number) => {
            const b = a + ((time - begin) / 1000) * 2.1;
            aim.current = { x: Math.cos(b), y: Math.sin(b) };
            queue(render);
            id = requestAnimationFrame(step);
        };
        id = requestAnimationFrame(step);
        return () => { cancelAnimationFrame(id); aim.current = null; };
    }, [orbiting, render]);

    const beating = Boolean(props.beating) && !reduced;
    useEffect(() => {
        if (!beating || matterSlow()) { second.current = -1; return; }
        const timer = setInterval(() => {
            if (!shown.current || document.hidden) return;
            const d = new Date();
            second.current = d.getSeconds() + Math.floor((d.getMilliseconds() / 1000) * 8) / 8;
            queue(render);
        }, 125);
        return () => { clearInterval(timer); second.current = -1; };
    }, [beating, render]);

    const { width, height, tint, form, ...rest } = props;
    const shape = [width, height, tint, form, rest.cx, rest.cy, rest.radius, rest.tile, rest.wx, rest.wy, rest.glow, rest.quiet].join();
    useEffect(() => { queue(render); }, [shape, props.ticks, render]);

    const css: CSSProperties = { display: 'block', width, height };
    return (
        <View aria-hidden style={[{ position: 'absolute', left: 0, top: 0, width, height, pointerEvents: 'none' }, style]}>
            {createElement('canvas', { ref: node, style: css })}
        </View>
    );
}
