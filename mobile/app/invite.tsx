import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import axios from 'axios';
import api, { explain, stateOf } from '../lib/api';
import { ACCESS_TOKEN_KEY } from '../lib/auth';
import { tr } from '../lib/i18n';
import type { Piece } from '../lib/registry';
import { getItemAsync, setItemAsync } from '../lib/storage';
import { tileOf, worldOf } from '../lib/worlds';
import FaceLine, { type Face } from '../components/Face';
import { CodeShown } from '../components/RecoveryCode';
import Showcase from '../components/Showcase';
import { Button, Identity, Notice, State, TextField, Title, t, useLayout, paper } from '../components/ui';
import { color, space, typeScale } from '../theme/tokens';

type Invitation = { email: string; house: string; by: string | null; issuedBy: Face | null; expiresAt: string; piece: Piece };

/**
 * Écran 1 : la maison a invité son client. Rien à saisir qu'un mot de passe, un seul bouton ;
 * la pièce attend déjà dans la collection. Le jeton, montré en boutique, est la seule clé.
 */
export default function InviteScreen() {
    const { token } = useLocalSearchParams<{ token: string }>();
    const router = useRouter();
    const { wide, height } = useLayout();
    const [invitation, setInvitation] = useState<Invitation | null>(null);
    const [failure, setFailure] = useState<unknown>(null);
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<{ message: string; exists: boolean } | null>(null);
    const [signedIn, setSignedIn] = useState(false);
    const [code, setCode] = useState<string | null>(null);
    const here = `/invite?token=${encodeURIComponent(token ?? '')}`;

    useEffect(() => {
        getItemAsync(ACCESS_TOKEN_KEY).then((t) => setSignedIn(Boolean(t)));
    }, []);

    useEffect(() => {
        api.get(`/invitations/${encodeURIComponent(token ?? '')}`).then((res) => setInvitation(res.data), setFailure);
    }, [token]);

    const create = async () => {
        setBusy(true);
        setError(null);
        try {
            const { data } = await api.post(`/invitations/${encodeURIComponent(token ?? '')}/accept`, { password });
            await setItemAsync(ACCESS_TOKEN_KEY, data.accessToken);
            setCode(data.recoveryCode);
        } catch (e) {
            const exists = axios.isAxiosError(e) && e.response?.status === 409;
            setError({ message: explain(e, tr.invite.failed), exists });
        } finally {
            setBusy(false);
        }
    };

    // Compte existant, connecté : le jeton lie l'invitation à ce compte (ADR-0019).
    const link = async () => {
        setBusy(true);
        setError(null);
        try {
            await api.post(`/invitations/${encodeURIComponent(token ?? '')}/link`);
            router.replace('/dashboard');
        } catch (e) {
            setError({ message: explain(e, tr.invite.failed), exists: false });
        } finally {
            setBusy(false);
        }
    };

    if (!invitation) {
        return (
            <View style={styles.center}>
                {failure ? (
                    // 410 : expirée. Le serveur dit quoi faire ; on garde son message.
                    <State kind={stateOf(failure) === 'offline' ? 'offline' : 'notFound'} body={explain(failure, tr.state.notFound.body)} />
                ) : (
                    <State kind="loading" />
                )}
            </View>
        );
    }

    const { piece, house } = invitation;
    return (
        <Showcase
            imageUrl={piece.imageUrl}
            cutout={piece.imageCutout}
            label={`${piece.brand} ${piece.name}`}
            world={worldOf(piece.specs)}
            tile={tileOf(piece.specs)}
            passport={{ seal: piece.seal, house, reference: piece.reference, name: piece.name, label: tr.claim.waiting, state: 'waiting' }}
            mobileHeight={Math.max(280, Math.round(height * 0.4))}
        >
            <Title size={wide ? 38 : 30}>{tr.invite.title}</Title>
            <View style={{ gap: space.xs }}>
                <Title level={2} size={typeScale.section}>{piece.name}</Title>
                <Identity brand={piece.brand} reference={piece.reference} />
            </View>
            <Text style={t.body}>{(signedIn ? tr.invite.ready : tr.invite.body)(invitation.by ?? invitation.issuedBy?.name ?? house, piece.name)}</Text>

            {/* Le compte existe : le code de secours se montre une fois, avant la collection (ADR-0027). */}
            {code ? <CodeShown code={code} onKept={() => router.replace('/dashboard')} /> : <View style={styles.form}>
                <View>
                    <Text style={t.small}>{tr.invite.email}</Text>
                    <Text style={[t.body, t.medium]}>{invitation.email}</Text>
                </View>
                {signedIn ? (
                    <>
                        <Text style={t.small}>{tr.invite.signedIn}</Text>
                        {error ? <Notice message={error.message} /> : null}
                        <Button label={tr.invite.add} loading={busy} onPress={link} />
                    </>
                ) : (
                    <>
                        <TextField
                            label={tr.invite.password}
                            hint={tr.invite.passwordHint}
                            value={password}
                            onChangeText={setPassword}
                            secureTextEntry
                            autoComplete="new-password"
                            onSubmitEditing={() => password.length >= 8 && create()}
                        />
                        {error ? <Notice message={error.message} /> : null}
                        {error?.exists ? (
                            // Compte existant : se connecter, puis revenir ici pour lier l'invitation.
                            <Button label={tr.invite.signIn} onPress={() => router.push({ pathname: '/login', params: { next: here } })} />
                        ) : (
                            <Button label={tr.invite.create} loading={busy} disabled={password.length < 8} onPress={create} />
                        )}
                    </>
                )}
            </View>}
            {invitation.issuedBy ? <FaceLine face={invitation.issuedBy} house={house} /> : null}
        </Showcase>
    );
}

const styles = StyleSheet.create({
    center: { flex: 1, justifyContent: 'center', ...paper },
    form: { gap: space.md, paddingVertical: space.lg, borderTopWidth: 1, borderBottomWidth: 1, borderColor: color.hairline },
});
