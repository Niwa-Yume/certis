import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import api, { explain } from '../lib/api';
import { color, palette, space } from '../theme/tokens';
import { tr } from '../lib/i18n';
import { Button, CopyButton, Icon, IconButton, Notice, Stamp, TextField, t, useLayout, web } from './ui';

type Kind = 'verify' | 'transfer';
type Offer = { nonce: string; expiresAt: number; ttl: number };

const ROUTE = { verify: '/verify', transfer: '/claim' } as const;

/**
 * QR à usage unique, lié à cette montre : 60 s pour une vérification, 5 min pour une cession.
 * Une cession peut être réservée à un destinataire précis (recommandé).
 */
export default function NonceSheet({ kind, assetId, onClose }: { kind: Kind | null; assetId: string; onClose: () => void }) {
    const { compact } = useLayout();
    const [offer, setOffer] = useState<Offer | null>(null);
    const [left, setLeft] = useState(0);
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [answer, setAnswer] = useState<'pending' | 'accepted' | 'declined'>('pending');
    const router = useRouter();

    const issue = useCallback(async (k: Kind, recipientEmail?: string) => {
        setLoading(true);
        setError(null);
        try {
            const res = k === 'verify'
                ? await api.post(`/assets/${assetId}/verifications`)
                : await api.post(`/assets/${assetId}/transfer-offers`, recipientEmail ? { recipientEmail } : {});
            const expiresAt = new Date(res.data.expiresAt).getTime();
            setOffer({ nonce: res.data.nonce, expiresAt, ttl: Math.max(1, Math.round((expiresAt - Date.now()) / 1000)) });
        } catch (e) {
            setError(explain(e, tr.sheet.failed));
        } finally {
            setLoading(false);
        }
    }, [assetId]);

    // Ouverture : la vérification part tout de suite, la cession attend un éventuel destinataire.
    useEffect(() => {
        setOffer(null);
        setError(null);
        setEmail('');
        if (kind === 'verify') issue('verify');
    }, [kind, issue]);

    useEffect(() => {
        if (!offer) return;
        const tick = () => setLeft(Math.max(0, Math.round((offer.expiresAt - Date.now()) / 1000)));
        tick();
        const timer = setInterval(tick, 1000);
        return () => clearInterval(timer);
    }, [offer]);

    // Cession : le vendeur voit la réponse arriver, sans recharger. Une erreur réseau garde l'état « en attente ».
    useEffect(() => {
        setAnswer('pending');
        if (kind !== 'transfer' || !offer) return;
        const poll = () => api.post(`/assets/${assetId}/transfer-offers/status`, { nonce: offer.nonce })
            .then((res) => {
                if (res.data.state !== 'pending') clearInterval(timer);
                if (res.data.state === 'accepted' || res.data.state === 'declined') setAnswer(res.data.state);
            }, () => undefined);
        const timer = setInterval(poll, 2000);
        return () => clearInterval(timer);
    }, [kind, offer, assetId]);

    if (!kind) return null;
    const copy = tr.sheet[kind];
    const answered = answer !== 'pending';
    const expired = offer !== null && left === 0 && !answered;
    const qr = offer && !expired && !answered ?Linking.createURL(ROUTE[kind], { queryParams: { id: assetId, nonce: offer.nonce } }) : null;
    const minutes = left >= 60 ? `${Math.floor(left / 60)} min ${String(left % 60).padStart(2, '0')}` : `${left} s`;

    return (
        <Modal transparent visible animationType="fade" onRequestClose={onClose}>
            <View style={[styles.backdrop, { justifyContent: compact ? 'flex-end' : 'center' }]}>
                <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={tr.sheet.close} accessibilityRole="button" />
                <ScrollView
                    style={[styles.sheet, compact ? styles.sheetCompact : styles.sheetWide]}
                    contentContainerStyle={{ padding: space.lg, gap: space.md }}
                    accessibilityViewIsModal
                >
                    <View style={styles.head}>
                        <View style={{ flex: 1, gap: 6 }}>
                            <Text style={t.caps}>{copy.kicker}</Text>
                            <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={[t.serif, { fontSize: 32, lineHeight: 34 }]}>{copy.title}</Text>
                        </View>
                        <IconButton icon="close" label={tr.sheet.close} onPress={onClose} />
                    </View>
                    <Text style={t.body}>{copy.text}</Text>

                    {kind === 'transfer' && !offer ? (
                        <>
                            <TextField
                                label={tr.sheet.recipient}
                                hint={tr.sheet.recipientHint}
                                value={email}
                                onChangeText={setEmail}
                                autoCapitalize="none"
                                autoComplete="email"
                                keyboardType="email-address"
                            />
                            {error ? <Notice message={error} /> : null}
                            <Button label={tr.sheet.generate} arrow loading={loading} onPress={() => issue('transfer', email.trim() || undefined)} />
                        </>
                    ) : null}

                    {qr ? (
                        <View style={{ alignItems: 'center', gap: space.md }}>
                            <View style={styles.qr} accessible accessibilityRole="image" accessibilityLabel={tr.sheet.qr[kind]}>
                                <QRCode value={qr} size={220} color={palette.light.ink} backgroundColor={palette.light.card} />
                            </View>
                            <View style={styles.progressTrack}>
                                {/* Le compte à rebours glisse d'une seconde à l'autre au lieu de sauter (linéaire, c'est une durée). */}
                                <View style={[styles.progress, { width: `${(left / offer!.ttl) * 100}%` }, web({ transitionProperty: 'width', transitionDuration: '1000ms', transitionTimingFunction: 'linear' })]} />
                            </View>
                            <Text style={[t.mono, { color: color.ink }]} accessibilityLiveRegion="polite">
                                {tr.sheet.left(minutes)}
                            </Text>
                            {/* Le lien, lisible et copiable : sur ordinateur, on ne scanne pas son propre écran. */}
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, alignSelf: 'stretch' }}>
                                <Text selectable nativeID="qr-link" numberOfLines={1} style={[t.mono, { flex: 1 }]}>{qr}</Text>
                                <CopyButton value={qr} what={tr.sheet.link} />
                            </View>
                            {email.trim() && kind === 'transfer' ? <Text style={t.small}>{tr.sheet.reserved(email.trim())}</Text> : null}
                            {kind === 'transfer' ? <Text style={[t.small, { color: color.slate }]} accessibilityLiveRegion="polite">{tr.sheet.waiting}</Text> : null}
                        </View>
                    ) : null}

                    {answer === 'accepted' ? (
                        <View style={{ gap: space.md }} accessibilityLiveRegion="polite">
                            <Stamp><Icon name="check" size={32} tone={color.verified} weight={2.5} /></Stamp>
                            <Text accessibilityRole="header" style={[t.serif, { fontSize: 26, lineHeight: 30 }]}>{tr.sheet.accepted}</Text>
                            <Text style={t.body}>{tr.sheet.acceptedBody}</Text>
                            <Button label={tr.sheet.collection} arrow onPress={() => { onClose(); router.replace('/dashboard'); }} />
                        </View>
                    ) : null}

                    {answer === 'declined' ? (
                        <View style={{ gap: space.md }}>
                            <Notice message={tr.sheet.declined} />
                            <Button label={tr.sheet.again} arrow loading={loading} onPress={() => issue('transfer', email.trim() || undefined)} />
                        </View>
                    ) : null}

                    {kind === 'verify' && loading ? <Text style={t.small}>{tr.sheet.generating}</Text> : null}

                    {expired ? (
                        <View style={{ gap: space.md }}>
                            <Text style={t.body}>{tr.sheet.expired}</Text>
                            <Button label={tr.sheet.again} arrow loading={loading} onPress={() => issue(kind, email.trim() || undefined)} />
                        </View>
                    ) : null}

                    {error && kind === 'verify' ? (
                        <View style={{ gap: space.md }}>
                            <Notice message={error} />
                            <Button label={tr.retry} variant="secondary" onPress={() => issue('verify')} />
                        </View>
                    ) : null}
                </ScrollView>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: { flex: 1, alignItems: 'center', backgroundColor: 'rgba(11,20,48,0.62)' },
    sheet: { backgroundColor: color.paper, flexGrow: 0 },
    sheetCompact: { width: '100%', maxHeight: '92%', borderTopLeftRadius: 22, borderTopRightRadius: 22 },
    sheetWide: { width: 460, maxHeight: '90%' },
    head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
    qr: { padding: 16, backgroundColor: color.card, borderWidth: 1, borderColor: color.hairline },
    progressTrack: { width: 252, height: 2, backgroundColor: color.hairline },
    progress: { height: 2, backgroundColor: color.deep },
});
