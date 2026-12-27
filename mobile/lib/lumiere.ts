import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

// La lampe de l'app. Une seule, partagée par les murs, les fonds gravés, les ombres et les reflets : c'est ce qui
// fait tenir l'ensemble (docs/adr/0024-la-lumiere.md). Elle suit l'heure de la personne, comme sur un cadran
// solaire, et s'incline à peine quand on bouge la souris ou le téléphone, comme on incline une montre pour en
// lire le satiné. Au repos, plus rien ne tourne.

export type Lamp = {
    /** Vers la lampe, dans le plan de l'écran : x à droite, y en bas. */
    x: number; y: number;
    /** Hauteur au-dessus de la surface : basse, elle rase et les ombres s'allongent. */
    raise: number;
    /** 0 lumière de midi, 1 lumière du soir. */
    warmth: number;
    /** Inclinaison du regard, de -1 à 1. */
    tiltX: number; tiltY: number;
};

/** Le jour, de 0 (lever) à 1 (coucher). La nuit, l'établi garde sa lampe du soir. */
export function dayAt(date: Date): number {
    const hour = date.getHours() + date.getMinutes() / 60;
    return hour < 7 || hour > 20 ? 0.8 : Math.min(0.9, Math.max(0.1, (hour - 7) / 13));
}

/** La position de la lampe pour un moment du jour : elle entre par la gauche le matin, par la droite le soir. */
export function lampAt(day: number, tiltX = 0, tiltY = 0): Lamp {
    const a = Math.PI * Math.min(1, Math.max(0, day)) - tiltX * 0.42;
    const x = -Math.cos(a), y = -(0.42 + 0.58 * Math.max(0, Math.sin(a)));
    const n = Math.hypot(x, y);
    return {
        x: x / n, y: y / n,
        raise: 0.5 + 0.26 * Math.sin(Math.PI * day) - tiltY * 0.1,
        warmth: Math.min(1, 0.12 + 1.5 * Math.abs(day - 0.42)),
        tiltX, tiltY,
    };
}

const web = Platform.OS === 'web' && typeof window !== 'undefined';
const still = () => !web || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let override: number | null = null;
const target = { day: dayAt(new Date()), x: 0, y: 0 };
const now = { ...target };
const listeners = new Set<(lamp: Lamp) => void>();
let frame = 0;
let last = 0;
let started = false;

export const lamp = () => lampAt(now.day, now.x, now.y);

function step(time: number) {
    const dt = Math.min(64, time - last || 16);
    last = time;
    const k = 1 - Math.exp(-dt / 170);
    now.day += (target.day - now.day) * k;
    now.x += (target.x - now.x) * k;
    now.y += (target.y - now.y) * k;
    const moving = Math.abs(target.day - now.day) > 0.0008 || Math.abs(target.x - now.x) > 0.004 || Math.abs(target.y - now.y) > 0.004;
    if (!moving) Object.assign(now, target);
    const l = lamp();
    listeners.forEach((f) => f(l));
    frame = moving ? requestAnimationFrame(step) : 0;
}

function wake() {
    if (frame || !listeners.size) return;
    if (still()) {
        Object.assign(now, target);
        const l = lamp();
        listeners.forEach((f) => f(l));
        return;
    }
    last = performance.now();
    frame = requestAnimationFrame(step);
}

/** L'accueil fait passer la journée avec le défilement ; null rend la main à l'heure de la personne. */
export function setDay(day: number | null) {
    override = day;
    target.day = day ?? dayAt(new Date());
    wake();
}

function start() {
    if (started || !web) return;
    started = true;
    // L'heure avance : la lampe aussi, sans qu'on la voie bouger.
    setInterval(() => { if (override === null) setDay(null); }, 5 * 60 * 1000);
    if (still()) return;
    window.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        target.x = (e.clientX / window.innerWidth) * 2 - 1;
        target.y = (e.clientY / window.innerHeight) * 2 - 1;
        wake();
    }, { passive: true });
    // Téléphone : on l'incline, comme une montre. Seulement là où le navigateur ne demande pas d'autorisation.
    const sensor = window.DeviceOrientationEvent as (typeof DeviceOrientationEvent & { requestPermission?: unknown }) | undefined;
    if (sensor && !sensor.requestPermission && window.matchMedia('(pointer: coarse)').matches) {
        let rest: { beta: number; gamma: number } | null = null;
        window.addEventListener('deviceorientation', (e) => {
            if (e.beta === null || e.gamma === null) return;
            // La position de repos suit lentement la main : tenu autrement, le téléphone revient au neutre.
            rest = rest ? { beta: rest.beta + (e.beta - rest.beta) * 0.01, gamma: rest.gamma + (e.gamma - rest.gamma) * 0.01 } : { beta: e.beta, gamma: e.gamma };
            const x = Math.max(-1, Math.min(1, (e.gamma - rest.gamma) / 22)), y = Math.max(-1, Math.min(1, (e.beta - rest.beta) / 22));
            if (Math.abs(x - target.x) + Math.abs(y - target.y) < 0.03) return;
            target.x = x;
            target.y = y;
            wake();
        }, { passive: true });
    }
}

/** Appelle `f` tout de suite, puis à chaque mouvement de la lampe. Aucun rendu React. */
export function useLamp(f: (lamp: Lamp) => void) {
    const ref = useRef(f);
    ref.current = f;
    useEffect(() => {
        const on = (l: Lamp) => ref.current(l);
        start();
        on(lamp());
        listeners.add(on);
        return () => { listeners.delete(on); };
    }, []);
}
