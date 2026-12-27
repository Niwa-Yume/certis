import { useRef } from 'react';
import { Image, type ImageSourcePropType, StyleSheet, View } from 'react-native';
import { useLamp } from '../lib/lumiere';
import { type Shape, uriOf, useShape } from '../lib/photo';
import { data, web } from './ui';

/**
 * La photo d'une montre, posée devant le mur : son ombre suit la lampe, un reflet passe sur son métal quand elle
 * tourne, et elle s'incline à peine avec le regard. La montre elle-même n'est jamais dessinée : tout ceci est
 * fait avec la photo de la maison.
 *
 * Détourée, elle déborde du cadre en haut et en bas, comme un bracelet qui continue. Sinon, c'est un tirage
 * accroché au mur.
 */
export default function Piece({ source, cutout, onError, onLoad, width, height, cx = width / 2, cy = height / 2, scale = 1, tall, side = 'front', fade = false, known, night }: {
    source: ImageSourcePropType; cutout: boolean; onError?: () => void; onLoad?: () => void;
    /** Le cadre, et le point où se pose le centre du cadran. */
    width: number; height: number; cx?: number; cy?: number; scale?: number;
    /** Hauteur imposée à la photo, quand la montre tient entière dans le cadre. */
    tall?: number;
    side?: 'front' | 'back';
    /** Le bracelet s'éteint en haut et en bas : sur mobile, le texte commence dessous. */
    fade?: boolean;
    /** Proportions et centre déjà connus (photos embarquées) : rien à mesurer. */
    known?: Shape;
    /** Prise de vue de nuit, recalée sur la première : elle la recouvre quand la lampe s'éteint. */
    night?: { source: ImageSourcePropType; on: boolean; ms: number };
}) {
    const measured = useShape(known ? null : source, cutout);
    const shape = known ?? measured;
    const frame = useRef<View>(null);
    // L'ombre et le reflet sont des variables posées sur ce cadre : la lampe bouge sans rendu React.
    useLamp((l) => {
        const el = frame.current as unknown as HTMLElement | null;
        if (!el?.style?.setProperty) return;
        const far = (1 / l.raise) * Math.min(width, height) * 0.036;
        el.style.setProperty('--sx', `${(-l.x * far).toFixed(1)}px`);
        el.style.setProperty('--sy', `${(-l.y * far).toFixed(1)}px`);
        el.style.setProperty('--lean-x', `${(-l.tiltY * 3.2).toFixed(2)}deg`);
        el.style.setProperty('--lean-y', `${(l.tiltX * 4.2).toFixed(2)}deg`);
        el.style.setProperty('--gleam', (l.tiltX * 34 + l.x * 16).toFixed(1));
    });

    if (!shape) return <Image source={source} onError={onError} style={styles.probe} />;
    let w: number, h: number;
    if (tall) {
        h = tall;
        w = h * shape.ratio;
    } else if (cutout) {
        // Le bracelet sort du cadre des deux côtés, où que soit le cadran dans l'image.
        h = Math.max(cy / shape.y, (height - cy) / (1 - shape.y)) * 1.015 * scale;
        w = h * shape.ratio;
    } else {
        h = Math.min(height * 0.8, (width * 0.76) / shape.ratio) * scale;
        w = h * shape.ratio;
    }
    const box = { position: 'absolute' as const, width: w, height: h, left: cx - w * shape.x, top: cy - h * shape.y };
    const uri = uriOf(source);
    const strap = fade ? FADE : null;
    const mask = cutout && uri ? { maskImage: `url("${uri}")`, WebkitMaskImage: `url("${uri}")` } : null;
    return (
        <View ref={frame} style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
            {cutout ? (
                <View {...data({ shade: side === 'front' ? 'piece' : 'dos' })} style={[box, strap]}><Image source={source} style={styles.fill} resizeMode="cover" /></View>
            ) : (
                <View {...data({ shade: 'print' })} style={box} />
            )}
            <View {...data({ face: side })} style={[box, web({ transformOrigin: `${shape.x * 100}% ${shape.y * 100}%` }), strap]}>
                <Image source={source} onError={onError} onLoad={onLoad} style={styles.fill} resizeMode="cover" />
                {night ? <Image source={night.source} resizeMode="cover" style={[styles.fill, StyleSheet.absoluteFill, { opacity: night.on ? 1 : 0 }, web({ transitionProperty: 'opacity', transitionDuration: `${night.ms}ms` })]} /> : null}
                <View {...data({ gleam: cutout ? 'metal' : 'glass' })} style={[StyleSheet.absoluteFill, web(mask ?? {}), night?.on ? { opacity: 0 } : null]} />
            </View>
        </View>
    );
}

const GRADIENT = 'linear-gradient(transparent 1%, #000 14%, #000 82%, transparent 97%)';
const FADE = web({ maskImage: GRADIENT, WebkitMaskImage: GRADIENT });

const styles = StyleSheet.create({
    fill: { width: '100%', height: '100%' },
    probe: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});
