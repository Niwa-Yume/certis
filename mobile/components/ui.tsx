import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
    AccessibilityInfo,
    Animated,
    Platform,
    Pressable,
    type StyleProp,
    StyleSheet,
    Text,
    TextInput,
    type TextInputProps,
    type TextStyle,
    View,
    type ViewStyle,
    useWindowDimensions,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { breakpoint, color, font, maxContent, motion, space, typeScale } from '../theme/tokens';
import { glue, tr } from '../lib/i18n';

// Le signe : onze index en couronne. Il manque celui de 3 h, la place du guichet de date, et la couronne
// ouverte se lit « C ». Fentes à bords parallèles, lisible dès 20 px (favicon : version pleine).
const SIGN =
    'M38.97 2.26A49 49 0 0 1 61.03 2.26L54.81 25.47A25 25 0 0 0 45.19 25.47ZM64.32 3.14A49 49 0 0 1 83.43 14.17L66.43 31.16A25 25 0 0 0 58.10 26.35ZM85.83 16.57A49 49 0 0 1 96.86 35.68L73.65 41.90A25 25 0 0 0 68.84 33.57ZM96.86 64.32A49 49 0 0 1 85.83 83.43L68.84 66.43A25 25 0 0 0 73.65 58.10ZM83.43 85.83A49 49 0 0 1 64.32 96.86L58.10 73.65A25 25 0 0 0 66.43 68.84ZM61.03 97.74A49 49 0 0 1 38.97 97.74L45.19 74.53A25 25 0 0 0 54.81 74.53ZM35.68 96.86A49 49 0 0 1 16.57 85.83L33.57 68.84A25 25 0 0 0 41.90 73.65ZM14.17 83.43A49 49 0 0 1 3.14 64.32L26.35 58.10A25 25 0 0 0 31.16 66.43ZM2.26 61.03A49 49 0 0 1 2.26 38.97L25.47 45.19A25 25 0 0 0 25.47 54.81ZM3.14 35.68A49 49 0 0 1 14.17 16.57L31.16 33.57A25 25 0 0 0 26.35 41.90ZM16.57 14.17A49 49 0 0 1 35.68 3.14L41.90 26.35A25 25 0 0 0 33.57 31.16Z';

// ── Mise en page ────────────────────────────────────────────────────────

export function useLayout() {
    const { width, height } = useWindowDimensions();
    const size = width >= breakpoint.wide ? 'wide' : width >= breakpoint.medium ? 'medium' : 'compact';
    return { width, height, size, wide: size === 'wide', compact: size === 'compact', gutter: size === 'compact' ? space.lg : size === 'medium' ? space.xl : space.xxl };
}

/** Équivalent de clamp(min, vw, max) en CSS. */
export const fluid = (width: number, min: number, vw: number, max: number) =>
    Math.round(Math.min(max, Math.max(min, (width * vw) / 100)));

export function Container({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
    const { gutter } = useLayout();
    return <View style={[{ width: '100%', maxWidth: maxContent + 2 * gutter, alignSelf: 'center', paddingHorizontal: gutter }, style]}>{children}</View>;
}

/** Styles réservés au web (transitions CSS, curseur), ignorés ailleurs. */
// Type vide : assignable aux styles de vue comme d'image, sans connaître les propriétés CSS.
export const web = (style: object) => (Platform.OS === 'web' ? (style as {}) : null);
const EASE = 'cubic-bezier(.2,.7,.2,1)';
export const transition = (property: string, ms: number = motion.fast, easing = EASE) =>
    web({ transitionProperty: property, transitionDuration: `${ms}ms`, transitionTimingFunction: easing });
/** Le fond de page : un acier satiné, éclairé de biais. Le grain est fabriqué une fois, au démarrage (theme/web.ts). */
export const paper = { backgroundColor: color.paper, ...web({ backgroundImage: 'var(--steel)' }) };
/** Attributs `data-…` que lit la feuille globale (theme/web.ts) : c'est là que vivent les mouvements. */
export const data = (set: Record<string, string>) => ({ dataSet: set }) as {};

// ── Mouvement ───────────────────────────────────────────────────────────

/** null tant que le réglage système n'est pas connu. */
export function useReducedMotion() {
    const [reduced, setReduced] = useState<boolean | null>(null);
    useEffect(() => {
        AccessibilityInfo.isReduceMotionEnabled().then(setReduced, () => setReduced(false));
        const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
        return () => sub.remove();
    }, []);
    return reduced;
}

/** Un contenu qui en remplace un autre : il se pose, une fois. Immobile si l'utilisateur réduit les animations. */
export function Settle({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
    const reduced = useReducedMotion();
    const value = useRef(new Animated.Value(Platform.OS === 'web' ? 1 : 0)).current;
    useEffect(() => {
        // Web : la feuille globale s'en charge, dès le premier rendu et sans JS.
        if (Platform.OS === 'web' || reduced === null) return;
        if (reduced) return value.setValue(1);
        const run = Animated.timing(value, { toValue: 1, duration: motion.slow, delay, easing: motion.ease, useNativeDriver: motion.native });
        run.start();
        return () => run.stop();
    }, [reduced, value, delay]);
    if (Platform.OS === 'web') {
        return <View {...data({ settle: '' })} style={[style, web({ animationDelay: `${delay}ms` })]}>{children}</View>;
    }
    return (
        <Animated.View style={[style, { opacity: value, transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }]}>
            {children}
        </Animated.View>
    );
}

// ── Typographie ─────────────────────────────────────────────────────────

export const t = StyleSheet.create({
    // Texte courant : pas d'orphelin en fin de paragraphe (web uniquement).
    body: { fontFamily: font.body, fontSize: typeScale.body, lineHeight: 25, color: color.ink, ...web({ textWrap: 'pretty' }) },
    small: { fontFamily: font.body, fontSize: typeScale.caption, lineHeight: 21, color: color.slate, ...web({ textWrap: 'pretty' }) },
    medium: { fontFamily: font.medium },
    strong: { fontFamily: font.semi },
    // Noms de pièces, titres, gravure du passeport.
    large: { fontFamily: font.large, color: color.ink, ...web({ textWrap: 'balance' }) },
    section: { fontFamily: font.large, fontSize: typeScale.section, lineHeight: 26, color: color.ink },
    // Empreintes, clés et liens seulement.
    code: { fontFamily: font.code, fontSize: 13, lineHeight: 20, color: color.slate },
    // Dates et références en colonne : chiffres de même chasse.
    figures: { fontVariant: ['tabular-nums'] },
});

export function Sign({ size = 22, tone = color.ink }: { size?: number; tone?: string }) {
    return (
        <Svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
            <Path d={SIGN} fill={tone} />
        </Svg>
    );
}

export function Wordmark({ tone = color.ink, size = 20 }: { tone?: string; size?: number }) {
    return (
        <View accessible accessibilityRole="image" accessibilityLabel="Certis" style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.42 }}>
            <Sign size={Math.round(size * 1.1)} tone={tone} />
            <Text maxFontSizeMultiplier={1.4} style={[t.large, { fontSize: size, lineHeight: size * 1.3, color: tone }]}>Certis</Text>
        </View>
    );
}

/** Le titre d'un écran ou d'une section. `level` : 1 pour l'écran, 2 pour une section (web). */
export function Title({ children, size = typeScale.title, tone = color.ink, level = 1, live = false, style }: {
    children: string; size?: number; tone?: string; level?: number; live?: boolean; style?: StyleProp<TextStyle>;
}) {
    return (
        <Text
            accessibilityRole="header"
            aria-level={level}
            accessibilityLiveRegion={live ? 'polite' : undefined}
            maxFontSizeMultiplier={1.3}
            style={[t.large, { fontSize: size, lineHeight: Math.round(size * (size > 32 ? 1.1 : 1.2)), color: tone }, style]}
        >
            {glue(children)}
        </Text>
    );
}

/** La marque et la référence, sous le nom de la pièce. */
export function Identity({ brand, reference, tone = color.slate, style }: { brand: string; reference: string; tone?: string; style?: StyleProp<ViewStyle> }) {
    return (
        <View style={[{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md }, style]}>
            <Text style={[t.body, { color: tone }]}>{brand}</Text>
            <Text selectable style={[t.body, t.figures, { color: tone }]}>{reference}</Text>
        </View>
    );
}

// ── Icônes (traits de 24 px) ─────────────────────────────────────────────

const ICONS = {
    back: 'M15 5l-7 7 7 7',
    down: 'M6 9l6 6 6-6',
    check: 'M5 12l5 5L20 7',
    turn: 'M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5',
    close: 'M6 6l12 12M18 6L6 18',
    alert: 'M12 6v8M12 17.5v.5',
};
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, tone = color.ink, weight = 1.6 }: { name: IconName; size?: number; tone?: string; weight?: number }) {
    return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={tone} strokeWidth={weight} aria-hidden>
            <Path d={ICONS[name]} />
        </Svg>
    );
}

/** L'attente : une trotteuse qui bat huit fois par seconde, comme un calibre à 28 800 alternances. */
export function Beat({ size = 20, tone = color.ink }: { size?: number; tone?: string }) {
    return (
        <View {...data({ beat: '' })} accessibilityRole="progressbar" accessibilityLabel={tr.loading} style={{ width: size, height: size }}>
            <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={tone} aria-hidden>
                <Path d="M12 16V2" strokeWidth={1.8} />
                <Path d="M12 9.8a2.2 2.2 0 1 0 0 4.4a2.2 2.2 0 0 0 0-4.4" fill={tone} stroke="none" />
            </Svg>
        </View>
    );
}

// ── Actions ─────────────────────────────────────────────────────────────

const BUTTON = {
    primary: { bg: color.ink, over: color.inkHover, fg: color.paper, border: 'transparent' },
    secondary: { bg: 'transparent', over: color.hover, fg: color.ink, border: color.slate },
    danger: { bg: color.refusedFill, over: color.refusedFill, fg: color.onSignal, border: 'transparent' },
    // Dans une vitrine.
    light: { bg: color.onDeep, over: '#FFFFFF', fg: '#121516', border: 'transparent' },
    outlineLight: { bg: 'transparent', over: 'rgba(236,239,238,0.12)', fg: color.onDeep, border: color.mist },
};

type PressState = { pressed: boolean; hovered?: boolean };

export function Button({ label, onPress, variant = 'primary', icon, loading = false, disabled = false, style, accessibilityLabel, nativeID }: {
    label: string; onPress: () => void; variant?: keyof typeof BUTTON; icon?: IconName; loading?: boolean; disabled?: boolean;
    style?: StyleProp<ViewStyle>; accessibilityLabel?: string; nativeID?: string;
}) {
    const c = BUTTON[variant];
    return (
        <Pressable
            nativeID={nativeID}
            {...data(variant === 'secondary' || variant === 'outlineLight' ? { key: 'line' } : { key: 'solid' })}
            onPress={onPress}
            disabled={disabled || loading}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            accessibilityState={{ disabled: disabled || loading, busy: loading }}
            style={(s) => [
                styles.button,
                { backgroundColor: (s as PressState).hovered && !disabled && !loading ? c.over : c.bg, borderColor: c.border, opacity: disabled ? 0.45 : 1 },
                s.pressed && { transform: [{ translateY: 1 }, { scale: 0.99 }] },
                transition('transform, background-color', 120),
                style,
            ]}
        >
            {/* Le libellé garde sa place pendant l'attente : le bouton ne change pas de largeur. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, opacity: loading ? 0 : 1 }}>
                {icon ? <Icon name={icon} size={18} tone={c.fg} /> : null}
                <Text style={[t.body, t.medium, { color: c.fg, textAlign: 'center' }]}>{label}</Text>
            </View>
            {loading ? <View style={styles.wait}><Beat size={24} tone={c.fg} /></View> : null}
        </Pressable>
    );
}

/** Lien texte, souligné ; cible de 44 px. */
export function TextLink({ label, onPress, tone = color.ink, style }: { label: string; onPress: () => void; tone?: string; style?: StyleProp<ViewStyle> }) {
    return (
        <Pressable onPress={onPress} accessibilityRole="link" style={[styles.textLink, style]}>
            {(s) => (
                <Text style={[t.body, t.medium, { color: tone, textDecorationLine: 'underline' }, web({ textDecorationThickness: 1, textUnderlineOffset: 4, textDecorationColor: (s as PressState).hovered ? 'currentColor' : 'color-mix(in srgb, currentColor 35%, transparent)' }), transition('text-decoration-color')]}>
                    {label}
                </Text>
            )}
        </Pressable>
    );
}

/** Retour à l'écran précédent : la seule flèche de l'interface, une commande de navigation. */
export function BackLink({ label, onPress, tone = color.ink }: { label: string; onPress: () => void; tone?: string }) {
    return (
        <Pressable onPress={onPress} accessibilityRole="link" style={styles.back}>
            <Icon name="back" size={18} tone={tone} />
            <Text style={[t.body, t.medium, { color: tone }]}>{label}</Text>
        </Pressable>
    );
}

export function IconButton({ icon, label, onPress, tone = color.ink }: { icon: IconName; label: string; onPress: () => void; tone?: string }) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={(s) => [
                styles.iconButton,
                (s as PressState).hovered && { backgroundColor: 'rgba(127,127,127,0.16)' },
                s.pressed && { transform: [{ scale: 0.94 }] },
                transition('transform, background-color'),
            ]}
        >
            <Icon name={icon} size={22} tone={tone} />
        </Pressable>
    );
}

/** Copier dans le presse-papiers (web). Sur mobile, le texte voisin est sélectionnable. */
export function CopyButton({ value, what }: { value: string; what: string }) {
    const [copied, setCopied] = useState(false);
    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), 1600);
        return () => clearTimeout(timer);
    }, [copied]);
    if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !navigator.clipboard) return null;
    return (
        <Pressable
            onPress={() => navigator.clipboard.writeText(value).then(() => setCopied(true), () => undefined)}
            accessibilityRole="button"
            accessibilityLabel={`${copied ? tr.copied : tr.copy} : ${what}`}
            style={(s) => [
                styles.copy,
                (s as PressState).hovered && { backgroundColor: color.hover },
                copied && { borderColor: color.verified },
                transition('background-color, border-color'),
            ]}
        >
            <Text accessibilityLiveRegion="polite" style={[t.small, t.medium, { color: copied ? color.verified : color.ink }]}>{copied ? tr.copied : tr.copy}</Text>
        </Pressable>
    );
}

// ── Formulaires ─────────────────────────────────────────────────────────

export function TextField({ label, error, hint, onFocus, onBlur, ...input }: TextInputProps & { label: string; error?: string | null; hint?: string }) {
    const [focused, setFocused] = useState(false);
    const ring = error ? color.refused : color.ink;
    return (
        <View style={{ gap: 6 }}>
            <Text style={[t.small, t.medium, { color: color.ink }]}>{label}</Text>
            <TextInput
                accessibilityLabel={label}
                placeholderTextColor={color.slate}
                style={[
                    styles.input,
                    error ? { borderColor: color.refused } : null,
                    focused && { borderColor: ring, ...web({ boxShadow: `inset 0 0 0 1px ${ring}` }) },
                    transition('border-color, box-shadow'),
                ]}
                onFocus={(e) => { setFocused(true); onFocus?.(e); }}
                onBlur={(e) => { setFocused(false); onBlur?.(e); }}
                {...input}
            />
            {error ? (
                <Text accessibilityLiveRegion="polite" style={[t.small, { color: color.refused }]}>{error}</Text>
            ) : hint ? (
                <Text style={t.small}>{hint}</Text>
            ) : null}
        </View>
    );
}

/** Un choix oui ou non, avec ce qu'il entraîne. Jamais coché d'avance quand il donne un accès. */
export function Check({ label, hint, checked, onChange, disabled = false }: { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
    return (
        <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked, disabled }}
            aria-checked={checked}
            accessibilityLabel={label}
            disabled={disabled}
            onPress={() => onChange(!checked)}
            style={styles.check}
        >
            <View style={[styles.box, checked ? styles.boxOn : null, transition('background-color')]}>
                {checked ? <Icon name="check" size={16} tone={color.paper} weight={2.5} /> : null}
            </View>
            <View style={{ flex: 1 }}>
                <Text style={[t.body, t.medium]}>{label}</Text>
                {hint ? <Text style={t.small}>{hint}</Text> : null}
            </View>
        </Pressable>
    );
}

/** Un choix parmi quelques valeurs, toutes visibles. */
export function Choices<T extends string | number>({ label, options, value, onChange, name }: { label: string; options: readonly T[]; value: T; onChange: (value: T) => void; name: (value: T) => string }) {
    return (
        <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.choices}>
            {options.map((option) => (
                <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: value === option }}
                    aria-checked={value === option}
                    onPress={() => onChange(option)}
                    style={[styles.choice, value === option ? styles.boxOn : null, transition('background-color')]}
                >
                    <Text style={[t.body, t.medium, { color: value === option ? color.paper : color.ink }]}>{name(option)}</Text>
                </Pressable>
            ))}
        </View>
    );
}

// ── Signes ──────────────────────────────────────────────────────────────

const TONES = {
    verified: { bg: color.verifiedFill, fg: color.onSignal },
    refused: { bg: color.refusedFill, fg: color.onSignal },
    info: { bg: color.hover, fg: color.ink },
} as const;
export type Tone = keyof typeof TONES;

/**
 * Le retour d'une action : ce qui s'est passé, en titre, puis comment corriger, ou la suite. Un aplat, sans
 * icône ni filet : la couleur dit la gravité, la première phrase dit le fait.
 * Les messages de l'API suivent la forme « ce qui s'est passé : comment corriger » ; on la découpe.
 */
export function Notice({ message, tone = 'refused' }: { message: string; tone?: Tone }) {
    // Avant les deux-points : une espace insécable dans les textes de l'app, une espace dans ceux de l'API, rien en anglais.
    const cut = /[ \u00a0]?: /.exec(message);
    const title = cut ? message.slice(0, cut.index) : message;
    const detail = cut ? message.slice(cut.index + cut[0].length).trim() : '';
    const { bg, fg } = TONES[tone];
    return (
        <Settle>
            <View
                accessibilityRole={tone === 'refused' ? 'alert' : undefined}
                accessibilityLiveRegion={tone === 'refused' ? 'assertive' : 'polite'}
                style={[styles.notice, { backgroundColor: bg }]}
            >
                <Text style={[t.body, t.strong, { color: fg }]}>{title}</Text>
                {detail ? <Text style={[t.body, { color: fg }]}>{detail.charAt(0).toUpperCase() + detail.slice(1)}</Text> : null}
            </View>
        </Settle>
    );
}

// ── États d'écran ───────────────────────────────────────────────────────

/**
 * Chargement, vide, hors ligne, erreur, introuvable, révoqué : ce qui se passe, en titre, puis quoi faire.
 * Le texte par défaut vient du dictionnaire ; un écran ne le remplace que s'il en sait plus.
 */
export function State({ kind, title, body, action, alarm = kind === 'revoked' }: {
    kind: keyof typeof tr.state; title?: string; body?: string; action?: { label: string; onPress: () => void }; alarm?: boolean;
}) {
    const copy = tr.state[kind];
    return (
        <View
            accessibilityRole={alarm ? 'alert' : undefined}
            accessibilityLiveRegion="polite"
            aria-busy={kind === 'loading'}
            style={styles.state}
        >
            {kind === 'loading' ? <Beat size={40} /> : null}
            <Title tone={alarm ? color.refused : color.ink}>{title ?? copy.title}</Title>
            <Text style={[t.body, { color: color.slate, maxWidth: 440 }]}>{body ?? copy.body}</Text>
            {action ? <Button label={action.label} onPress={action.onPress} style={{ marginTop: space.sm, alignSelf: 'flex-start' }} /> : null}
        </View>
    );
}

const styles = StyleSheet.create({
    state: { gap: space.md, padding: space.lg, maxWidth: 560, width: '100%', alignSelf: 'center' },
    button: { minHeight: 52, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 12, borderWidth: 1, borderRadius: 2 },
    wait: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
    textLink: { minHeight: 44, justifyContent: 'center' },
    back: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, alignSelf: 'flex-start', marginLeft: -4 },
    iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 2 },
    copy: { minHeight: 44, minWidth: 76, paddingHorizontal: 12, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderRadius: 2, borderColor: color.hairline },
    input: {
        minHeight: 52,
        paddingHorizontal: 14,
        borderWidth: 1,
        borderRadius: 2,
        borderColor: color.slate,
        backgroundColor: color.card,
        fontFamily: font.body,
        fontSize: 16,
        color: color.ink,
    },
    choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    choice: { minHeight: 44, paddingHorizontal: space.md, justifyContent: 'center', borderWidth: 1, borderColor: color.slate, borderRadius: 2 },
    check: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, minHeight: 44, paddingVertical: space.xs },
    box: { width: 24, height: 24, borderWidth: 1, borderColor: color.slate, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
    // L'encre, pas la vitrine : de jour comme de nuit, le choix se voit à plus de 3:1.
    boxOn: { backgroundColor: color.ink, borderColor: color.ink },
    notice: { gap: 2, padding: space.md, borderRadius: 2 },
});
