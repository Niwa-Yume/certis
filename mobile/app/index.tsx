import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, type ImageSourcePropType, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import axios from 'axios';
import { useRouter } from 'expo-router';
import { ACCESS_TOKEN_KEY } from '../lib/auth';
import api from '../lib/api';
import { deleteItemAsync, getItemAsync } from '../lib/storage';
import { glue, switchLanguage, tr } from '../lib/i18n';
import Minuterie from '../components/Minuterie';
import Revers from '../components/Revers';
import { SHOWCASE } from '../components/Vitrine';
import { Beat, Button, Container, Icon, Settle, TextLink, Title, Wordmark, data, fluid, t, transition, useLayout, useReducedMotion, web } from '../components/ui';
import { color, maxContent, space, typeScale } from '../theme/tokens';

const home = tr.home;
// Les figures de l'accueil : celle de l'exemple, et celles des trois pièces montrées plus bas.
const SEALS = { cactus: 'q7Zx2LmA9cRt4VeKd0Ws', jumbo: 'Bf1uYp8HnE3_oTgX6iJz', offshore: 'M5rQhC0vS-w7DaUk9NbI' };
const TURN = 'cubic-bezier(.55,0,.15,1)';
// Le bracelet s'éteint sous la barre, et avant le titre sur mobile. Le boîtier, lui, reste entier.
const mask = (gradient: string) => web({ maskImage: gradient, WebkitMaskImage: gradient });
const STRAP = { wide: mask('linear-gradient(transparent 4%, #000 17%)'), narrow: mask('linear-gradient(transparent 4%, #000 17%, #000 80%, transparent 92%)') };

export default function IndexScreen() {
    const router = useRouter();
    const { compact } = useLayout();
    const [checking, setChecking] = useState(true);
    const [ready, setReady] = useState(false);
    const scroller = useRef<ScrollView>(null);
    const checkY = useRef(0);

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
            <View style={styles.wait}>
                <Beat size={40} tone={color.onDeep} />
            </View>
        );
    }

    const signIn = () => router.push('/login');
    return (
        <ScrollView ref={scroller} style={{ backgroundColor: color.paper }}>
            <Hero
                onReady={() => setReady(true)}
                onSignIn={signIn}
                onCheck={() => scroller.current?.scrollTo({ y: checkY.current, animated: true })}
            />
            <Contents />
            <View onLayout={(e) => { checkY.current = e.nativeEvent.layout.y; }}>
                <Check />
            </View>
            {/* Les photos suivantes attendent que la première soit là : elles ne lui prennent pas le réseau. */}
            <Night ready={ready} />
            <Tracks ready={ready} />
            <Limits />

            <Container style={{ paddingBottom: compact ? space.xxl : space.xxxl }}>
                <View style={[styles.houses, { flexDirection: compact ? 'column' : 'row' }]}>
                    <View style={{ flex: compact ? undefined : 1, gap: space.sm, maxWidth: 620 }}>
                        <Title level={2} size={typeScale.section}>{home.houses.title}</Title>
                        <Text style={[t.body, { color: color.slate }]}>{home.houses.body}</Text>
                    </View>
                    <Button label={home.houses.action} variant="secondary" onPress={signIn} style={{ alignSelf: compact ? 'flex-start' : 'center' }} />
                </View>
            </Container>

            <View style={styles.footer}>
                <Container style={styles.footerRow}>
                    <Wordmark />
                    <Text style={[t.small, { flexShrink: 1, flexBasis: 460, flexGrow: 1 }]}>{home.disclaimer}</Text>
                    {Platform.OS === 'web' ? <TextLink label={home.language} onPress={switchLanguage} /> : null}
                </Container>
            </View>
        </ScrollView>
    );
}

/**
 * La montre arrive de face, puis se retourne : le fond de boîte est l'image de tout le produit. Deux photos
 * de la maison, calées sur le même axe ; chacune tourne d'un demi-tour et la perspective fait le reste.
 */
function Hero({ onReady, onSignIn, onCheck }: { onReady: () => void; onSignIn: () => void; onCheck: () => void }) {
    const { width, height, wide, compact, gutter } = useLayout();
    const reduced = useReducedMotion();
    const [turned, setTurned] = useState(false);
    const loaded = useRef(0);
    const touched = useRef(false);

    const onLoad = useCallback(() => {
        loaded.current += 1;
        if (loaded.current === 2) onReady();
    }, [onReady]);
    // Un demi-tour, une fois, le temps de reconnaître la montre. Immobile si l'utilisateur réduit les animations.
    useEffect(() => {
        if (reduced === null) return;
        if (reduced) return setTurned(true);
        const timer = setTimeout(() => { if (!touched.current) setTurned(true); }, 1300);
        return () => clearTimeout(timer);
    }, [reduced]);

    const h = wide ? Math.max(620, height) : Math.max(700, height);
    // Sur mobile, la montre occupe ce que le texte lui laisse : le titre ne passe jamais sur le boîtier.
    const [text, setText] = useState(352);
    const stage = h - text;
    // Le centre du cadran et celui du fond, au même point de l'écran.
    const axis = wide ? { x: width * 0.7, y: h * 0.5 } : { x: width * 0.52, y: stage * 0.54 };
    const back = wide ? Math.max(h * 1.2, width * 0.72) : stage * 1.06;
    const front = wide ? h * 1.16 : stage * 1.08;
    const face = (img: { w: number; h: number; cx: number; cy: number }, rotate: string) => [
        { position: 'absolute' as const, width: img.w, height: img.h, left: axis.x - img.w * img.cx, top: axis.y - img.h * img.cy, backfaceVisibility: 'hidden' as const },
        { transform: [{ perspective: 2200 }, { rotateY: rotate }] },
        web({ transformOrigin: `${img.cx * 100}% ${img.cy * 100}%` }),
        reduced ? null : transition('transform', 1200, TURN),
    ];
    // La même marge que les sections suivantes.
    const margin = Math.max(gutter, (width - maxContent) / 2);
    const title = wide ? fluid(width, 42, 3.45, 62) : fluid(width, 32, 8.6, 44);

    return (
        <View {...data({ dark: '' })} style={[styles.hero, { height: h }]}>
            <View accessible accessibilityRole="image" accessibilityLabel={SHOWCASE.label} style={StyleSheet.absoluteFill}>
                <View style={face({ w: back * 1.5, h: back, cx: 0.5, cy: 0.49 }, turned ? '0deg' : '180deg')}>
                    <Image source={wide ? SHOWCASE.revers : SHOWCASE.reversPetit} onLoad={onLoad} style={styles.fill} resizeMode="cover" />
                </View>
                <View style={face({ w: front * 0.687, h: front, cx: 0.5, cy: 0.4614 }, turned ? '-180deg' : '0deg')}>
                    <Image source={SHOWCASE.recto} onLoad={onLoad} style={[styles.fill, wide ? STRAP.wide : STRAP.narrow]} resizeMode="cover" />
                </View>
            </View>

            <Container style={styles.nav}>
                <Wordmark tone={color.onDeep} size={22} />
                <TextLink label={home.signIn} tone={color.onDeep} onPress={onSignIn} />
            </Container>

            <View
                onLayout={wide ? undefined : (e) => setText(e.nativeEvent.layout.height)}
                style={[styles.heroText, { paddingLeft: margin, paddingRight: wide ? 0 : margin, paddingBottom: wide ? space.xxl : space.lg, width: wide ? margin + Math.min(width * 0.41, 640) : '100%', gap: compact ? space.md : space.lg, pointerEvents: 'box-none' }]}
            >
                <Title size={title} tone={color.onDeep}>{home.title}</Title>
                <Text style={[t.body, { color: color.mist, maxWidth: 440 }]}>{home.lead}</Text>
                <View style={styles.row}>
                    <Button label={home.verify} variant="light" onPress={onCheck} style={{ flexGrow: compact ? 1 : 0 }} />
                    <Button
                        icon="turn"
                        label={turned ? home.toDial : home.toBack}
                        variant="outlineLight"
                        onPress={() => { touched.current = true; setTurned((v) => !v); }}
                        style={{ flexGrow: compact ? 1 : 0 }}
                    />
                </View>
            </View>
        </View>
    );
}

/**
 * Ce que contient un passeport : le fond gravé, et ses quatre lignes. Au survol d'une ligne, sa gravure reste
 * éclairée et le reste s'efface ; pour le propriétaire, tout s'efface, puisque son nom n'y est pas.
 */
function Contents() {
    const { width, wide, compact } = useLayout();
    const [lit, setLit] = useState<string | null>(null);
    const size = wide ? 480 : Math.min(width - 2 * space.lg, 420);
    return (
        <Container style={{ paddingVertical: compact ? space.xxl : space.xxxl }}>
            <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 96 : space.xl, alignItems: wide ? 'center' : 'stretch' }}>
                <View {...data({ dark: '' })} style={[styles.plate, { width: wide ? 560 : '100%', height: wide ? 620 : size + 32 }]}>
                    <Revers size={size - (compact ? 24 : 0)} seal={SEALS.cactus} house="Audemars Piguet" reference="26585CM.OO.D301VE.01" name="Royal Oak Quantième Perpétuel" label={home.passport.example} state="signed" lit={lit} />
                </View>
                <View style={{ flex: wide ? 1 : undefined, gap: space.lg }}>
                    <Title level={2} size={compact ? typeScale.title : 36}>{home.passport.title}</Title>
                    <Text style={[t.body, { color: color.slate }]}>{home.passport.body}</Text>
                    <View role="list">
                        {home.passport.rows.map((row) => (
                            <View key={row.key} role="listitem" style={styles.line} onPointerEnter={() => setLit(row.key)} onPointerLeave={() => setLit(null)}>
                                <Text style={[t.body, t.strong]}>{row.title}</Text>
                                <Text style={[t.body, { color: color.slate }]}>{row.text}</Text>
                            </View>
                        ))}
                    </View>
                </View>
            </View>
        </Container>
    );
}

/** L'acheteur : trois étapes dans l'ordre, puis les trois réponses, telles qu'il les lirait. */
function Check() {
    const { width, wide, compact } = useLayout();
    const [picked, setPicked] = useState(0);
    const answer = home.check.answers[picked];
    const size = wide ? 460 : Math.min(width - 2 * space.lg - 32, 400);
    return (
        <View style={{ backgroundColor: color.card }}>
            <Container style={{ paddingVertical: compact ? space.xxl : space.xxxl, gap: compact ? space.xl : space.xxl }}>
                <Title level={2} size={compact ? typeScale.title : typeScale.display}>{home.check.title}</Title>
                <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 96 : space.xl, alignItems: 'stretch' }}>
                    <View style={{ flex: wide ? 1 : undefined, gap: space.lg }}>
                        <View role="list" style={{ gap: space.lg }}>
                            {home.check.steps.map((step, i) => (
                                <View key={step.title} role="listitem" style={{ flexDirection: 'row', gap: space.md }}>
                                    <Text style={[t.section, t.figures, { width: 28 }]}>{i + 1}</Text>
                                    <View style={{ flex: 1, gap: 2 }}>
                                        <Text style={[t.body, t.strong]}>{step.title}</Text>
                                        <Text style={[t.body, { color: color.slate }]}>{step.text}</Text>
                                    </View>
                                </View>
                            ))}
                        </View>
                        <View accessibilityRole="radiogroup" accessibilityLabel={home.check.steps[2].title} style={{ marginLeft: compact ? 0 : 44 }}>
                            {home.check.answers.map((a, i) => (
                                <Pressable
                                    key={a.state}
                                    accessibilityRole="radio"
                                    aria-checked={i === picked}
                                    onPress={() => setPicked(i)}
                                    style={(s) => [styles.answer, { backgroundColor: i === picked ? color.ink : (s as { hovered?: boolean }).hovered ? color.hover : 'transparent' }, transition('background-color')]}
                                >
                                    <Text style={[t.body, t.medium, { color: i === picked ? color.paper : color.ink }]}>{a.label}</Text>
                                </Pressable>
                            ))}
                        </View>
                    </View>
                    <View {...data({ dark: '' })} style={[styles.plate, { width: wide ? 600 : '100%', padding: compact ? space.md : space.xl, gap: space.lg }]}>
                        <Revers
                            key={answer.state}
                            size={size}
                            seal={SEALS.cactus}
                            house="Audemars Piguet"
                            reference="26585CM.OO.D301VE.01"
                            state={answer.state}
                            draw={answer.state !== 'broken'}
                            name={answer.label}
                            label={home.passport.example}
                        />
                        <View accessibilityLiveRegion="polite" style={{ minHeight: compact ? 125 : 75, maxWidth: 460 }}>
                            <Settle key={answer.state} delay={200}>
                                <Text style={[t.body, { color: color.onDeep }]}>{answer.text}</Text>
                            </Settle>
                        </View>
                    </View>
                </View>
            </Container>
        </View>
    );
}

/**
 * Le contrôle du propriétaire, montré par la matière lumineuse : de jour, la montre ne dit que son état ;
 * quand il décide de montrer son histoire, la lumière baisse et ce qui était inscrit apparaît.
 */
function Night({ ready }: { ready: boolean }) {
    const { width, wide, compact } = useLayout();
    const [open, setOpen] = useState(false);
    const h = wide ? 860 : Math.min(560, width * 1.24);
    const w = h * 0.687;
    // L'œil s'habitue au noir : la nuit vient lentement, le jour revient d'un coup.
    const fade = transition('opacity', open ? 1100 : 380, 'cubic-bezier(.4,0,.2,1)');
    const layer = (source: ImageSourcePropType, visible: boolean) => (
        <Image source={source} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: w, height: h, opacity: visible ? 1 : 0 }, fade]} />
    );
    return (
        <View {...data({ dark: '' })} style={[{ backgroundColor: open ? '#050404' : '#1C120D', overflow: 'hidden' }, transition('background-color', open ? 1100 : 380)]}>
            <Container style={{ flexDirection: wide ? 'row' : 'column', alignItems: 'center', gap: wide ? 72 : space.xl, paddingBottom: wide ? 0 : space.xxl }}>
                <View accessible accessibilityRole="image" accessibilityLabel={SHOWCASE.label} style={{ width: w, height: h, marginLeft: wide ? -40 : 0 }}>
                    {ready ? layer(SHOWCASE.recto, true) : null}
                    {ready ? <View style={[StyleSheet.absoluteFill, { backgroundColor: '#050404', opacity: open ? 1 : 0 }, fade]} /> : null}
                    {ready ? layer(SHOWCASE.nuit, open) : null}
                </View>
                <View style={{ flex: wide ? 1 : undefined, width: wide ? undefined : '100%', gap: space.lg }}>
                    <Title level={2} size={compact ? typeScale.title : typeScale.display} tone={color.onDeep}>{home.night.title}</Title>
                    <Text style={[t.body, { color: color.mist, maxWidth: 480 }]}>{home.night.body}</Text>
                    <Button
                        label={open ? home.night.hide : home.night.show}
                        variant={open ? 'outlineLight' : 'light'}
                        onPress={() => setOpen((v) => !v)}
                        style={{ alignSelf: 'flex-start' }}
                    />
                    <View accessibilityLiveRegion="polite" style={styles.reading}>
                        <Text style={[t.small, { color: color.mist }]}>{open ? home.night.opened : home.night.closed}</Text>
                        <Text style={[t.body, t.medium, { color: open ? color.lume : color.onDeep }, transition('color', 600)]}>{home.night.state}</Text>
                        {/* Les lignes gardent leur place : rien ne saute quand la lumière baisse. */}
                        {home.night.lines.map(([at, label], i) => (
                            <View key={at} aria-hidden={!open} style={[styles.dated, { opacity: open ? 1 : 0 }, transition('opacity', open ? 700 : 200), web({ transitionDelay: open ? `${500 + i * 160}ms` : '0ms' })]}>
                                <Text style={[t.body, t.figures, { width: 96, color: color.lume }]}>{at}</Text>
                                <Text style={[t.body, { color: color.lume, flex: 1 }]}>{label}</Text>
                            </View>
                        ))}
                    </View>
                </View>
            </Container>
        </View>
    );
}

const PIECES = [
    { key: 'jumbo', name: 'Royal Oak Extra-Plat', reference: '15202ST.OO.1240ST.01', source: require('../assets/watch/royal-oak.webp'), world: '#0D1724', seal: SEALS.jumbo },
    { key: 'cactus', name: 'Royal Oak Quantième Perpétuel « Cactus Jack »', reference: '26585CM.OO.D301VE.01', source: SHOWCASE.recto, world: '#1C120D', seal: SEALS.cactus, macro: true },
    { key: 'offshore', name: 'Royal Oak Offshore Chronographe', reference: '26470ST', source: require('../assets/watch/offshore.webp'), world: '#16191B', seal: SEALS.offshore },
];

/** Trois montres et leur minuterie : la figure se compare d'un coup d'œil, comme deux cadrans côte à côte. */
function Tracks({ ready }: { ready: boolean }) {
    const { width, wide, compact, gutter } = useLayout();
    const inner = Math.min(width - 2 * gutter, 1240);
    const w = wide ? Math.floor((inner - 2 * space.md) / 3) : compact ? inner : Math.floor((inner - space.md) / 2);
    const h = compact ? Math.round(w * 1.1) : Math.round(w * 1.24);
    return (
        <Container style={{ paddingVertical: compact ? space.xxl : space.xxxl, gap: compact ? space.xl : space.xxl }}>
            <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 96 : space.md }}>
                <Title level={2} size={compact ? typeScale.title : typeScale.display} style={{ flex: wide ? 1 : undefined }}>{home.track.title}</Title>
                <Text style={[t.body, { color: color.slate, flex: wide ? 1 : undefined }]}>{home.track.body}</Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md, rowGap: space.xl }}>
                {PIECES.map((p) => (
                    <View key={p.key} style={{ width: w, gap: space.md }}>
                        <View accessible accessibilityRole="image" accessibilityLabel={`Audemars Piguet ${p.name}`} style={{ height: h, backgroundColor: p.world, overflow: 'hidden' }}>
                            {ready ? <Image source={p.source} resizeMode="cover" style={p.macro ? { position: 'absolute', width: w * 1.72, height: (w * 1.72) / 0.687, left: w * -0.36, top: h / 2 - (w * 1.72 * 0.4614) / 0.687 } : styles.fill} /> : null}
                        </View>
                        <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
                            <Minuterie seal={p.seal} size={compact ? 104 : 128} tone={color.ink} />
                            <View style={{ flex: 1, gap: 2 }}>
                                <Text style={[t.body, t.strong]}>{glue(p.name)}</Text>
                                <Text style={[t.small, t.figures]}>{p.reference}</Text>
                            </View>
                        </View>
                    </View>
                ))}
            </View>
        </Container>
    );
}

/** Ce que Certis garantit, et ce qu'il laisse à l'horloger. */
function Limits() {
    const { wide, compact } = useLayout();
    const column = (title: string, items: string[], icon: 'check' | 'close') => (
        <View style={{ flex: wide ? 1 : undefined, gap: space.md }}>
            <Title level={3} size={typeScale.section}>{title}</Title>
            <View role="list" style={{ gap: space.md }}>
                {items.map((item) => (
                    <View key={item} role="listitem" style={{ flexDirection: 'row', gap: space.md }}>
                        <View style={{ paddingTop: 3 }}><Icon name={icon} size={18} tone={icon === 'check' ? color.verified : color.slate} weight={2} /></View>
                        <Text style={[t.body, { flex: 1 }]}>{item}</Text>
                    </View>
                ))}
            </View>
        </View>
    );
    return (
        <Container style={{ paddingBottom: compact ? space.xxl : space.xxxl }}>
            <View style={{ gap: space.xl, borderTopWidth: 1, borderColor: color.ink, paddingTop: compact ? space.lg : space.xl }}>
                <Title level={2} size={compact ? typeScale.title : 36}>{home.limits.title}</Title>
                <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 96 : space.xl }}>
                    {column(home.limits.yes, home.limits.proves, 'check')}
                    {column(home.limits.no, home.limits.doesNot, 'close')}
                </View>
                <Text style={[t.body, { color: color.slate, maxWidth: 680 }]}>{home.limits.independent}</Text>
            </View>
        </Container>
    );
}

const styles = StyleSheet.create({
    wait: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000000' },
    // Le noir des photos de la maison : leurs bords ne se voient pas.
    hero: { backgroundColor: '#000000', overflow: 'hidden', justifyContent: 'space-between' },
    fill: { width: '100%', height: '100%' },
    nav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: space.md },
    heroText: { alignSelf: 'flex-start' },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    plate: { backgroundColor: '#1C120D', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    line: { gap: 2, paddingVertical: space.md, borderTopWidth: 1, borderColor: color.hairline },
    answer: { minHeight: 52, justifyContent: 'center', paddingHorizontal: space.md, borderWidth: 1, borderColor: color.slate, marginTop: -1 },
    reading: { gap: space.sm, paddingTop: space.lg, borderTopWidth: 1, borderColor: 'rgba(236,239,238,0.22)', maxWidth: 480 },
    dated: { flexDirection: 'row', gap: space.sm },
    houses: { gap: space.lg, justifyContent: 'space-between', padding: space.lg, backgroundColor: color.card },
    footer: { borderTopWidth: 1, borderColor: color.hairline, paddingVertical: space.lg },
    footerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.lg },
});
