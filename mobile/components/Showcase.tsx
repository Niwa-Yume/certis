import type { ReactNode } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { color, space } from '../theme/tokens';
import { NoPhoto, usePhoto } from './WatchPhoto';
import { Seal, Stamp, useLayout, web } from './ui';

/**
 * La pièce prend toute la place et l'interface s'efface : la photo couvre 55 % du premier écran sur
 * mobile, la moitié gauche sur ordinateur ; le contenu défile à côté ou dessous.
 */
export default function Showcase({ imageUrl, cutout, label, mobileHeight, seal, children }: {
    imageUrl: string | null; cutout: boolean; label: string; mobileHeight?: number; children: ReactNode;
    /** Verdict positif : le sceau se pose une fois sur la photo (immobile si le téléphone demande moins d'animations). */
    seal?: string;
}) {
    const { wide, height, gutter } = useLayout();
    const { photo, onError } = usePhoto(imageUrl, cutout);
    const hero = (
        <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={label}
            style={[styles.hero, wide ? { width: '50%', height: '100%' } : { height: mobileHeight ?? Math.max(360, Math.round(height * 0.55)) }]}
        >
            {photo ? (
                <Image source={photo.source} onError={onError} resizeMode={photo.cutout ? 'contain' : 'cover'} style={StyleSheet.absoluteFill} />
            ) : (
                <NoPhoto />
            )}
            {seal ? (
                <Stamp delay={450} style={[styles.seal, wide ? { right: space.xl, bottom: space.xl } : null]}>
                    <Seal number={seal} size={wide ? 128 : 96} />
                </Stamp>
            ) : null}
        </View>
    );
    const content = <View style={[styles.content, { padding: gutter }]}>{children}</View>;
    return wide ? (
        <View style={[styles.screen, { flexDirection: 'row' }]}>
            {hero}
            {/* Atteignable au clavier, même quand rien n'y est focalisable (axe : scrollable-region-focusable). */}
            <ScrollView style={{ flex: 1 }} tabIndex={0}>{content}</ScrollView>
        </View>
    ) : (
        <ScrollView style={styles.screen} tabIndex={0}>
            {hero}
            {content}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: color.paper },
    hero: { backgroundColor: color.deep, overflow: 'hidden', ...web({ outlineStyle: 'solid', outlineWidth: 1, outlineColor: 'rgba(255,255,255,0.08)', outlineOffset: -1 }) },
    seal: { position: 'absolute', right: space.md, bottom: space.md },
    content: { width: '100%', maxWidth: 560 + 2 * space.xxl, gap: space.lg, paddingBottom: space.xxl },
});
