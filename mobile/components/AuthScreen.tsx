import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import api, { explain } from '../lib/api';
import { ACCESS_TOKEN_KEY, safeNext } from '../lib/auth';
import { tr } from '../lib/i18n';
import { setItemAsync } from '../lib/storage';
import HelpLink from './HelpLink';
import Showcase from './Showcase';
import { SHOWCASE } from './Vitrine';
import { color, space } from '../theme/tokens';
import { BackLink, Button, Notice, TextField, TextLink, Title, Wordmark, t, useLayout, paper } from './ui';

/**
 * Connexion seule : pas d'inscription ouverte, un compte naît d'une montre reçue (ADR-0020, ADR-0025).
 * Le même cadre que le reste du parcours : la montre d'un côté, vue de dos, le formulaire de l'autre.
 */
export default function AuthScreen() {
    const router = useRouter();
    const { next, again } = useLocalSearchParams<{ next?: string; again?: string }>();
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

    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
            {/* Sur mobile, une bande de vitrine : le formulaire reste au-dessus de la ligne de flottaison. */}
            <Showcase
                imageUrl={null}
                still={wide ? SHOWCASE.revers : SHOWCASE.reversPetit}
                label={SHOWCASE.label}
                world={SHOWCASE.world}
                known={SHOWCASE.dos}
                passport={{}}
                mobileHeight={Math.round(Math.min(280, height * 0.3))}
            >
                <View style={styles.bar}>
                    <BackLink label={tr.login.home} onPress={() => router.replace('/')} />
                    <Wordmark />
                </View>
                <View style={{ gap: space.sm }}>
                    <Title size={wide ? 38 : 30}>{tr.login.title}</Title>
                    {again ? null : <Text style={[t.body, { color: color.slate }]}>{tr.login.body}</Text>}
                </View>
                {again ? <Notice tone="info" message={tr.login.again} /> : null}
                <View style={{ gap: space.md }}>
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
                    <Button label={tr.login.submit} loading={loading} onPress={submit} style={{ marginTop: space.sm }} />
                </View>
                <TextLink label={tr.login.forgot} onPress={() => router.push('/recover')} style={{ alignSelf: 'flex-start' }} />
                <Text style={t.small}>{tr.login.noAccount}</Text>
                <HelpLink />
            </Showcase>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, ...paper },
    bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
});
