import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import axios from 'axios';
import api, { explain, stateOf } from '../lib/api';
import { ACCESS_TOKEN_KEY } from '../lib/auth';
import { tr } from '../lib/i18n';
import { getItemAsync, setItemAsync } from '../lib/storage';
import HelpLink from '../components/HelpLink';
import { CodeShown } from '../components/RecoveryCode';
import Showcase from '../components/Showcase';
import { SHOWCASE } from '../components/Vitrine';
import { Button, Notice, State, TextField, TextLink, Title, Wordmark, paper, t, useLayout } from '../components/ui';
import { color, space } from '../theme/tokens';

type Access = { house: string; name: string; email: string };

/**
 * Le détaillant ouvre l'accès que la maison lui donne (ADR-0029). Un mot de passe et un bouton ; s'il a
 * déjà un compte, comme détaillant d'une autre maison ou comme collectionneur, l'accès s'y ajoute.
 */
export default function RetailerScreen() {
    const { token } = useLocalSearchParams<{ token: string }>();
    const router = useRouter();
    const { wide, height } = useLayout();
    const [access, setAccess] = useState<Access | null>(null);
    const [failure, setFailure] = useState<unknown>(null);
    const [signedIn, setSignedIn] = useState(false);
    const [password, setPassword] = useState('');
    const [code, setCode] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<{ message: string; exists: boolean } | null>(null);
    const route = `/retailer-invitations/${encodeURIComponent(token ?? '')}`;

    useEffect(() => {
        getItemAsync(ACCESS_TOKEN_KEY).then((held) => setSignedIn(Boolean(held)));
        api.get(route).then((res) => setAccess(res.data), setFailure);
    }, [route]);

    const open = async () => {
        setBusy(true);
        setError(null);
        try {
            if (signedIn) {
                await api.post(`${route}/link`);
                return router.replace('/dashboard');
            }
            const { data } = await api.post(`${route}/accept`, { password });
            await setItemAsync(ACCESS_TOKEN_KEY, data.accessToken);
            setCode(data.recoveryCode);
        } catch (e) {
            const status = axios.isAxiosError(e) ? e.response?.status : undefined;
            if (status === 401) setSignedIn(false);
            else setError({ message: explain(e, tr.entrusted.failed), exists: status === 409 });
        } finally {
            setBusy(false);
        }
    };
    const signIn = () => router.push({ pathname: '/login', params: { next: `/retailer?token=${encodeURIComponent(token ?? '')}` } });

    if (!access) {
        return (
            <View style={styles.center}>
                {failure ? <State kind={stateOf(failure) === 'offline' ? 'offline' : 'notFound'} body={explain(failure, tr.state.notFound.body)} /> : <State kind="loading" />}
            </View>
        );
    }
    const ready = password.length >= 8;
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
                <Wordmark />
                <View style={{ gap: space.sm }}>
                    <Title size={wide ? 38 : 30}>{tr.entrusted.accessTitle}</Title>
                    <Text style={t.body}>{code ? tr.entrusted.opened(access.name) : (signedIn ? tr.entrusted.accessAdd : tr.entrusted.accessBody)(access.name, access.house)}</Text>
                </View>
                {code ? <CodeShown code={code} onKept={() => router.replace('/dashboard')} /> : (
                    <View style={{ gap: space.md }}>
                        <View>
                            <Text style={t.small}>{tr.retailers.email}</Text>
                            <Text style={[t.body, t.medium]}>{access.email}</Text>
                        </View>
                        {signedIn ? null : (
                            <TextField
                                label={tr.invite.password} hint={tr.invite.passwordHint} value={password} onChangeText={setPassword}
                                secureTextEntry autoComplete="new-password" onSubmitEditing={() => ready && open()}
                            />
                        )}
                        {error ? <Notice message={error.message} /> : null}
                        {!signedIn && error?.exists
                            ? <Button label={tr.invite.signIn} onPress={signIn} />
                            : <Button label={signedIn ? tr.entrusted.add : tr.entrusted.open} loading={busy} disabled={!signedIn && !ready} onPress={open} />}
                        {signedIn ? <TextLink label={tr.entrusted.otherAccount} tone={color.slate} onPress={signIn} style={{ alignSelf: 'flex-start' }} /> : null}
                    </View>
                )}
                <HelpLink />
            </Showcase>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    center: { flex: 1, justifyContent: 'center', ...paper },
});
