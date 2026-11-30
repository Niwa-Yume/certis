import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import api, { explain } from '../lib/api';
import { ACCESS_TOKEN_KEY, safeNext } from '../lib/auth';
import { setItemAsync } from '../lib/storage';
import { SHOWCASE, VIGNETTE } from './WatchPhoto';
import { color, space } from '../theme/tokens';
import { Button, Glow, Icon, Notice, PieceName, Rise, TextField, Wordmark, t, useLayout, web } from './ui';

// Connexion seule : pas d'inscription ouverte, un compte naît d'une invitation de la maison (ADR-0020).
const COPY = {
    title: 'Se connecter',
    text: 'Retrouvez votre collection, présentez une pièce à un acheteur ou cédez-la.',
    submit: 'Se connecter',
};

export default function AuthScreen() {
    const router = useRouter();
    const { next } = useLocalSearchParams<{ next?: string }>();
    const { wide, height } = useLayout();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = async () => {
        if (!email.trim() || !password) return setError('Champs vides : saisissez votre e-mail et votre mot de passe.');
        setLoading(true);
        setError(null);
        try {
            const res = await api.post('/auth/login', { email: email.trim(), password });
            await setItemAsync(ACCESS_TOKEN_KEY, res.data.accessToken);
            router.replace(safeNext(next) as never);
        } catch (e) {
            setError(explain(e, 'Une erreur inattendue est survenue : réessayez dans un instant.'));
        } finally {
            setLoading(false);
        }
    };

    const form = (
        <View style={styles.form}>
            <Pressable onPress={() => router.replace('/')} accessibilityRole="link" style={styles.back}>
                <Icon name="back" size={18} />
                <Text style={[t.body, t.medium]}>Accueil</Text>
            </Pressable>
            {wide ? null : <Wordmark />}
            <View style={{ gap: 8 }}>
                <Text style={t.caps}>ESPACE PROPRIÉTAIRE</Text>
                <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={[t.serif, { fontSize: 48, lineHeight: 50 }]}>{COPY.title}</Text>
                <Text style={[t.body, { color: color.slate }]}>{COPY.text}</Text>
            </View>
            <TextField
                label="E-mail"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                textContentType="username"
            />
            <TextField
                label="Mot de passe"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete="current-password"
                textContentType="password"
                onSubmitEditing={submit}
            />
            {error ? <Notice message={error} /> : null}
            <Button label={COPY.submit} arrow loading={loading} onPress={submit} />
            <Text style={[t.body, { color: color.slate }]}>Pas encore de compte ? Demandez une invitation à votre maison.</Text>
        </View>
    );

    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
            {wide ? (
                <View style={[styles.panel, { minHeight: height }]}>
                    <Glow cy="58%" rx="55%" ry="45%" />
                    <View style={{ padding: space.xl }}>
                        <Wordmark tone={color.onDeep} size={15} />
                    </View>
                    <Rise delay={150} distance={28} scale={0.97} style={styles.panelPhoto}>
                        {SHOWCASE ? (
                            <Image
                                source={SHOWCASE.source}
                                accessibilityLabel={SHOWCASE.label}
                                resizeMode="contain"
                                style={[{ width: 250, height: 450 }, SHOWCASE.cutout ? web({ filter: 'drop-shadow(0 24px 30px rgba(0,0,0,0.45))' }) : VIGNETTE]}
                            />
                        ) : null}
                    </Rise>
                    <View style={{ padding: space.xl, gap: 8 }}>
                        <PieceName parts={['Le registre', 'des garde-temps']} size={44} accent={color.metal} style={{ color: color.onDeep }} />
                        <Text style={[t.body, { color: color.mist, maxWidth: 420 }]}>
                            Chaque pièce inscrite porte un certificat signé, vérifiable par tout acheteur, sans compte.
                        </Text>
                    </View>
                </View>
            ) : null}
            <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
                <Rise delay={wide ? 300 : 0} distance={16}>{form}</Rise>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, flexDirection: 'row', backgroundColor: color.paper },
    panel: { flex: 1, backgroundColor: color.deep, overflow: 'hidden', justifyContent: 'space-between' },
    panelPhoto: { alignSelf: 'center' },
    scroll: { flexGrow: 1, justifyContent: 'center', padding: space.lg },
    form: { width: '100%', maxWidth: 440, alignSelf: 'center', gap: space.lg },
    back: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, alignSelf: 'flex-start' },
});
