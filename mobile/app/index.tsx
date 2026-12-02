import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import axios from 'axios';
import { useRouter } from 'expo-router';
import { ACCESS_TOKEN_KEY } from '../lib/auth';
import api from '../lib/api';
import { deleteItemAsync, getItemAsync } from '../lib/storage';
import { SHOWCASE, WatchVisual } from '../components/WatchPhoto';
import { Button, Container, Glow, PieceName, Rise, Seal, Spinner, Stamp, TextLink, Wordmark, fluid, t, useLayout, web } from '../components/ui';
import { color, space } from '../theme/tokens';

// Le parcours d'une pièce, dans l'ordre où elle le vit. Chaque fait vient de l'app, pas d'un chiffre inventé.
const LIFECYCLE = [
    { n: '01', title: 'Inscrite par la maison', text: 'La maison signe le passeport avec sa clé et l’inscrit au registre.' },
    { n: '02', title: 'Remise au client', text: 'Une invitation valable 7 jours. La pièce attend le client dans sa collection.' },
    { n: '03', title: 'Collection et historique', text: 'Les propriétaires successifs et les révisions restent consignés, à leur date.' },
    { n: '04', title: 'Partage vérifié', text: 'Un lien à la durée choisie : 1 heure, 24 heures ou 7 jours. Sans compte pour l’acheteur.' },
    { n: '05', title: 'Cession', text: 'Le nouveau propriétaire scanne un QR depuis son compte, puis accepte la pièce.' },
];

const VALUE = [
    { title: 'Historique daté', text: 'Chaque événement est daté : inscription, remise, révision, cession.' },
    { title: 'Chaque main visible', text: 'Chaque passage de propriétaire reste lisible sur la fiche de la pièce.' },
    { title: 'Vérifiable sans compte', text: 'L’acheteur scanne le QR avec son téléphone et lit le verdict en une seconde.' },
];

// Cas fictif, construit pour illustrer le parcours : maison et pièce inventées, pas de fait réel.
const CASE = [
    { n: '01', title: 'Inscription', text: 'La Maison Orvène inscrit sa pièce au registre. Le passeport est signé avant la remise.' },
    { n: '02', title: 'Remise', text: 'La pièce est remise à sa cliente, qui accepte depuis son compte.' },
    { n: '03', title: 'Révision et polissage', text: 'La pièce entre à l’atelier. La révision et le polissage du boîtier sont consignés à la même date.' },
    { n: '04', title: 'Vol déclaré', text: 'La pièce est volée. Sa propriétaire la déclare : l’alerte apparaît sur le passeport, et toute cession est bloquée.' },
    { n: '05', title: 'Retrouvée', text: 'La pièce est retrouvée. Elle est déclarée retrouvée : la cession redevient possible, et l’histoire garde les deux dates.' },
];

const STEPS = [
    { n: '01', title: 'Le vendeur affiche le QR', text: 'Depuis son compte, sur la fiche de la pièce. Il est valable 60 secondes.' },
    { n: '02', title: 'Vous le scannez', text: 'Avec l’appareil photo de votre téléphone. Aucune application ni aucun compte.' },
    { n: '03', title: 'Certis répond', text: 'Authentique, non confirmée ou impossible à vérifier, avec la marche à suivre.' },
];

export default function IndexScreen() {
    const router = useRouter();
    const { width, height, compact, wide } = useLayout();
    const [checking, setChecking] = useState(true);
    const scroller = useRef<ScrollView>(null);
    const cycleY = useRef(0);
    const buyerY = useRef(0);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            if (!(await getItemAsync(ACCESS_TOKEN_KEY))) return !cancelled && setChecking(false);
            try {
                await api.get('/auth-test');
                if (!cancelled) router.replace('/dashboard');
            } catch (error) {
                if (axios.isAxiosError(error) && error.response?.status === 401) await deleteItemAsync(ACCESS_TOKEN_KEY);
                if (!cancelled) setChecking(false);
            }
        })();
        return () => { cancelled = true; };
    }, [router]);

    if (checking) {
        return (
            <View style={[styles.center, { backgroundColor: color.deep }]}>
                <Spinner size={72} />
            </View>
        );
    }

    // Plafond bas : à 120 px la colonne ne tenait que deux mots par ligne et poussait le bouton sous la ligne de flottaison.
    const title = fluid(width, 40, 4.4, 68);
    const h2 = fluid(width, 40, 5, 72);

    return (
        <ScrollView ref={scroller} style={{ backgroundColor: color.paper }}>
            {/* Vitrine : la montre est le plus grand élément de l'écran, le message la suit. */}
            <View style={[styles.hero, wide && { minHeight: height }]}>
                <Glow cx={compact ? '50%' : '70%'} cy="50%" rx="50%" ry="60%" />
                <Container style={styles.nav}>
                    <Wordmark tone={color.onDeep} size={15} />
                    <TextLink label="Voir le parcours" tone={color.onDeep} onPress={() => scroller.current?.scrollTo({ y: cycleY.current, animated: true })} />
                </Container>
                <Container style={[styles.heroBody, { flexDirection: wide ? 'row' : 'column' }]}>
                    <Rise style={{ flex: wide ? 1.15 : undefined, gap: space.lg, maxWidth: 640 }}>
                        <Text style={t.caps}>
                            <Text style={{ color: color.mist }}>LE PASSEPORT NUMÉRIQUE DES MONTRES</Text>
                        </Text>
                        <PieceName
                            parts={['Chaque montre a une histoire.', 'Certis la rend vérifiable.']}
                            size={title}
                            stacked
                            accent={color.metal}
                            style={{ color: color.onDeep, lineHeight: title * 1.08 }}
                        />
                        <Text style={[t.body, { color: color.mist, maxWidth: 520 }]}>
                            Chaque montre reçoit de sa maison un passeport : qui l’a émise, à qui elle a appartenu, quand elle a été révisée. Avant d’acheter, un scan suffit pour le vérifier, sans compte.
                        </Text>
                        <View style={styles.ctas}>
                            <Button label="Vérifier une montre" variant="light" arrow onPress={() => scroller.current?.scrollTo({ y: buyerY.current, animated: true })} style={{ minWidth: 240 }} />
                            <Button label="Se connecter" variant="outlineLight" onPress={() => router.push('/login')} />
                        </View>
                    </Rise>
                    <View style={{ alignSelf: 'center', alignItems: 'center', flex: wide ? 0.85 : undefined }}>
                        <WatchVisual photo={SHOWCASE} label={SHOWCASE?.label ?? 'Pièce Certis'} width={compact ? 240 : 320} height={compact ? 432 : 560}>
                            <Stamp delay={900} style={{ position: 'absolute', right: compact ? -12 : -28, bottom: compact ? 180 : 120 }}>
                                <Seal number="SPÉCIMEN" size={compact ? 84 : 112} />
                            </Stamp>
                        </WatchVisual>
                    </View>
                </Container>
            </View>

            {/* L'acheteur, juste après la vitrine : c'est ce qu'un non-initié vient faire. */}
            <View onLayout={(e) => { buyerY.current = e.nativeEvent.layout.y; }}>
            <Container style={{ paddingVertical: compact ? 72 : 120, gap: space.xl }}>
                <View style={{ gap: 12, maxWidth: 640 }}>
                    <Text style={t.caps}>VOUS ACHETEZ UNE MONTRE ?</Text>
                    <Text accessibilityRole="header" aria-level={2} maxFontSizeMultiplier={1.3} style={[t.serif, { fontSize: h2, lineHeight: h2 * 1.04 }, web({ textWrap: 'balance' })]}>
                        Vérifiez-la <Text style={[t.italic, { color: color.ink }]}>avant de payer.</Text>
                    </Text>
                </View>
                <View style={styles.steps}>
                    {STEPS.map((s) => (
                        <View key={s.n} style={styles.step}>
                            <Text style={[t.wide, { fontSize: 28, color: color.ink }]}>{s.n}</Text>
                            <Text style={[t.body, t.strong]}>{s.title}</Text>
                            <Text style={[t.body, { color: color.slate }]}>{s.text}</Text>
                        </View>
                    ))}
                </View>
            </Container>
            </View>

            {/* Le parcours : cinq temps, dans l'ordre de la vie d'une pièce. */}
            <View onLayout={(e) => { cycleY.current = e.nativeEvent.layout.y; }}>
                <Container style={{ paddingVertical: compact ? 72 : 120, gap: space.xl }}>
                    <View style={{ gap: 12, maxWidth: 680 }}>
                        <Text style={t.caps}>LA VIE D’UNE PIÈCE</Text>
                        <Text accessibilityRole="header" aria-level={2} maxFontSizeMultiplier={1.3} style={[t.serif, { fontSize: h2, lineHeight: h2 * 1.04 }, web({ textWrap: 'balance' })]}>
                            De la maison à la personne qui <Text style={[t.italic, { color: color.ink }]}>la porte.</Text>
                        </Text>
                    </View>
                    <View style={styles.steps}>
                        {LIFECYCLE.map((s) => (
                            <Rise key={s.n} delay={0} distance={12} style={styles.step}>
                                <Text style={[t.wide, { fontSize: 28, color: color.ink }]}>{s.n}</Text>
                                <Text style={[t.body, t.strong]}>{s.title}</Text>
                                <Text style={[t.body, { color: color.slate }]}>{s.text}</Text>
                            </Rise>
                        ))}
                    </View>
                </Container>
            </View>

            {/* Valeur : ce qui rend une pièce documentée plus facile à transmettre. Pas de chiffre. */}
            <View style={styles.dark}>
                <Container style={{ paddingVertical: compact ? 72 : 120, gap: space.xl }}>
                    <Text accessibilityRole="header" aria-level={2} maxFontSizeMultiplier={1.3} style={[t.serif, { fontSize: h2, lineHeight: h2 * 1.04, color: color.onDeep, maxWidth: 680 }, web({ textWrap: 'balance' })]}>
                        Une pièce documentée se <Text style={[t.italic, { color: color.metal }]}>transmet mieux.</Text>
                    </Text>
                    <View style={styles.steps}>
                        {VALUE.map((v) => (
                            <View key={v.title} style={[styles.step, { borderColor: color.metal }]}>
                                <Text style={[t.body, t.strong, { color: color.onDeep }]}>{v.title}</Text>
                                <Text style={[t.body, { color: color.mist }]}>{v.text}</Text>
                            </View>
                        ))}
                    </View>
                </Container>
            </View>

            {/* Étude de cas fictive : la mention est visible, le cas ne prétend à rien de réel. */}
            <Container style={{ paddingVertical: compact ? 72 : 120, gap: space.lg }}>
                <Text style={t.caps}>ÉTUDE DE CAS · CAS FICTIF</Text>
                <Text accessibilityRole="header" aria-level={2} maxFontSizeMultiplier={1.3} style={[t.serif, { fontSize: h2, lineHeight: h2 * 1.04, maxWidth: 680 }, web({ textWrap: 'balance' })]}>
                    Le parcours d’une pièce, <Text style={[t.italic, { color: color.ink }]}>de l’atelier au vol.</Text>
                </Text>
                <Text style={[t.body, { color: color.slate, maxWidth: 640 }]}>
                    Maison et pièce inventées, pour illustrer la vie d’une pièce du registre.
                </Text>
                <View style={styles.steps}>
                    {CASE.map((s) => (
                        <View key={s.n} style={styles.step}>
                            <Text style={[t.wide, { fontSize: 28, color: color.ink }]}>{s.n}</Text>
                            <Text style={[t.body, t.strong]}>{s.title}</Text>
                            <Text style={[t.body, { color: color.slate }]}>{s.text}</Text>
                        </View>
                    ))}
                </View>
            </Container>

            <View style={styles.footer}>
                <Container>
                    <Text style={t.small}>
                        Certis atteste l’intégrité de l’enregistrement d’une pièce. Il ne remplace pas l’expertise physique d’un revendeur agréé.
                    </Text>
                </Container>
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    hero: { backgroundColor: color.deep, overflow: 'hidden' },
    nav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14 },
    heroBody: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: space.xxl, paddingTop: space.lg, paddingBottom: 72 },
    ctas: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
    steps: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
    step: { flexGrow: 1, flexBasis: 220, gap: 10, paddingTop: space.lg, borderTopWidth: 1, borderColor: color.ink },
    dark: { backgroundColor: color.deep },
    caseBox: { borderWidth: 1, borderStyle: 'dashed', borderColor: color.hairline, padding: space.xl, gap: space.sm, maxWidth: 680 },
    footer: { borderTopWidth: 1, borderColor: color.hairline, paddingVertical: space.lg },
});
