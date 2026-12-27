import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { color, palette, space } from '../theme/tokens';
import { CopyButton, Settle, t } from './ui';

/**
 * Un lien à tendre à quelqu'un : son QR, ce qu'il fait, et le lien lui-même, à copier.
 * Le QR reste encre sur fond clair, de nuit aussi : tous les lecteurs ne lisent pas un QR inversé.
 */
export default function LinkCode({ value, hint, label, copy }: { value: string; hint: string; label: string; copy?: string }) {
    return (
        <Settle style={styles.code}>
            <View accessible accessibilityRole="image" accessibilityLabel={`QR : ${label}`} style={styles.qr}>
                <QRCode value={value} size={200} color={palette.light.ink} backgroundColor={palette.light.card} />
            </View>
            <View style={{ flex: 1, minWidth: 200, gap: space.sm }}>
                <Text style={t.small}>{hint}</Text>
                {/* Le lien, lisible : on peut aussi l'envoyer soi-même. */}
                <Text selectable numberOfLines={1} style={[t.code, { color: color.ink }]}>{value}</Text>
                <View style={{ alignSelf: 'flex-start' }}><CopyButton value={value} what={copy ?? label} /></View>
            </View>
        </Settle>
    );
}

const styles = StyleSheet.create({
    code: { maxWidth: 640, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md },
    qr: { padding: space.md, backgroundColor: palette.light.card },
});
