import { useEffect, useState } from 'react';
import { Text, Vibration, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import axios from 'axios';
import api, { explain } from '../lib/api';
import { ACCESS_TOKEN_KEY } from '../lib/auth';
import { tr } from '../lib/i18n';
import type { Piece } from '../lib/registry';
import { clock } from '../lib/format';
import { getItemAsync, setItemAsync } from '../lib/storage';
import { verrou } from '../lib/son';
import { tileOf, worldOf } from '../lib/worlds';
import FaceLine, { type Face } from '../components/Face';
import HelpLink from '../components/HelpLink';
import { CodeShown } from '../components/RecoveryCode';
import Showcase from '../components/Showcase';
import type { Passport } from '../components/Vitrine';
import { Button, Check, Identity, Notice, Settle, TextField, TextLink, Title, Wordmark, t, useLayout, useReducedMotion } from '../components/ui';
import { color, motion, space, typeScale } from '../theme/tokens';

// by : la boutique qui la tend au nom de la maison (ADR-0029).
type Offer = { house: string; by: string | null; issuedBy: Face | null; handover: boolean; reserved: boolean; expiresAt: string; piece: Piece };
type Step = 'offer' | 'accepted' | 'declined';

/**
 * Écrans 2 et 7 : ce qu'on tend au client. Il voit la pièce, sa maison et sa référence avant de répondre
 * (ADR-0023). S'il accepte, la montre se retourne : son passeport se trace, à son nom. C'est le seul
 * grand geste animé de l'app, et il dure deux secondes.
 * Sans compte, il le crée ici, avec la montre : c'est le cas de presque tous les acheteurs de seconde main (ADR-0025).
 */
export default function ClaimScreen() {
    const { id, nonce } = useLocalSearchParams<{ id: string; nonce: string }>();
    const router = useRouter();
    const { wide, height } = useLayout();
    const reduced = useReducedMotion();
    const [signedIn, setSignedIn] = useState<boolean | null>(null);
    const [offer, setOffer] = useState<Offer | null>(null);
    const [myHouse, setMyHouse] = useState<string | null>(null); // le compte d'une maison
    const [refusal, setRefusal] = useState<string | null>(null);
    const [busy, setBusy] = useState<'accept' | 'join' | 'decline' | null>(null);
    const [step, setStep] = useState<Step>('offer');
    const [error, setError] = useState<string | null>(null);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [contact, setContact] = useState(false);
    const [code, setCode] = useState<string | null>(null);
    const here = `/claim?id=${encodeURIComponent(id ?? '')}&nonce=${encodeURIComponent(nonce ?? '')}`;

    useEffect(() => {
        getItemAsync(ACCESS_TOKEN_KEY).then((token) => {
            setSignedIn(Boolean(token));
            if (token) api.get('/auth/me').then((res) => setMyHouse(res.data.issuer?.name ?? null), () => undefined);
        });
    }, []);

    // L'id vient du lien : encodé, il ne peut pas viser une autre route avec la session (audit run 1).
    const route = `/assets/${encodeURIComponent(id ?? '')}`;
    useEffect(() => {
        if (!id || !nonce) return setRefusal(tr.claim.incomplete);
        api.post(`${route}/transfer-offers/preview`, { nonce }).then((res) => setOffer(res.data), (e) => setRefusal(explain(e, tr.claim.failed)));
    }, [id, nonce, route]);

    const answer = async (kind: 'accept' | 'join' | 'decline') => {
        setBusy(kind);
        setError(null);
        try {
            if (kind === 'join') {
                const { data } = await api.post(`${route}/claim/account`, { nonce, email: email.trim(), password, houseContact: contact });
                await setItemAsync(ACCESS_TOKEN_KEY, data.accessToken);
                setSignedIn(true);
                setCode(data.recoveryCode);
            } else await api.post(`${route}/${kind === 'accept' ? 'claim' : 'decline'}`, kind === 'accept' ? { nonce, houseContact: contact } : { nonce });
            setStep(kind === 'decline' ? 'declined' : 'accepted');
            // Une vibration courte quand la figure se referme, comme un clic de fermoir.
            if (kind !== 'decline') setTimeout(() => { Vibration.vibrate(30); verrou(); }, reduced ? 0 : motion.turn + motion.draw * 0.6);
        } catch (e) {
            if (axios.isAxiosError(e) && e.response?.status === 401) return setSignedIn(false);
            // Le serveur dit pourquoi (offre réservée, déjà propriétaire, QR expiré…) et quoi faire.
            setError(explain(e, tr.claim.failed));
        } finally {
            setBusy(null);
        }
    };

    const piece = offer?.piece;
    const accepted = step === 'accepted';
    // La maison reprend une de ses pièces : elle revient en stock, et la maison n'a pas à se laisser son contact (ADR-0028).
    const back = offer !== null && !offer.handover && myHouse === offer.house;
    const passport: Passport = piece
        ? {
              seal: piece.seal, house: offer.house, reference: piece.reference, name: piece.name,
              state: accepted ? 'verified' : 'waiting', draw: accepted, delay: accepted ? motion.turn / 2 : 0,
              label: accepted ? (offer.handover ? tr.activation.badge : tr.piece.signed) : tr.claim.waiting,
          }
        : { state: refusal ? 'waiting' : 'checking' };
    const size = wide ? 38 : 30;
    const signIn = () => router.push({ pathname: '/login', params: { next: here } });
    const collection = (variant: 'primary' | 'secondary') => (
        <Button label={tr.claim.open} variant={variant} onPress={() => router.replace('/dashboard')} />
    );

    return (
        <Showcase
            imageUrl={piece?.imageUrl ?? null}
            cutout={piece?.imageCutout}
            label={piece ? `${piece.brand} ${piece.name}` : 'Certis'}
            world={worldOf(piece?.specs)}
            tile={tileOf(piece?.specs)}
            passport={passport}
            turned={accepted}
            // Sur mobile, le nom de la pièce et le bouton tiennent sur le premier écran.
            mobileHeight={Math.max(280, Math.round(height * 0.4))}
        >
            <Wordmark />
            {!offer || !piece ? (
                <>
                    <Title size={size}>{tr.claim.title}</Title>
                    {refusal ? <><Notice tone="info" message={refusal} /><HelpLink /></> : <Text style={[t.body, { color: color.slate }]}>{tr.state.loading.body}</Text>}
                </>
            ) : accepted ? (
                // Le texte arrive pendant que la vitrine se retourne : la réponse n'attend pas la fin du tracé.
                <Settle key="accepted" delay={motion.turn / 3} style={{ gap: space.md }}>
                    <Title size={size} live>{offer.handover ? tr.activation.title : back ? tr.claim.backTitle : tr.claim.done}</Title>
                    <Text style={t.body}>{offer.handover ? tr.activation.body(piece.name, offer.by ?? offer.house) : back ? tr.claim.backDone : tr.claim.doneBody}</Text>
                    {code ? <CodeShown code={code} onKept={() => router.replace('/dashboard')} /> : collection('primary')}
                </Settle>
            ) : step === 'declined' ? (
                <Settle key="declined" style={{ gap: space.md }}>
                    <Title size={size} live>{tr.claim.declined}</Title>
                    <Text style={t.body}>{tr.claim.declinedBody}</Text>
                    {signedIn ? collection('secondary') : null}
                </Settle>
            ) : (
                <>
                    <Title size={size}>{offer.handover ? tr.claim.handoverTitle : tr.claim.title}</Title>
                    <View style={{ gap: space.xs }}>
                        <Title level={2} size={typeScale.section}>{piece.name}</Title>
                        <Identity brand={piece.brand} reference={piece.reference} />
                    </View>
                    <Text style={t.body}>{offer.handover ? tr.claim.handoverBody(offer.house, offer.by) : back ? tr.claim.backBody : tr.claim.body}</Text>
                    {signedIn === false && offer.reserved ? (
                        <View style={{ gap: space.md }}>
                            <Text style={[t.body, { color: color.slate }]}>{tr.claim.signIn}</Text>
                            <Button label={tr.claim.login} onPress={signIn} />
                        </View>
                    ) : (
                        <View style={{ gap: space.md }}>
                            {offer.handover ? null : <Text style={[t.body, { color: color.slate }]}>{tr.claim.compare}</Text>}
                            {signedIn === false ? (
                                <>
                                    <Title level={2} size={typeScale.section}>{tr.claim.joinTitle}</Title>
                                    <TextField label={tr.login.email} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="username" />
                                    <TextField label={tr.invite.password} hint={tr.invite.passwordHint} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
                                </>
                            ) : null}
                            {back ? null : <Check label={tr.contact.allow(offer.house)} hint={tr.contact.hint} checked={contact} onChange={setContact} />}
                            {error ? <Notice message={error} /> : null}
                            {signedIn === false ? (
                                <>
                                    <Button label={tr.claim.join} loading={busy === 'join'} disabled={!email.trim() || password.length < 8} onPress={() => answer('join')} />
                                    <TextLink label={tr.claim.haveAccount} onPress={signIn} style={{ alignSelf: 'flex-start' }} />
                                </>
                            ) : (
                                <>
                                    <Button label={tr.claim.accept} loading={busy === 'accept'} disabled={signedIn === null || busy === 'decline'} onPress={() => answer('accept')} />
                                    <Button label={tr.claim.decline} variant="secondary" loading={busy === 'decline'} disabled={signedIn === null || busy === 'accept'} onPress={() => answer('decline')} />
                                </>
                            )}
                            <Text style={t.small}>{tr.claim.until(clock(offer.expiresAt))}</Text>
                            {offer.reserved ? <Text style={t.small}>{tr.claim.reserved}</Text> : null}
                        </View>
                    )}
                    {offer.issuedBy ? <FaceLine face={offer.issuedBy} house={offer.house} /> : null}
                </>
            )}
        </Showcase>
    );
}
