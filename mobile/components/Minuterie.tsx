import { type ReactNode, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { color } from '../theme/tokens';
import { data, transition, web } from './ui';

const TICKS = 60;
// Quatre longueurs de trait, en part du rayon : deux bits de l'empreinte par trait.
export const LENGTHS = [0.05, 0.085, 0.12, 0.155];
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Vingt caractères base64url (`seal`, donné par l'API) → soixante longueurs. */
export function ticksOf(seal?: string | null): number[] {
    if (!seal || seal.length < TICKS / 3) return Array(TICKS).fill(0);
    return [...seal].slice(0, TICKS / 3).flatMap((c) => {
        const bits = Math.max(0, ALPHABET.indexOf(c));
        return [bits >> 4, (bits >> 2) & 3, bits & 3];
    });
}

const point = (i: number, r: number) => {
    const a = (i / TICKS) * 2 * Math.PI;
    return `${(50 + r * Math.sin(a)).toFixed(2)} ${(50 - r * Math.cos(a)).toFixed(2)}`;
};

/** Le tracé des traits `from` (inclus) à `to` (exclu), dans une boîte de 100. */
const path = (ticks: number[], from: number, to: number) =>
    ticks.slice(from, to).map((l, k) => `M${point(from + k, 49.5)}L${point(from + k, 49.5 * (1 - LENGTHS[l]))}`).join('');

/**
 * La minuterie : soixante traits dont les longueurs viennent de la signature du passeport (ADR-0023).
 * Deux passeports n'ont pas la même figure ; un passeport a la même sur tous les écrans. Elle sert aussi
 * de compte à rebours : `left` traits allumés sur soixante.
 */
export default function Minuterie({ seal, size, tone = color.onDeep, mode = 'still', delay = 0, left, faint = color.groove, quiet = false, children }: {
    seal?: string | null; size: number; tone?: string; faint?: string;
    /** draw : se trace une fois ; break : signature rompue, la moitié basse se décale. */
    mode?: 'still' | 'draw' | 'break';
    /** Attendre que la vitrine se soit retournée, en ms. */
    delay?: number;
    left?: number;
    /** En retrait, pendant qu'on lit une autre gravure. */
    quiet?: boolean; children?: ReactNode;
}) {
    const ticks = useMemo(() => ticksOf(seal), [seal]);
    // Fin de trait : jamais moins d'un pixel, sinon la figure se perd à petite taille.
    const weight = Math.max(0.75, 100 / size);
    const ring = (d: string, stroke: string) => (
        <Svg width={size} height={size} viewBox="0 0 100 100" aria-hidden style={StyleSheet.absoluteFill}>
            <Path d={d} stroke={stroke} strokeWidth={weight} fill="none" />
        </Svg>
    );
    return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
            {left !== undefined ? (
                <>
                    {ring(path(ticks, left, TICKS), faint)}
                    {ring(path(ticks, 0, left), tone)}
                </>
            ) : mode === 'break' ? (
                <>
                    {/* La coupure passe par 3 h et 9 h : la moitié haute tient, la basse se décale. */}
                    {ring(path(ticks, 0, 16) + path(ticks, 45, 60), tone)}
                    <View {...data({ ring: 'break' })} style={StyleSheet.absoluteFill}>{ring(path(ticks, 16, 45), tone)}</View>
                </>
            ) : (
                <View key={mode} {...data({ ring: mode })} style={[StyleSheet.absoluteFill, { opacity: quiet ? 0.22 : 1 }, transition('opacity', 240), delay ? web({ animationDelay: `${delay}ms` }) : null]}>{ring(path(ticks, 0, TICKS), tone)}</View>
            )}
            {children}
        </View>
    );
}
