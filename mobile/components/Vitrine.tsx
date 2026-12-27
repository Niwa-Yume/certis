import { type ReactNode, useState } from 'react';
import { Image, type ImageSourcePropType, type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { absoluteUrl } from '../lib/api';
import { tr } from '../lib/i18n';
import { color, motion, space } from '../theme/tokens';
import Revers, { type ReversState } from './Revers';
import { Button, IconButton, data, t, transition, web } from './ui';

export type Photo = { source: ImageSourcePropType; cutout: boolean };

/** La photo inscrite avec la pièce ; null si elle manque ou ne se charge pas. */
export function usePhoto(imageUrl?: string | null, cutout = false) {
    const [failed, setFailed] = useState(false);
    const url = imageUrl?.trim();
    const photo: Photo | null = url && !failed ? { source: { uri: absoluteUrl(url) }, cutout } : null;
    return { photo, onError: () => setFailed(true) };
}

// Une démo locale peut montrer sa propre pièce, servie par l'API et gardée hors dépôt (visuels sous droits).
const showcaseUrl = process.env.EXPO_PUBLIC_SHOWCASE_URL?.trim();

/**
 * La pièce de l'accueil et de la connexion, embarquée : l'écran ne dépend pas de l'API. Mêmes prises de vue
 * de la maison, recalées entre elles : le recto de jour et de nuit se superposent, le verso a deux tailles.
 */
export const SHOWCASE = {
    label: process.env.EXPO_PUBLIC_SHOWCASE_LABEL?.trim() || 'Audemars Piguet Royal Oak Quantième Perpétuel « Cactus Jack »',
    recto: (showcaseUrl ? { uri: absoluteUrl(showcaseUrl) } : require('../assets/watch/cj-recto.webp')) as ImageSourcePropType,
    nuit: require('../assets/watch/cj-recto-nuit.webp') as ImageSourcePropType,
    revers: require('../assets/watch/cj-revers.webp') as ImageSourcePropType,
    reversPetit: require('../assets/watch/cj-revers-petit.webp') as ImageSourcePropType,
};

export type Passport = { seal?: string | null; house?: string; reference?: string; name?: string; label?: string; state?: ReversState; draw?: boolean; delay?: number };

/**
 * La vitrine : au recto la photo de la pièce, au verso son passeport. On la retourne comme un expert
 * retourne la montre. C'est le geste de tout le parcours : fiche, remise, vérification, cession.
 * Sans photo, elle ne montre que le passeport : jamais une montre inventée ni celle d'une autre maison.
 */
export default function Vitrine({ photo, onError, label, world, passport, turned, onTurn, width, height, band, style, children, transitionName }: {
    photo: Photo | null; onError?: () => void; label: string; world: string; passport: Passport;
    /** true : le passeport est devant. Sans `onTurn`, pas de commande pour retourner. */
    turned: boolean; onTurn?: () => void;
    width: number; height: number; band?: string; style?: StyleProp<ViewStyle>; children?: ReactNode;
    /** La photo que suit la transition depuis la collection (web). */
    transitionName?: string;
}) {
    const back = turned || !photo;
    const compact = width < 560;
    // Le disque laisse la place de la commande, en bas.
    const disc = Math.round(Math.min(width * 0.8, (height - (compact ? 32 : 180)) * (compact ? 0.92 : 1), 620));
    const face = (front: boolean) => [
        StyleSheet.absoluteFill,
        styles.face,
        { transform: [{ perspective: 1800 }, { rotateY: front ? (back ? '-180deg' : '0deg') : back ? '0deg' : '180deg' }] },
        transition('transform', motion.turn, 'cubic-bezier(.55,0,.15,1)'),
    ];
    return (
        <View {...data({ dark: '' })} style={[{ width, height, backgroundColor: world, overflow: 'hidden' }, style]}>
            {photo ? (
                <View {...(transitionName ? data({ piecePhoto: '' }) : {})} accessible accessibilityRole="image" accessibilityLabel={label} aria-hidden={back} style={[face(true), web({ viewTransitionName: transitionName })]}>
                    <Image source={photo.source} onError={onError} resizeMode="cover" style={{ width: '100%', height: '100%' }} />
                </View>
            ) : null}
            <View aria-hidden={!back} style={[face(false), styles.center, { backgroundColor: world, pointerEvents: 'none' }]}>
                <Revers size={disc} {...passport} draw={passport.draw && back} />
                {/* Le reflet du verre, une fois par retournement. */}
                {photo ? <View key={String(back)} {...data(back ? { glint: '' } : {})} style={styles.glint} /> : null}
            </View>
            {band ? (
                <View style={styles.band}>
                    <Text style={[t.body, t.strong, { color: '#FFFFFF' }]}>{band}</Text>
                </View>
            ) : null}
            {photo && onTurn ? (
                <View style={[styles.turn, band ? { bottom: 72 } : null, compact ? { right: space.sm } : { left: space.xl, bottom: band ? 88 : space.xl }]}>
                    {compact ? (
                        <View style={{ backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 2 }}>
                            <IconButton icon="turn" label={back ? tr.turn.toWatch : tr.turn.toPassport} tone={color.onDeep} onPress={onTurn} />
                        </View>
                    ) : (
                        <Button icon="turn" variant="light" label={back ? tr.turn.toWatch : tr.turn.toPassport} onPress={onTurn} />
                    )}
                </View>
            ) : null}
            {children}
        </View>
    );
}

const styles = StyleSheet.create({
    face: { backfaceVisibility: 'hidden' },
    center: { alignItems: 'center', justifyContent: 'center' },
    glint: { ...StyleSheet.absoluteFillObject, opacity: 0.9, ...web({ backgroundImage: 'linear-gradient(105deg, transparent 38%, rgba(255,255,255,0.10) 50%, transparent 62%)', transform: 'translateX(-120%)' }) },
    band: { position: 'absolute', left: 0, right: 0, bottom: 0, minHeight: 56, justifyContent: 'center', paddingHorizontal: space.lg, backgroundColor: '#A3172A' },
    turn: { position: 'absolute', bottom: space.sm },
});
