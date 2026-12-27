import { type ReactNode, useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Path, Text as SvgText, TextPath } from 'react-native-svg';
import { glue } from '../lib/i18n';
import { color, font } from '../theme/tokens';
import Minuterie from './Minuterie';
import { Beat, Sign, t, transition } from './ui';

export type ReversState = 'signed' | 'verified' | 'stolen' | 'broken' | 'checking' | 'waiting';

// Signature qui ne concorde plus : il n'y a pas de figure à montrer, seulement une figure qui ne se referme pas.
export const BROKEN = 'dK3vPq8LzR1mXw7TbYc2';

const TONE: Record<ReversState, string> = {
    signed: color.onDeep,
    verified: color.lume,
    stolen: color.alarm,
    broken: color.alarm,
    checking: color.groove,
    waiting: color.groove,
};

/**
 * Le passeport, dessiné comme un fond de boîte : la minuterie de sa signature en périphérie, la maison et
 * la référence gravées en arc, le nom de la pièce et l'état au centre. Décoratif pour un lecteur d'écran :
 * tout ce qu'il porte est écrit dans la page.
 */
export default function Revers({ size, seal, house, reference, name, label, state = 'signed', draw = false, delay, lit, children }: {
    size: number; seal?: string | null; house?: string; reference?: string; name?: string; label?: string;
    state?: ReversState; draw?: boolean; delay?: number;
    /** La gravure à laisser éclairée pendant qu'on lit sa ligne ('house', 'piece', 'signature') ; le reste s'efface. */
    lit?: string | null; children?: ReactNode;
}) {
    const id = 'arc' + useId().replace(/[^a-zA-Z0-9]/g, '');
    const tone = TONE[state];
    // Sous 200 px, la gravure en arc ne se lit plus : il ne reste que la figure et le signe.
    const full = size >= 200;
    const dim = (key: string) => [{ opacity: lit && lit !== key ? 0.22 : 1 }, transition('opacity', 240)];
    const engraved = (text: string, path: string, key: string) => (
        <SvgText fill={lit === key ? color.onDeep : color.mist} fillOpacity={lit && lit !== key ? 0.22 : 1} fontFamily={font.large} fontSize={Math.min(3.9, 150 / text.length)} textAnchor="middle">
            <TextPath href={`#${path}`} startOffset="50%">{text}</TextPath>
        </SvgText>
    );
    return (
        <View aria-hidden style={{ width: size, height: size }}>
            <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
                <Defs>
                    <Path id={`${id}a`} d="M15.5 50A34.5 34.5 0 0 1 84.5 50" />
                    <Path id={`${id}b`} d="M12.8 50A37.2 37.2 0 0 0 87.2 50" />
                </Defs>
                {full ? (
                    <>
                        <Circle cx={50} cy={50} r={40.6} fill="none" stroke={color.groove} strokeWidth={0.25} />
                        <Circle cx={50} cy={50} r={31.4} fill="none" stroke={color.groove} strokeWidth={0.25} />
                        {house ? engraved(house, `${id}a`, 'house') : null}
                        {reference ? engraved(reference, `${id}b`, 'piece') : null}
                    </>
                ) : null}
            </Svg>
            <Minuterie seal={seal} size={size} tone={tone} mode={state === 'broken' ? 'break' : draw ? 'draw' : 'still'} delay={delay} quiet={Boolean(lit) && lit !== 'signature'}>
                {children ?? (
                    <View style={{ width: size * 0.5, alignItems: 'center', gap: size * 0.035 }}>
                        {state === 'checking' ? <Beat size={Math.max(28, size * 0.12)} tone={color.onDeep} /> : <Sign size={Math.max(18, size * (full ? 0.075 : 0.3))} tone={tone === color.groove ? color.mist : tone} />}
                        {full && name ? (
                            <Text numberOfLines={3} style={[dim('piece'), t.large, { color: color.onDeep, textAlign: 'center', fontSize: Math.max(14, size * 0.042), lineHeight: Math.max(18, size * 0.053) }]}>{glue(name)}</Text>
                        ) : null}
                        {full && label ? (
                            <Text numberOfLines={2} style={[t.small, t.medium, { color: tone === color.groove || state === 'signed' ? color.mist : tone, textAlign: 'center' }]}>{label}</Text>
                        ) : null}
                    </View>
                )}
            </Minuterie>
        </View>
    );
}
