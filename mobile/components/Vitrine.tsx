import { type ReactNode, useMemo, useState } from 'react';
import { type ImageSourcePropType, Platform, type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { absoluteUrl } from '../lib/api';
import { tr } from '../lib/i18n';
import { type Shape, useShape } from '../lib/photo';
import { useTurn } from '../lib/tourner';
import { shade } from '../lib/worlds';
import { color, space } from '../theme/tokens';
import Matiere from './Matiere';
import { LENGTHS, ticksOf } from './Minuterie';
import Piece from './Piece';
import Revers, { Ground, type ReversState } from './Revers';
import { Button, IconButton, data, t, useReducedMotion, web } from './ui';

export type Photo = { source: ImageSourcePropType; cutout: boolean };

/** La photo inscrite avec la pièce ; null si elle manque ou ne se charge pas. */
export function usePhoto(imageUrl?: string | null, cutout = false) {
    const [failed, setFailed] = useState(false);
    const url = imageUrl?.trim();
    const photo: Photo | null = url && !failed ? { source: { uri: absoluteUrl(url) }, cutout } : null;
    return { photo, onError: () => setFailed(true) };
}

/**
 * La pièce de l'accueil et de la connexion, embarquée : l'écran ne dépend pas de l'API. Mêmes prises de vue
 * de la maison, recalées entre elles : le recto de jour et de nuit se superposent, le verso a deux tailles.
 * Pour une autre maison, on remplace ces quatre fichiers ensemble (README, « Une démo aux couleurs d'une maison »).
 */
export const SHOWCASE = {
    label: 'Audemars Piguet Royal Oak Quantième Perpétuel « Cactus Jack »',
    recto: require('../assets/watch/cj-recto.webp') as ImageSourcePropType,
    nuit: require('../assets/watch/cj-recto-nuit.webp') as ImageSourcePropType,
    revers: require('../assets/watch/cj-revers.webp') as ImageSourcePropType,
    reversPetit: require('../assets/watch/cj-revers-petit.webp') as ImageSourcePropType,
    world: '#5E3F2E',
    // Proportions et centre du cadran dans chaque prise de vue.
    face: { ratio: 0.687, x: 0.5, y: 0.4614 } as Shape,
    dos: { ratio: 1.5, x: 0.5, y: 0.49 } as Shape,
};

export type Passport = { seal?: string | null; house?: string; reference?: string; name?: string; label?: string; state?: ReversState; draw?: boolean; delay?: number };

/**
 * La vitrine : la pièce posée devant un mur de sa couleur, éclairé par la lampe de l'app. Au recto la photo de la
 * maison, au verso son passeport. On la retourne à la main, comme un expert retourne la montre, ou d'un bouton.
 * C'est le geste de tout le parcours : fiche, remise, vérification, cession. La minuterie du passeport est en relief
 * dans le mur ; quand on retourne la pièce, elle y rentre, et on la retrouve gravée au verso.
 * Sans photo, elle ne montre que le passeport : jamais une montre inventée ni celle d'une autre maison.
 */
export default function Vitrine({ photo, onError, label, world, tile = 0, passport, turned, onTurn, width, height, band, style, children, transitionName, known, at, ring, tall, dos, night, control = true, quiet, open = true, onLoad }: {
    photo: Photo | null; onError?: () => void; label: string; world: string; passport: Passport;
    /** Côté d'un carreau de tapisserie, en part de la hauteur (lib/worlds.ts). */
    tile?: number;
    /** true : le passeport est devant. Sans `onTurn`, pas de commande pour retourner. */
    turned: boolean; onTurn?: () => void;
    width: number; height: number; band?: string; style?: StyleProp<ViewStyle>; children?: ReactNode;
    /** La photo que suit la transition depuis la collection (web). */
    transitionName?: string; known?: Shape;
    /** Accueil : où se pose le centre du cadran, le rayon du relief, et la zone laissée au texte. */
    at?: { x: number; y: number }; ring?: number;
    /** Hauteur de la photo quand elle ne déborde pas du cadre ; son bracelet s'éteint alors en haut et en bas. */
    tall?: number;
    quiet?: [number, number, number, number];
    /** Accueil : le dos photographié, à la place du passeport. */
    dos?: { source: ImageSourcePropType; known: Shape; tall: number };
    night?: { source: ImageSourcePropType; on: boolean; ms: number };
    /** Sans la commande intégrée : l'écran a la sienne. */
    control?: boolean;
    /** false : lampe éteinte et mur nu, avant l'ouverture. */
    open?: boolean; onLoad?: () => void;
}) {
    const reduced = useReducedMotion();
    const back = turned || !photo;
    const compact = width < 560;
    // Le disque laisse la place de la commande, en bas.
    const disc = Math.round(Math.min(width * 0.8, (height - (compact ? 32 : 180)) * (compact ? 0.92 : 1), 620));
    // Le cadran se pose à la hauteur où il est dans la photo : le bracelet sort alors des deux côtés sans agrandir la pièce.
    const measured = useShape(known || !photo ? null : photo.source, Boolean(photo?.cutout));
    const shape = known ?? measured;
    const level = photo ? (photo.cutout ? shape?.y ?? 0.46 : 0.5) : 0.5;
    const cx = at?.x ?? width / 2, cy = at?.y ?? height * level;
    const radius = ring ?? Math.min(width * 0.47, height * 0.46);
    const ticks = useMemo(() => ticksOf(passport.seal).map((l) => (passport.seal ? LENGTHS[l] : 0)), [passport.seal]);
    const stage = useTurn(back, photo ? onTurn : undefined, reduced);
    const { state = 'signed' } = passport;
    const alarm = state === 'stolen' || state === 'broken';
    return (
        <View {...data({ dark: '' })} style={[{ width, height, backgroundColor: shade(world), overflow: 'hidden' }, style]}>
            <Matiere
                form="wall" tint={world} width={width} height={height} cx={cx} cy={cy} radius={radius} ticks={ticks} tile={tile * Math.max(height, 420)}
                wx={cx - (at && width > 1000 ? (at.x > width / 2 ? 0.13 : -0.13) : 0.06) * width} wy={cy - (at && width > 1000 ? 0.12 : 0.02) * height} quiet={quiet} beating={night?.on} glowing={night?.on ? 1 : 0}
                drawn={!open || (photo && !shape) || (back && !dos) || state === 'waiting' ? 0 : 60} broken={state === 'broken' ? 1 : 0}
                power={!open ? 0.05 : night?.on ? 0.03 : alarm ? 0.5 : 1} duration={dos ? 1500 : night ? night.ms : 640}
            />
            <View ref={stage} {...(photo && onTurn ? data({ turn: '' }) : {})} style={StyleSheet.absoluteFill}>
                {photo ? (
                    <View {...(transitionName ? data({ piecePhoto: '' }) : {})} accessible accessibilityRole="image" accessibilityLabel={label} aria-hidden={back && !dos} style={[StyleSheet.absoluteFill, native(!back || Boolean(dos)), web({ viewTransitionName: transitionName })]}>
                        <Piece source={photo.source} cutout={photo.cutout} known={shape ?? undefined} tall={tall} fade={Boolean(tall) && photo.cutout} onError={onError} onLoad={onLoad} night={night} width={width} height={height} cx={cx} cy={cy} />
                        {dos ? <Piece side="back" source={dos.source} cutout known={dos.known} tall={dos.tall} onLoad={onLoad} width={width} height={height} cx={cx} cy={cy} /> : null}
                    </View>
                ) : null}
                {dos ? null : <View aria-hidden={!back} style={[{ position: 'absolute', left: cx - disc / 2, top: cy - disc / 2 }, native(back), { pointerEvents: 'none' }]}>
                    <Ground size={disc}>
                        <View {...data({ face: 'back' })}>
                            <Revers size={disc} {...passport} tint={world} turning draw={passport.draw && back} />
                        </View>
                    </Ground>
                </View>}
            </View>
            {band ? (
                <View style={styles.band}>
                    <Text style={[t.body, t.strong, { color: color.onSignal }]}>{band}</Text>
                </View>
            ) : null}
            {photo && onTurn && control ? (
                <View style={[styles.turn, band ? { bottom: 72 } : null, compact ? { right: space.sm } : { left: space.xl, bottom: band ? 88 : space.xl }]}>
                    {compact ? (
                        <View style={styles.key}>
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

// En natif, sans feuille de style : on montre une face ou l'autre.
const native = (shown: boolean) => (Platform.OS === 'web' ? null : { opacity: shown ? 1 : 0 });

const styles = StyleSheet.create({
    key: { backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 2 },
    band: { position: 'absolute', left: 0, right: 0, bottom: 0, minHeight: 56, justifyContent: 'center', paddingHorizontal: space.lg, backgroundColor: color.refusedFill },
    turn: { position: 'absolute', bottom: space.sm },
});
