import { StyleSheet, Text, View } from 'react-native';
import { color, space } from '../theme/tokens';
import { Settle, Title, t, useLayout } from './ui';

/**
 * La réponse de Certis, la même forme sur la vérification, le partage et la carte. Une alerte est un aplat
 * rouge qu'on ne peut pas confondre avec un passeport en règle, même de loin ou sans lire.
 */
export default function Verdict({ tone, title, lines, note }: { tone: 'verified' | 'alarm' | 'neutral'; title: string; lines: string[]; note?: string }) {
    const { wide } = useLayout();
    const alarm = tone === 'alarm';
    const ink = alarm ? color.onSignal : tone === 'verified' ? color.verified : color.ink;
    return (
        <Settle>
            <View accessibilityRole={alarm ? 'alert' : undefined} accessibilityLiveRegion="polite" style={[styles.verdict, alarm ? styles.alarm : null]}>
                <Title size={wide ? 38 : 30} tone={ink}>{title}</Title>
                {lines.map((line, i) => (
                    <Text key={line} style={[t.body, i === 0 ? t.strong : null, { color: alarm ? color.onSignal : color.ink }]}>{line}</Text>
                ))}
                {note ? <Text style={[t.small, alarm ? { color: color.onSignal } : null]}>{note}</Text> : null}
            </View>
        </Settle>
    );
}

const styles = StyleSheet.create({
    verdict: { gap: space.sm },
    alarm: { backgroundColor: color.refusedFill, padding: space.lg, borderRadius: 2 },
});
