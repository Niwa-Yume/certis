import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

// Le bruit d'une lunette crantée quand on tourne la pièce, et celui d'un verrou quand un passeport se referme.
// Fabriqués sur place, jamais joués sans qu'on l'ait demandé.
const KEY = 'certis-son';
const web = Platform.OS === 'web' && typeof window !== 'undefined';
let on = web && window.localStorage?.getItem(KEY) === '1';
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let quiet = 0;
const listeners = new Set<() => void>();

function audio() {
    if (!ctx) {
        ctx = new AudioContext();
        noise = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.12));
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
}

/** Un choc de métal : une bouffée de bruit dans un résonateur étroit. */
function strike(frequency: number, level: number, at = 0, ring = 14) {
    const c = audio();
    const source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = ring;
    gain.gain.value = level;
    source.connect(filter).connect(gain).connect(c.destination);
    source.start(c.currentTime + at);
}

/** Un cran. `force` de 0 à 1. Au plus un toutes les 28 ms. */
export function cran(force: number) {
    const now = web ? performance.now() : 0;
    if (!on || now - quiet < 28) return;
    quiet = now;
    strike(4200 + Math.random() * 500, 0.25 + 0.35 * force);
}

/** Le verrou : deux chocs, le second plus grave. */
export function verrou(delay = 0) {
    if (!on) return;
    strike(3100, 0.7, delay / 1000, 10);
    strike(1500, 0.9, delay / 1000 + 0.055, 8);
}

export function useSon(): [boolean, () => void] {
    const value = useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => on, () => false);
    return [value, () => {
        on = !on;
        window.localStorage?.setItem(KEY, on ? '1' : '0');
        listeners.forEach((f) => f());
        if (on) verrou();
    }];
}
