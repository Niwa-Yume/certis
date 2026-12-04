import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import api, { explain } from '../lib/api';
import { ACCESS_TOKEN_KEY, safeNext } from '../lib/auth';
import { tr } from '../lib/i18n';
import { setItemAsync } from '../lib/storage';
import Showcase from './Showcase';
import { SHOWCASE } from './WatchPhoto';
import { color, space, typeScale } from '../theme/tokens';
import { Button, Icon, Notice, TextField, Wordmark, t, transition, useLayout } from './ui';

/**
 * Connexion seule : pas d'inscription ouverte, un compte naît d'une invitation de la maison (ADR-0020).
 * Même vitrine que les écrans 1 et 7 : la pièce d'un côté, le formulaire de l'autre, une seule action.
 */
export default function AuthScreen() {
    const router = useRouter();
    const { next } = useLocalSearchParams<{ next?: string }>();
    const { wide, height } = useLayout();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = async () => {
        if (!email.trim() || !password) return setError(tr.login.empty);
        setLoading(true);
        setError(null);
        try {
            const res = await api.post('/auth/login', { email: email.trim(), password });
            await setItemAsync(ACCESS_TOKEN_KEY, res.data.accessToken);
            router.replace(safeNext(next) as never);
        } catch (e) {
            setError(explain(e, tr.login.failed));
        } finally {
            setLoading(false);
        }
    };

    const title = wide ? typeScale.display : typeScale.title;
    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
            {/* Sur mobile, une bande de vitrine : le formulaire reste au-dessus de la ligne de flottaison. */}
            <Showcase imageUrl={null} cutout={false} still={SHOWCASE} label={SHOWCASE.label} mobileHeight={Math.round(Math.min(280, height * 0.32))}>
                <View style={styles.bar}>
                    <Pressable onPress={() => router.replace('/')} accessibilityRole="link" style={styles.back}>
                        {(s) => (
                            <>
                                <View style={[{ transform: [{ translateX: (s as { hovered?: boolean }).hovered ? -3 : 0 }] }, transition('transform')]}>
                                    <Icon name="back" size={18} />
                                </View>
                                <Text style={[t.body, t.medium]}>{tr.login.home}</Text>
                            </>
                        )}
                    </Pressable>
                    <Wordmark />
                </View>
                <View style={{ gap: space.sm }}>
                    <Text style={t.caps}>{tr.login.kicker}</Text>
                    <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={[t.serif, { fontSize: title, lineHeight: title * 1.05 }]}>
                        {tr.login.title}
                    </Text>
                    <Text style={[t.body, { color: color.slate }]}>{tr.login.body}</Text>
                </View>
                <View style={styles.form}>
                    <TextField
                        label={tr.login.email}
                        value={email}
                        onChangeText={setEmail}
                        autoCapitalize="none"
                        autoComplete="email"
                        keyboardType="email-address"
                        textContentType="username"
                    />
                    <TextField
                        label={tr.login.password}
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry
                        autoComplete="current-password"
                        textContentType="password"
                        onSubmitEditing={submit}
                    />
                    {error ? <Notice message={error} /> : null}
                    <Button label={tr.login.submit} arrow loading={loading} onPress={submit} />
                </View>
                <Text style={t.small}>{tr.login.noAccount}</Text>
            </Showcase>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: color.paper },
    bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
    back: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, alignSelf: 'flex-start' },
    form: { gap: space.md, paddingTop: space.lg, borderTopWidth: 1, borderColor: color.hairline },
});
