import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { tr } from '../lib/i18n';
import { BackLink, Container, TextLink, Title, Wordmark, paper, t, useLayout } from '../components/ui';
import { color, space, typeScale } from '../theme/tokens';

/** Les situations où l'on se bloque, et comment s'en sortir. Aucun compte n'est nécessaire pour la lire. */
export default function HelpScreen() {
    const router = useRouter();
    const { wide } = useLayout();
    return (
        <ScrollView style={paper} contentContainerStyle={{ paddingBottom: space.xxl }}>
            <Container style={styles.bar}>
                <View><BackLink label={tr.help.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /></View>
                <Wordmark />
            </Container>
            <Container style={{ gap: space.xl, paddingTop: space.lg }}>
                <Title size={wide ? 38 : 30}>{tr.help.title}</Title>
                <View role="list" style={{ maxWidth: 760 }}>
                    {tr.help.items.map((item) => (
                        <View key={item.title} role="listitem" style={styles.item}>
                            <Title level={2} size={typeScale.section}>{item.title}</Title>
                            <Text style={t.body}>{item.text}</Text>
                            {item.action ? <TextLink label={tr.help.recover} onPress={() => router.push('/recover')} style={{ alignSelf: 'flex-start' }} /> : null}
                        </View>
                    ))}
                </View>
            </Container>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 72 },
    item: { gap: space.sm, paddingVertical: space.lg, borderTopWidth: 1, borderColor: color.hairline },
});
