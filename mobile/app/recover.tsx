import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import api, { explain } from '../lib/api';
import { ACCESS_TOKEN_KEY } from '../lib/auth';
import { tr } from '../lib/i18n';
import { setItemAsync } from '../lib/storage';
import HelpLink from '../components/HelpLink';
import { CodeShown } from '../components/RecoveryCode';
import Showcase from '../components/Showcase';
import { SHOWCASE } from '../components/Vitrine';
import { BackLink, Button, Notice, TextField, Title, Wordmark, paper, t, useLayout } from '../components/ui';
import { color, space } from '../theme/tokens';

/** Mot de passe perdu : le code de secours en fixe un nouveau, puis un nouveau code le remplace (ADR-0027). */
export default function RecoverScreen() {
    const router = useRouter();
    const { wide, height } = useLayout();
    const [email, setEmail] = useState('');
    const [code, setCode] = useState('');
    const [password, setPassword] = useState('');
    const [next, setNext] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const ready = Boolean(email.trim() && code.trim() && password.length >= 8);

    const submit = async () => {
        setBusy(true);
        setError(null);
        try {
            const { data } = await api.post('/auth/recover', { email: email.trim(), code: code.trim(), password });
            await setItemAsync(ACCESS_TOKEN_KEY, data.accessToken);
            setNext(data.recoveryCode);
        } catch (e) {
            setError(explain(e, tr.recover.failed));
        } finally {
            setBusy(false);
        }
    };

    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, ...paper }}>
            <Showcase
                imageUrl={null}
                still={wide ? SHOWCASE.revers : SHOWCASE.reversPetit}
                label={SHOWCASE.label}
                world={SHOWCASE.world}
                known={SHOWCASE.dos}
                passport={{}}
                mobileHeight={Math.round(Math.min(220, height * 0.24))}
            >
                <View style={styles.bar}>
                    <BackLink label={tr.login.title} onPress={() => router.replace('/login')} />
                    <Wordmark />
                </View>
                {next ? (
                    <>
                        <Title size={wide ? 38 : 30} live>{tr.recover.done}</Title>
                        <CodeShown code={next} onKept={() => router.replace('/dashboard')} />
                    </>
                ) : (
                    <>
                        <View style={{ gap: space.sm }}>
                            <Title size={wide ? 38 : 30}>{tr.recover.title}</Title>
                            <Text style={[t.body, { color: color.slate }]}>{tr.recover.body}</Text>
                        </View>
                        <View style={{ gap: space.md }}>
                            <TextField label={tr.login.email} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="username" />
                            <TextField label={tr.recover.code} hint={tr.recover.codeHint} value={code} onChangeText={setCode} autoCapitalize="characters" autoComplete="off" autoCorrect={false} />
                            <TextField label={tr.recover.password} hint={tr.invite.passwordHint} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" onSubmitEditing={() => ready && submit()} />
                            {error ? <Notice message={error} /> : null}
                            <Button label={tr.recover.submit} loading={busy} disabled={!ready} onPress={submit} />
                        </View>
                        <Text style={t.small}>{tr.recover.noCode}</Text>
                        <HelpLink />
                    </>
                )}
            </Showcase>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
});
