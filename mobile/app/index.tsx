import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { type ImageSourcePropType, type NativeScrollEvent, type NativeSyntheticEvent, Platform, Pressable, ScrollView, type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import axios from 'axios';
import { useFocusEffect, useRouter } from 'expo-router';
import { ACCESS_TOKEN_KEY } from '../lib/auth';
import api from '../lib/api';
import { deleteItemAsync, getItemAsync } from '../lib/storage';
import { glue, switchLanguage, tr } from '../lib/i18n';
import { setDay } from '../lib/lumiere';
import { useSon } from '../lib/son';
import { PLAIN, shade, tileOf, worldOf } from '../lib/worlds';
import HelpLink from '../components/HelpLink';
import Matiere from '../components/Matiere';
import Revers from '../components/Revers';
import Vitrine, { SHOWCASE } from '../components/Vitrine';
import { Beat, Button, Container, Icon, Settle, TextLink, Title, Wordmark, data, fluid, t, transition, useLayout, useReducedMotion, web, paper } from '../components/ui';
import { color, maxContent, space, typeScale } from '../theme/tokens';

const home = tr.home;
// Les figures de l'accueil : celle de l'exemple, et celles des pièces montrées plus bas.
const SEALS = { cactus: 'q7Zx2LmA9cRt4VeKd0Ws', jumbo: 'Bf1uYp8HnE3_oTgX6iJz', offshore: 'M5rQhC0vS-w7DaUk9NbI' };
const JUMBO = {
    name: 'Royal Oak Extra-Plat', reference: '15202ST.OO.1240ST.01', source: require('../assets/watch/royal-oak.webp') as ImageSourcePropType,
    known: { ratio: 1, x: 0.5, y: 0.398 }, specs: { dial: 'Bleu, « Petite Tapisserie »' }, seal: SEALS.jumbo,
};
const OFFSHORE = {
    name: 'Royal Oak Offshore Chronographe', reference: '26470ST', source: require('../assets/watch/offshore.webp') as ImageSourcePropType,
    known: { ratio: 0.8, x: 0.5, y: 0.5 }, specs: { dial: 'Gris « Méga Tapisserie »' }, seal: SEALS.offshore,
};
// La journée que traverse la page : la lampe entre par la gauche en haut, elle est tombée à droite en bas.
const MORNING = 0.2, EVENING = 0.86;

export default function IndexScreen() {
    const router = useRouter();
    const { compact } = useLayout();
    const [checking, setChecking] = useState(true);
    const [ready, setReady] = useState(false);
    const scroller = useRef<ScrollView>(null);
    const checkY = useRef(0);
    // Le défilement fait passer la journée ; en quittant l'accueil, la lampe reprend l'heure de la personne.
    useFocusEffect(useCallback(() => { setDay(MORNING); return () => setDay(null); }, []));
    const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
        setDay(MORNING + (EVENING - MORNING) * Math.min(1, Math.max(0, contentOffset.y / Math.max(1, contentSize.height - layoutMeasurement.height))));
    };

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
        <ScrollView ref={scroller} onScroll={onScroll} scrollEventThrottle={16}>
            {/* Chaque pièce reste en place pendant que la suivante glisse devant elle, comme un panneau. */}
            <View>
                <Hero
                    onReady={() => setReady(true)}
                    onSignIn={signIn}
                    onCheck={() => scroller.current?.scrollTo({ y: checkY.current, animated: true })}
                />
                <Contents />
            </View>
            <View>
                <Track ready={ready} />
                <Other ready={ready} />
            </View>
            <View onLayout={(e) => { checkY.current = e.nativeEvent.layout.y; }}>
                <Check />
            </View>
            {/* Les photos suivantes attendent que la première soit là : elles ne lui prennent pas le réseau. */}
            <Night ready={ready} />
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
                    <HelpLink />
                    <SoundLink />
                    {Platform.OS === 'web' ? <TextLink label={home.language} onPress={switchLanguage} /> : null}
                </Container>
            </View>
        </ScrollView>
    );
}

/** Les mesures d'une pièce de l'accueil : la montre d'un côté et le texte de l'autre, ou l'un sous l'autre. */
function useRoom(side: 'left' | 'right', text: number, mid = 0.53, level = 0.4614, least = 330) {
    const { width, height, wide, gutter } = useLayout();
    const h = wide ? Math.max(640, height) : Math.max(720, height, text + least);
    const margin = Math.max(gutter, (width - maxContent) / 2);
    const stage = wide ? h : h - text;
    const right = side === 'right';
    const column = Math.min(width * 0.36, 480);
    const x = width * (right ? 0.7 : 0.31);
    // Le relief s'arrête avant le texte.
    const clear = (right ? x - margin - column : width - margin - column - x) - space.lg;
    return {
        width, wide, h, margin, stage,
        at: wide ? { x, y: h * level } : { x: width * 0.5, y: stage * mid },
        ring: wide ? Math.min(h * 0.54, clear) : Math.min(width * 0.56, stage * (1 - mid) - space.sm),
        // Sur mobile, la montre occupe ce que le texte lui laisse : le titre ne passe jamais sur le boîtier.
        tall: wide ? undefined : stage * 1.02,
        // La fenêtre n'éclaire que la montre : le texte se lit à l'ombre.
        quiet: (wide ? (right ? [0.8, -0.6, 0.02, 0.2] : [-0.8, -0.6, -0.78, -0.62]) : [0, -1, -(stage / h) - 0.02, -(stage / h) * 0.8]) as [number, number, number, number],
        // Une pièce plus haute que l'écran se cale sur son bas avant d'être recouverte.
        hold: web({ position: 'sticky', top: Math.min(0, height - h) }),
        column: wide ? { position: 'absolute' as const, top: 0, bottom: 0, justifyContent: 'center' as const, width: column, ...(right ? { left: margin } : { right: margin }) } : { paddingHorizontal: margin, paddingBottom: space.xl },
    };
}

/**
 * La montre arrive de face, puis se retourne : le fond de boîte est l'image de tout le produit. Deux photos de la
 * maison, posées devant un mur que le soleil du matin allume, et qu'on retourne à la main. Dans le mur, en relief,
 * la minuterie de son passeport.
 */
function Hero({ onReady, onSignIn, onCheck }: { onReady: () => void; onSignIn: () => void; onCheck: () => void }) {
    const [text, setText] = useState(352);
    const { compact } = useLayout();
    const { width, wide, h, margin, stage, at, ring, tall, quiet, hold } = useRoom('right', text);
    const reduced = useReducedMotion();
    const [turned, setTurned] = useState(false);
    const [open, setOpen] = useState(false);
    const loaded = useRef(0);
    const touched = useRef(false);

    const onLoad = useCallback(() => {
        loaded.current += 1;
        if (loaded.current === 1) setOpen(true);
        if (loaded.current === 2) onReady();
    }, [onReady]);
    // La lampe s'allume, les index se posent, puis la montre se retourne une fois. Rien ne bouge si on réduit les animations.
    useEffect(() => {
        if (reduced === null || !open) return;
        if (reduced) return setTurned(true);
        const timer = setTimeout(() => { if (!touched.current) setTurned(true); }, 2300);
        return () => clearTimeout(timer);
    }, [reduced, open]);
    const flip = () => { touched.current = true; setTurned((v) => !v); };

    const title = wide ? fluid(width, 42, 3.45, 62) : fluid(width, 32, 8.6, 44);
    return (
        <View style={[{ height: h }, hold]}>
            <Vitrine
                photo={{ source: SHOWCASE.recto, cutout: true }} known={SHOWCASE.face}
                dos={{ source: wide ? SHOWCASE.revers : SHOWCASE.reversPetit, known: SHOWCASE.dos, tall: wide ? Math.min(h * 0.9, width * 0.56) : stage * 0.82 }}
                label={SHOWCASE.label} world={SHOWCASE.world} passport={{ seal: SEALS.cactus }}
                turned={turned} onTurn={flip} control={false} open={open} onLoad={onLoad}
                width={width} height={h} at={at} ring={ring} tall={tall} quiet={quiet}
            />
            <View {...data({ dark: '' })} style={[StyleSheet.absoluteFill, styles.through, { justifyContent: 'space-between' }]}>
                <Container style={styles.nav}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xl }}>
                        <Wordmark tone={color.onDeep} size={22} />
                        {wide ? <SoundLink tone={color.onDeep} /> : null}
                    </View>
                    <TextLink label={home.signIn} tone={color.onDeep} onPress={onSignIn} />
                </Container>
                <View
                    onLayout={wide ? undefined : (e) => setText(e.nativeEvent.layout.height)}
                    style={[styles.through, { paddingLeft: margin, paddingRight: wide ? 0 : margin, paddingBottom: wide ? space.xxl : space.lg, width: wide ? margin + Math.min(width * 0.41, 640) : '100%', gap: compact ? space.md : space.lg }]}
                >
                    <Rise after={200}><Title size={title} tone={color.onDeep}>{home.title}</Title></Rise>
                    <Rise after={420}><Text style={[t.body, { color: color.onDeep, maxWidth: 440 }]}>{home.lead}</Text></Rise>
                    <Rise after={600} style={styles.row}>
                        <Button label={home.verify} variant="light" onPress={onCheck} style={{ flexGrow: compact ? 1 : 0 }} />
                        <Button icon="turn" label={turned ? home.toDial : home.toBack} variant="outlineLight" onPress={flip} style={{ flexGrow: compact ? 1 : 0 }} />
                    </Rise>
                </View>
            </View>
        </View>
    );
}

/** L'arrivée d'une ligne pendant que la lampe s'allume (web, une fois). */
function Rise({ after, children, style }: { after: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
    return <View {...data({ rise: '' })} style={[style, web({ animationDelay: `${after}ms` })]}>{children}</View>;
}

/** Le bruit des crans quand on tourne la montre : coupé tant qu'on ne l'a pas demandé. */
function SoundLink({ tone }: { tone?: string }) {
    const [on, toggle] = useSon();
    if (Platform.OS !== 'web') return null;
    return <TextLink label={on ? home.soundOff : home.soundOn} tone={tone} onPress={toggle} />;
}

/** Un mur nu, éclairé par la lampe, pour poser un fond gravé. */
function Wall({ width, height, tint, power, children }: { width: number; height: number; tint: string; power?: number; children: ReactNode }) {
    return (
        <View {...data({ dark: '' })} style={{ width, height, backgroundColor: shade(tint), overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            <Matiere form="wall" tint={tint} width={width} height={height} power={power} />
            {children}
        </View>
    );
}

/**
 * Ce que contient un passeport : le fond gravé, et ses quatre lignes. Au survol d'une ligne, la lampe vient se tenir
 * au-dessus de sa gravure ; pour le propriétaire, elle s'éteint, puisque son nom n'y est pas.
 */
function Contents() {
    const { width, height, wide, compact, gutter } = useLayout();
    const [lit, setLit] = useState<string | null>(null);
    const wall = wide ? { w: Math.round(width / 2), h: Math.max(680, height) } : { w: width, h: Math.min(width * 1.08, 560) };
    const size = Math.round(Math.min(wall.w * 0.82, wall.h * 0.82, 600));
    return (
        <View {...data({ panel: '' })} style={[styles.panel, { flexDirection: wide ? 'row' : 'column' }]}>
            <Wall width={wall.w} height={wall.h} tint={SHOWCASE.world}>
                <Revers size={size} tint={SHOWCASE.world} seal={SEALS.cactus} house="Audemars Piguet" reference="26585CM.OO.D301VE.01" name="Royal Oak Quantième Perpétuel" label={home.passport.example} state="signed" lit={lit} />
            </Wall>
            <View style={{ flex: wide ? 1 : undefined, justifyContent: 'center', gap: space.lg, padding: gutter, paddingVertical: compact ? space.xxl : wide ? space.xl : space.xxl, maxWidth: wide ? 640 + 2 * gutter : undefined }}>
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
    );
}

/** Une Royal Oak dans la pièce de sa couleur, devant le guillochage de son cadran et la minuterie de son passeport. */
function Room({ piece, side, ready, sticky = false, panel = false, title, body }: {
    piece: typeof JUMBO; side: 'left' | 'right'; ready: boolean; sticky?: boolean; panel?: boolean; title: string; body: string;
}) {
    const [text, setText] = useState(300);
    const { compact } = useLayout();
    const cutout = piece === JUMBO;
    const { width, wide, h, stage, at, ring, quiet, hold, column } = useRoom(side, text, cutout ? 0.46 : 0.5, piece.known.y);
    const [turned, setTurned] = useState(false);
    const world = worldOf(piece.specs);
    const flip = () => setTurned((v) => !v);
    return (
        <View {...(panel ? data({ panel: '' }) : {})} style={[{ height: h }, sticky ? hold : null]}>
            <Vitrine
                photo={ready ? { source: piece.source, cutout } : null} known={piece.known}
                label={`Audemars Piguet ${piece.name}`} world={world} tile={tileOf(piece.specs)}
                passport={{ seal: piece.seal, house: 'Audemars Piguet', reference: piece.reference, name: piece.name, label: home.passport.example }}
                turned={turned && ready} onTurn={flip} control={false}
                width={width} height={h} at={at} ring={ring} quiet={quiet} tall={cutout ? (wide ? undefined : stage * 0.94) : wide ? h * 0.76 : stage * 0.74}
            />
            <View {...data({ dark: '' })} style={[StyleSheet.absoluteFill, styles.through, { justifyContent: 'flex-end' }]}>
                <View onLayout={wide ? undefined : (e) => setText(e.nativeEvent.layout.height)} style={[column, styles.through, { gap: compact ? space.md : space.lg }]}>
                    <Title level={2} size={wide ? fluid(width, 34, 3.1, 42) : typeScale.title} tone={color.onDeep}>{title}</Title>
                    <Text style={[t.body, { color: color.onDeep }]}>{body}</Text>
                    <View style={{ gap: 2 }}>
                        <Text style={[t.body, t.strong, { color: color.onDeep }]}>{glue(piece.name)}</Text>
                        <Text style={[t.small, t.figures, { color: color.onDeep }]}>{piece.reference}</Text>
                    </View>
                    <Button icon="turn" label={turned ? tr.turn.toWatch : tr.turn.toPassport} variant="outlineLight" onPress={flip} style={{ alignSelf: 'flex-start' }} />
                </View>
            </View>
        </View>
    );
}

const Track = ({ ready }: { ready: boolean }) => <Room piece={JUMBO} side="left" ready={ready} sticky title={home.track.title} body={home.track.body} />;
const Other = ({ ready }: { ready: boolean }) => <Room piece={OFFSHORE} side="right" ready={ready} panel title={home.other.title} body={home.other.body} />;

/** L'acheteur : trois étapes dans l'ordre, puis les trois réponses, telles qu'il les lirait. */
function Check() {
    const { width, height, wide, compact, gutter } = useLayout();
    const [picked, setPicked] = useState(0);
    const answer = home.check.answers[picked];
    const margin = Math.max(gutter, (width - maxContent) / 2);
    const wall = wide ? { w: Math.round(width / 2), h: Math.max(820, height) } : { w: width, h: Math.min(width * 1.08, 560) };
    const size = Math.round(Math.min(wall.w * 0.78, wall.h * 0.7, 560));
    const reading = (
        <View accessibilityLiveRegion="polite" style={wide ? styles.under : { minHeight: 125, paddingHorizontal: gutter, paddingTop: space.lg }}>
            <Settle key={answer.state} delay={200}>
                <Text style={[t.body, { color: wide ? color.onDeep : color.ink }]}>{answer.text}</Text>
            </Settle>
        </View>
    );
    return (
        <View style={{ flexDirection: wide ? 'row' : 'column', alignItems: 'stretch', paddingTop: wide ? 0 : space.xxl, paddingBottom: wide ? 0 : space.xl }}>
            <View style={{ flex: wide ? 1 : undefined, justifyContent: 'center', gap: space.xl, paddingLeft: margin, paddingRight: wide ? space.xxl : margin, paddingVertical: wide ? space.xl : 0, paddingBottom: space.xl }}>
                <Title level={2} size={compact ? typeScale.title : typeScale.display}>{home.check.title}</Title>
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
            <View>
                <Wall width={wall.w} height={wall.h} tint={PLAIN} power={0.55}>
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
                    {wide ? reading : null}
                </Wall>
                {wide ? null : reading}
            </View>
        </View>
    );
}

/**
 * Le contrôle du propriétaire, montré par la matière lumineuse : de jour, la montre ne dit que son état ;
 * quand il décide de montrer son histoire, la lampe s'éteint, et la minuterie du mur s'allume.
 */
function Night({ ready }: { ready: boolean }) {
    const [text, setText] = useState(420);
    const { compact } = useLayout();
    const { width, wide, h, at, ring, tall, quiet, column } = useRoom('left', text, 0.53, SHOWCASE.face.y, 380);
    const [open, setOpen] = useState(false);
    // L'œil s'habitue au noir : la nuit vient lentement, le jour revient d'un coup.
    const ms = open ? 1300 : 420;
    return (
        <View style={{ height: h }}>
            <Vitrine
                photo={ready ? { source: SHOWCASE.recto, cutout: true } : null} known={SHOWCASE.face}
                night={{ source: SHOWCASE.nuit, on: open, ms }}
                label={SHOWCASE.label} world={SHOWCASE.world} passport={{ seal: SEALS.cactus }}
                turned={false} width={width} height={h} at={at} ring={ring} tall={tall} quiet={quiet}
            />
            <View {...data({ dark: '' })} style={[StyleSheet.absoluteFill, styles.through, { justifyContent: 'flex-end' }]}>
                <View onLayout={wide ? undefined : (e) => setText(e.nativeEvent.layout.height)} style={[column, { gap: compact ? space.md : space.lg }]}>
                    <Title level={2} size={wide ? fluid(width, 34, 3.1, 42) : typeScale.title} tone={color.onDeep}>{home.night.title}</Title>
                    <Text style={[t.body, { color: color.onDeep }]}>{home.night.body}</Text>
                    <Button
                        label={open ? home.night.hide : home.night.show}
                        variant={open ? 'outlineLight' : 'light'}
                        onPress={() => setOpen((v) => !v)}
                        style={{ alignSelf: 'flex-start' }}
                    />
                    <View accessibilityLiveRegion="polite" style={styles.reading}>
                        <Text style={[t.small, { color: color.onDeep }]}>{open ? home.night.opened : home.night.closed}</Text>
                        <Text style={[t.body, t.medium, { color: open ? color.lume : color.onDeep }, transition('color', 600)]}>{home.night.state}</Text>
                        {/* Les lignes gardent leur place : rien ne saute quand la lumière baisse. */}
                        {home.night.lines.map(([date, label], i) => (
                            <View key={date} aria-hidden={!open} style={[styles.dated, { opacity: open ? 1 : 0 }, transition('opacity', open ? 700 : 200), web({ transitionDelay: open ? `${500 + i * 160}ms` : '0ms' })]}>
                                <Text style={[t.body, t.figures, { width: 96, color: color.lume }]}>{date}</Text>
                                <Text style={[t.body, { color: color.lume, flex: 1 }]}>{label}</Text>
                            </View>
                        ))}
                    </View>
                </View>
            </View>
        </View>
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
        <Container style={{ paddingVertical: compact ? space.xxl : space.xxxl }}>
            <View style={{ gap: space.xl }}>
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
    wait: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: shade(SHOWCASE.world) },
    nav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: space.md },
    // Le texte est posé sur la vitrine : le geste passe à travers, jusqu'à la montre.
    through: { pointerEvents: 'box-none' },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    panel: { ...paper, zIndex: 1 },
    under: { position: 'absolute', left: space.xl, right: space.xl, bottom: space.xl, minHeight: 75, maxWidth: 520 },
    line: { gap: 2, paddingVertical: space.md, borderTopWidth: 1, borderColor: color.hairline },
    answer: { minHeight: 52, justifyContent: 'center', paddingHorizontal: space.md, borderWidth: 1, borderColor: color.slate, marginTop: -1 },
    reading: { gap: space.sm, paddingTop: space.lg, borderTopWidth: 1, borderColor: 'rgba(236,239,238,0.3)', maxWidth: 480 },
    dated: { flexDirection: 'row', gap: space.sm },
    houses: { gap: space.lg, justifyContent: 'space-between', padding: space.lg, backgroundColor: color.card },
    footer: { borderTopWidth: 1, borderColor: color.hairline, paddingVertical: space.lg },
    footerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.lg },
});
