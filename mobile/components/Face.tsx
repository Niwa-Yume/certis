import { Image, StyleSheet, Text, View } from 'react-native';
import { tr } from '../lib/i18n';
import { color, space } from '../theme/tokens';
import { t } from './ui';

export type Face = { name: string; title: string | null; photoUrl: string | null };

/** Un visage, pas un système : la personne de la maison qui a émis le passeport. */
export default function FaceLine({ face, house }: { face: Face; house: string }) {
    return (
        <View style={styles.face}>
            {/* Sans photo, le nom suffit : des initiales dans un rond ne sont pas un visage. */}
            {face.photoUrl ? <Image source={{ uri: face.photoUrl }} accessibilityIgnoresInvertColors style={styles.avatar} /> : null}
            <View style={{ flex: 1 }}>
                <Text style={t.body}>
                    {tr.piece.issuedBy} <Text style={t.strong}>{face.name}</Text>
                </Text>
                <Text style={t.small}>{face.title ? `${face.title}, ${house}` : house}</Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    face: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    avatar: { width: 56, height: 56, borderRadius: 28 },
});
