import { type ReactNode, useId, useMemo, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Path, Text as SvgText, TextPath } from 'react-native-svg';
import { glue } from '../lib/i18n';
import { useLamp } from '../lib/lumiere';
import { matterAvailable } from '../lib/matiere';
import { PLAIN } from '../lib/worlds';
import { color, font, motion } from '../theme/tokens';
import Matiere, { LUME } from './Matiere';
import Minuterie, { LENGTHS, ticksOf } from './Minuterie';
import { Beat, Sign, data, t, transition } from './ui';

export type ReversState = 'signed' | 'verified' | 'stolen' | 'broken' | 'checking' | 'waiting';

// Signature qui ne concorde plus : il n'y a pas de figure à montrer, seulement une figure qui ne se referme pas.
export const BROKEN = 'dK3vPq8LzR1mXw7TbYc2';
const ALARM = '#FF8F8F';

const TONE: Record<ReversState, string> = {
    signed: color.onDeep,
    verified: color.lume,
    stolen: color.alarm,
    broken: color.alarm,
    checking: color.mist,
    waiting: color.mist,
};

/** Ce que fait la lampe pour dire l'état : pleine sur un passeport signé, basse quand la matière lumineuse répond. */
const LIGHT: Record<ReversState, { power: number; glowing: number }> = {
    signed: { power: 1, glowing: 0 },
    verified: { power: 0.46, glowing: 1 },
    stolen: { power: 0.4, glowing: 1 },
    broken: { power: 0.4, glowing: 1 },
    checking: { power: 0.95, glowing: 0 },
    waiting: { power: 0.62, glowing: 0 },
};

const RIM = 1.055; // le chanfrein dépasse de la minuterie, comme dans lib/matiere.ts
// La lampe tenue au-dessus de la gravure qu'on lit : la maison en haut, la pièce en bas.
const OVER: Record<string, { x: number; y: number }> = { house: { x: 0.12, y: -1 }, piece: { x: -0.12, y: 1 }, signature: { x: -1, y: -0.3 } };

/**
 * Le passeport, usiné comme un fond de boîte : la minuterie de sa signature creusée en périphérie, la maison et
 * la référence gravées en arc, le nom de la pièce et l'état au centre. Décoratif pour un lecteur d'écran : tout ce
 * qu'il porte est écrit dans la page.
 */
export default function Revers({ size, seal, house, reference, name, label, state = 'signed', draw = false, delay = 0, lit, tint = PLAIN, turning = false, children }: {
    size: number; seal?: string | null; house?: string; reference?: string; name?: string; label?: string;
    state?: ReversState; draw?: boolean; delay?: number; tint?: string;
    /** La gravure que la lampe éclaire pendant qu'on lit sa ligne ('house', 'piece', 'signature') ; `owner` l'éteint. */
    lit?: string | null;
    /** Au verso d'une pièce : c'est la vitrine qui porte l'ombre et l'inclinaison. */
    turning?: boolean; children?: ReactNode;
}) {
    const id = 'arc' + useId().replace(/[^a-zA-Z0-9]/g, '');
    const matter = matterAvailable();
    const tone = TONE[state];
    // Sous 200 px, la gravure en arc ne se lit plus : il ne reste que la figure et le signe.
    const full = size >= 200;
    const radius = size / 2 / RIM;
    const ticks = useMemo(() => ticksOf(seal).map((l) => (seal ? LENGTHS[l] : 0)), [seal]);
    const hidden = (key: string) => Boolean(lit) && lit !== key;
    const dim = (key: string) => [{ opacity: hidden(key) ? 0.3 : 1 }, transition('opacity', 320)];
    const engraved = (text: string, path: string, key: string) => {
        const shared = { fontFamily: font.large, fontSize: Math.min(3.7, 142 / text.length), textAnchor: 'middle' as const };
        const on = hidden(key) ? 0.3 : 1;
        return (
            <>
                {/* Le creux d'abord, décalé d'un cheveu, puis le fond laqué : la lettre est taillée, pas posée. */}
                <SvgText {...shared} fill="#000" fillOpacity={0.55 * on} dy={-0.22}><TextPath href={`#${path}`} startOffset="50%">{text}</TextPath></SvgText>
                <SvgText {...shared} fill={color.onDeep} fillOpacity={on}><TextPath href={`#${path}`} startOffset="50%">{text}</TextPath></SvgText>
            </>
        );
    };
    const { power, glowing } = LIGHT[state];
    // Rien n'est confirmé : la maison et la référence ne sont plus gravées.
    const broken = state === 'broken';

    const face = (
        <View style={[styles.disc, { width: size, height: size, borderRadius: size / 2, backgroundColor: tint }]}>
            {matter ? (
                <Matiere
                    form="back" width={size} height={size} radius={radius} tint={tint} ticks={ticks}
                    power={lit === 'owner' ? 0.12 : power} glowing={lit === 'signature' ? 1 : glowing}
                    glow={state === 'stolen' || state === 'broken' ? ALARM : LUME} beating={state === 'verified' || lit === 'signature'}
                    broken={broken ? 1 : 0} drawn={state === 'waiting' ? 0 : 60} draw={draw} delay={delay}
                    duration={draw ? motion.draw : 640} orbit={state === 'checking'} from={lit ? OVER[lit] : null} grain={0.022}
                />
            ) : null}
            <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
                <Defs>
                    <Path id={`${id}a`} d="M17 50A33 33 0 0 1 83 50" />
                    <Path id={`${id}b`} d="M14.6 50A35.4 35.4 0 0 0 85.4 50" />
                </Defs>
                {full && !matter ? (
                    <>
                        <Circle cx={50} cy={50} r={38.6} fill="none" stroke={color.mist} strokeOpacity={0.4} strokeWidth={0.25} />
                        <Circle cx={50} cy={50} r={29.8} fill="none" stroke={color.mist} strokeOpacity={0.4} strokeWidth={0.25} />
                    </>
                ) : null}
                {full && house && !broken ? engraved(house, `${id}a`, 'house') : null}
                {full && reference && !broken ? engraved(reference, `${id}b`, 'piece') : null}
            </Svg>
            {matter ? null : (
                <View style={[StyleSheet.absoluteFill, styles.center]}>
                    <Minuterie seal={seal} size={size / RIM} tone={tone} mode={state === 'broken' ? 'break' : draw ? 'draw' : 'still'} delay={delay} quiet={Boolean(lit) && lit !== 'signature'} />
                </View>
            )}
            <View style={[StyleSheet.absoluteFill, styles.center]}>
                {children ?? (
                    <View style={{ width: size * 0.47, alignItems: 'center', gap: size * 0.032 }}>
                        {state === 'checking' ? <Beat size={Math.max(28, size * 0.12)} tone={color.onDeep} /> : <Sign size={Math.max(18, size * (full ? 0.072 : 0.3))} tone={tone} />}
                        {full && name ? (
                            <Text numberOfLines={3} style={[dim('piece'), t.large, styles.cut, { color: color.onDeep, textAlign: 'center', fontSize: Math.max(14, size * 0.04), lineHeight: Math.max(18, size * 0.051) }]}>{glue(name)}</Text>
                        ) : null}
                        {full && label ? (
                            <Text numberOfLines={2} style={[t.small, t.medium, { color: state === 'signed' ? color.onDeep : tone, textAlign: 'center' }]}>{label}</Text>
                        ) : null}
                    </View>
                )}
            </View>
        </View>
    );
    if (turning) return <View aria-hidden>{face}</View>;
    return <Ground size={size}>{face}</Ground>;
}

/** Ce qui tient un fond devant son mur : son ombre, qui suit la lampe. */
export function Ground({ size, children }: { size: number; children: ReactNode }) {
    const ref = useRef<View>(null);
    useLamp((l) => {
        const el = ref.current as unknown as HTMLElement | null;
        el?.style?.setProperty?.('--sx', `${((-l.x / l.raise) * size * 0.034).toFixed(1)}px`);
        el?.style?.setProperty?.('--sy', `${((-l.y / l.raise) * size * 0.034).toFixed(1)}px`);
        el?.style?.setProperty?.('--lean-x', `${(-l.tiltY * 3.2).toFixed(2)}deg`);
        el?.style?.setProperty?.('--lean-y', `${(l.tiltX * 4.2).toFixed(2)}deg`);
    });
    return (
        <View ref={ref} aria-hidden style={{ width: size, height: size }}>
            <View {...data({ shade: 'disc' })} style={{ position: 'absolute', left: -size * 0.05, top: -size * 0.05, width: size * 1.1, height: size * 1.1 }} />
            {children}
        </View>
    );
}

const styles = StyleSheet.create({
    disc: { overflow: 'hidden' },
    center: { alignItems: 'center', justifyContent: 'center' },
    cut: { textShadowColor: 'rgba(0,0,0,0.55)', textShadowOffset: { width: 0, height: -1 }, textShadowRadius: 0 },
});
