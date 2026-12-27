import { type ReactNode, useState } from 'react';
import { type ImageSourcePropType, ScrollView, StyleSheet, View } from 'react-native';
import { color, space } from '../theme/tokens';
import Vitrine, { type Passport, usePhoto } from './Vitrine';
import { useLayout, paper } from './ui';
import type { Shape } from '../lib/photo';

/**
 * L'écran d'une pièce : sa vitrine couvre la moitié gauche sur ordinateur, le haut de l'écran sur mobile ;
 * le contenu défile à côté ou dessous. Le même cadre sert à l'invitation, à la remise, à la vérification,
 * au partage et à la carte, pour que la pièce ne bouge pas quand l'état change.
 */
export default function Showcase({ imageUrl, still, cutout = false, label, world, tile, passport, known, turned: forced, band, mobileHeight, children }: {
    imageUrl: string | null; cutout?: boolean;
    /** Une photo embarquée (connexion) : elle passe avant `imageUrl`, sans appel à l'API ni verso. */
    still?: ImageSourcePropType;
    label: string; world: string; tile?: number; passport: Passport; known?: Shape;
    /** L'état voulu par l'écran ; la personne peut toujours retourner la vitrine ensuite. */
    turned?: boolean; band?: string; mobileHeight?: number; children: ReactNode;
}) {
    const { wide, width, height, gutter } = useLayout();
    const fetched = usePhoto(imageUrl, cutout);
    const photo = still ? { source: still, cutout: true } : fetched.photo;
    const [turned, setTurned] = useState(Boolean(forced));
    // L'écran change d'avis (vérifié, puis montrer la pièce) : on le suit.
    const [seen, setSeen] = useState(forced);
    if (seen !== forced) {
        setSeen(forced);
        setTurned(Boolean(forced));
    }
    const vitrine = (
        <Vitrine
            photo={photo}
            onError={fetched.onError}
            label={label}
            world={world}
            tile={tile}
            known={known}
            passport={passport}
            turned={turned}
            onTurn={still ? undefined : () => setTurned((v) => !v)}
            band={band}
            width={wide ? Math.round(width / 2) : width}
            height={wide ? height : mobileHeight ?? Math.max(340, Math.round(height * 0.5))}
        />
    );
    const content = <View style={[styles.content, { padding: gutter }, wide ? { paddingVertical: space.xxl } : null]}>{children}</View>;
    return wide ? (
        <View style={[styles.screen, { flexDirection: 'row' }]}>
            {vitrine}
            {/* Atteignable au clavier, même quand rien n'y est focalisable (axe : scrollable-region-focusable). */}
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} tabIndex={0}>{content}</ScrollView>
        </View>
    ) : (
        <ScrollView style={styles.screen} tabIndex={0}>
            {vitrine}
            {content}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, ...paper },
    content: { width: '100%', maxWidth: 560 + 2 * space.xxl, gap: space.lg, paddingBottom: space.xxl },
});
