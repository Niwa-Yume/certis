import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import axios from 'axios';
import { useRouter } from 'expo-router';
import { ACCESS_TOKEN_KEY } from '../lib/auth';
import api from '../lib/api';
import { deleteItemAsync, getItemAsync } from '../lib/storage';
import { switchLanguage, tr } from '../lib/i18n';
import { SHOWCASE, WatchVisual } from '../components/WatchPhoto';
import { Button, Container, Glow, PieceName, Rise, Seal, Spinner, Stamp, TextLink, Wordmark, fluid, t, useLayout } from '../components/ui';
import { color, space, typeScale } from '../theme/tokens';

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

    // Le titre de vitrine est le seul à suivre la largeur (DESIGN.md) ; les titres de section restent sur l'échelle.
    // Plafond bas : à 120 px la colonne ne tenait que deux mots par ligne et poussait le bouton sous la ligne de flottaison.
    const title = fluid(width, 40, 4.4, 68);
    const h2 = wide ? typeScale.display : typeScale.title;
    const section = { paddingVertical: compact ? space.xxl : 120, gap: space.xl };
    const home = tr.home;

    // Mobile : la montre d'abord, plus petite, puis le message ; ordinateur : le message à gauche, la pièce à droite.
    const watch = (
        // Mobile : le haut et le bas de la boîte 5:9 sont fondus dans la vitrine ; on les rentre sous les voisins
        // pour que le bouton reste au-dessus de la ligne de flottaison.
        <View style={{ alignSelf: 'center', alignItems: 'center', flex: wide ? 0.85 : undefined, marginVertical: compact ? -48 : 0 }}>
            <WatchVisual photo={SHOWCASE} label={SHOWCASE?.label ?? 'Certis'} width={compact ? 150 : 320} height={compact ? 270 : 576}>
                <Stamp delay={900} style={{ position: 'absolute', right: compact ? -24 : -28, bottom: compact ? 72 : 120 }}>
                    <Seal number={home.specimen} size={compact ? 72 : 112} />
                </Stamp>
            </WatchVisual>
        </View>
    );

    return (
        <ScrollView ref={scroller} style={{ backgroundColor: color.paper }}>
            {/* Vitrine : la montre est le plus grand élément de l'écran, le message la suit. */}
            <View style={[styles.hero, wide && { minHeight: height }]}>
                <Glow cx={compact ? '50%' : '70%'} cy={compact ? '22%' : '50%'} rx="50%" ry={compact ? '30%' : '60%'} />
                <Container style={styles.nav}>
                    <Wordmark tone={color.onDeep} size={15} />
                    <View style={styles.navLinks}>
                        {Platform.OS === 'web' ? (
                            <TextLink label={home.language} tone={color.mist} onPress={switchLanguage} />
                        ) : null}
                        {compact ? null : (
                            <TextLink label={home.journey} tone={color.onDeep} onPress={() => scroller.current?.scrollTo({ y: cycleY.current, animated: true })} />
                        )}
                    </View>
                </Container>
                <Container style={[styles.heroBody, { flexDirection: wide ? 'row' : 'column', paddingTop: compact ? 0 : space.lg }]}>
                    {wide ? null : watch}
                    <Rise style={{ flex: wide ? 1.15 : undefined, gap: compact ? space.md : space.lg, maxWidth: 640 }}>
                        <Text style={[t.caps, { color: color.mist }]}>{home.kicker}</Text>
                        <PieceName
                            parts={home.title}
                            size={title}
                            stacked
                            accent={color.metal}
                            style={{ color: color.onDeep, lineHeight: title * 1.08 }}
                        />
                        <Text style={[t.body, { color: color.mist, maxWidth: 520 }]}>{home.lead}</Text>
                        <View style={styles.ctas}>
                            <Button label={home.verify} variant="light" arrow onPress={() => scroller.current?.scrollTo({ y: buyerY.current, animated: true })} style={{ minWidth: 240, flexGrow: compact ? 1 : 0 }} />
                            <Button label={home.signIn} variant="outlineLight" onPress={() => router.push('/login')} style={{ flexGrow: compact ? 1 : 0 }} />
                        </View>
                    </Rise>
                    {wide ? watch : null}
                </Container>
            </View>

            {/* L'acheteur, juste après la vitrine : c'est ce qu'un non-initié vient faire. */}
            <View onLayout={(e) => { buyerY.current = e.nativeEvent.layout.y; }}>
                <Container style={section}>
                    <Heading kicker={home.buyer.kicker} parts={home.buyer.title} size={h2} />
                    <Steps items={home.buyer.steps} />
                </Container>
            </View>

            {/* Le parcours : cinq temps, dans l'ordre de la vie d'une pièce. */}
            <View onLayout={(e) => { cycleY.current = e.nativeEvent.layout.y; }} style={styles.band}>
                <Container style={section}>
                    <Heading kicker={home.life.kicker} parts={home.life.title} size={h2} />
                    <Steps items={home.life.steps} />
                </Container>
            </View>

            {/* Valeur : ce qui rend une pièce documentée plus facile à transmettre. Pas de chiffre. */}
            <View style={styles.dark}>
                <Container style={section}>
                    <Heading parts={home.value.title} size={h2} dark />
                    <Steps items={home.value.items} dark numbered={false} />
                </Container>
            </View>

            {/* Étude de cas fictive : la mention est visible, le cas ne prétend à rien de réel. */}
            <Container style={section}>
                <Heading kicker={home.case.kicker} parts={home.case.title} size={h2}>
                    <Text style={[t.body, { color: color.slate, maxWidth: 640 }]}>{home.case.note}</Text>
                </Heading>
                <Steps items={home.case.steps} />
            </Container>

            <View style={styles.footer}>
                <Container style={styles.footerRow}>
                    <Wordmark />
                    <Text style={[t.small, { flexShrink: 1, maxWidth: 640 }]}>{home.disclaimer}</Text>
                </Container>
            </View>
        </ScrollView>
    );
}

/** Le titre d'une section : une étiquette, puis le titre en deux temps, le second en italique. Un h2 par section. */
function Heading({ kicker, parts, size, dark = false, children }: {
    kicker?: string; parts: [string, string]; size: number; dark?: boolean; children?: ReactNode;
}) {
    return (
        <View style={{ gap: 12, maxWidth: 680 }}>
            {kicker ? <Text style={[t.caps, dark && { color: color.mist }]}>{kicker}</Text> : null}
            <PieceName
                parts={parts}
                size={size}
                accent={dark ? color.metal : color.ink}
                style={[{ lineHeight: size * 1.08 }, dark && { color: color.onDeep }]}
                level={2}
            />
            {children}
        </View>
    );
}

/** Des temps numérotés, sous un filet : la même forme pour l'acheteur, la vie d'une pièce et le cas. */
function Steps({ items, dark = false, numbered = true }: { items: { title: string; text: string }[]; dark?: boolean; numbered?: boolean }) {
    return (
        <View style={styles.steps}>
            {items.map((s, i) => (
                <Rise key={s.title} delay={i * 100} distance={12} style={[styles.step, { borderColor: dark ? color.metal : color.ink }]}>
                    {numbered ? <Text style={[t.mono, { color: dark ? color.mist : color.slate }]}>{String(i + 1).padStart(2, '0')}</Text> : null}
                    <Text style={[t.body, t.strong, dark && { color: color.onDeep }]}>{s.title}</Text>
                    <Text style={[t.body, { color: dark ? color.mist : color.slate }]}>{s.text}</Text>
                </Rise>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    hero: { backgroundColor: color.deep, overflow: 'hidden' },
    nav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14 },
    navLinks: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
    heroBody: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl, paddingBottom: space.xxl },
    ctas: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
    steps: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
    step: { flexGrow: 1, flexBasis: 200, gap: space.sm, paddingTop: space.md, borderTopWidth: 1 },
    dark: { backgroundColor: color.deep },
    band: { backgroundColor: color.card, borderTopWidth: 1, borderBottomWidth: 1, borderColor: color.hairline },
    footer: { borderTopWidth: 1, borderColor: color.hairline, paddingVertical: space.lg },
    footerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
});
