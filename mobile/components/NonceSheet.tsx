import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import api, { explain } from '../lib/api';
import { color, palette, space, typeScale } from '../theme/tokens';
import { tr } from '../lib/i18n';
import { matterAvailable } from '../lib/matiere';
import Matiere from './Matiere';
import Minuterie, { LENGTHS, ticksOf } from './Minuterie';
import { Beat, Button, CopyButton, IconButton, Notice, Settle, TextField, Title, paper, t, useLayout, web } from './ui';

// Clair de jour comme de nuit : c'est la plage que lit le téléphone d'en face.
const STEEL = '#C3C8C6';

type Kind = 'verify' | 'transfer';
type Offer = { nonce: string; expiresAt: number; ttl: number };

const ROUTE = { verify: '/verify', transfer: '/claim' } as const;

/**
 * QR à usage unique, lié à cette montre : 60 s pour une vérification, 5 min pour une cession.
 * Une cession peut être réservée à un destinataire précis (recommandé).
 * Le temps qui reste se lit sur la minuterie du passeport : ses soixante traits s'éteignent un à un. C'est la
 * figure que l'acheteur verra sur son propre écran.
 */
export default function NonceSheet({ kind, assetId, seal, onClose }: { kind: Kind | null; assetId: string; seal?: string; onClose: () => void }) {
    const { compact, width } = useLayout();
    const [offer, setOffer] = useState<Offer | null>(null);
    const [left, setLeft] = useState(0);
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [answer, setAnswer] = useState<'pending' | 'accepted' | 'declined'>('pending');
    const [plate, setPlate] = useState(0);
    const ticks = useMemo(() => ticksOf(seal).map((l) => LENGTHS[l]), [seal]);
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
    const qr = offer && !expired && !answered ? Linking.createURL(ROUTE[kind], { queryParams: { id: assetId, nonce: offer.nonce } }) : null;
    const minutes = left >= 60 ? `${Math.floor(left / 60)} min ${String(left % 60).padStart(2, '0')}` : `${left} s`;

    // La figure entoure le QR sans le toucher : le carré tient dans le cercle intérieur des traits.
    const ring = Math.min(328, width - 2 * space.lg);
    const code = Math.floor(ring * 0.53);
    const marks = offer ? Math.ceil((left / offer.ttl) * 60) : 60;

    return (
        <Modal aria-label={copy.title} transparent visible animationType="fade" onRequestClose={onClose}>
            <View style={[styles.backdrop, { justifyContent: compact ? 'flex-end' : 'center' }]}>
                <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={tr.sheet.close} accessibilityRole="button" />
                <ScrollView
                    style={[styles.sheet, compact ? styles.sheetCompact : styles.sheetWide]}
                    contentContainerStyle={{ padding: space.lg, gap: space.md }}
                    accessibilityViewIsModal
                >
                    <View style={styles.head}>
                        <Title level={2} size={typeScale.title} style={{ flex: 1, paddingTop: 7 }}>{copy.title}</Title>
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
                            <Button label={tr.sheet.generate} loading={loading} onPress={() => issue('transfer', email.trim() || undefined)} />
                        </>
                    ) : null}

                    {qr ? (
                        <View style={[styles.code, { height: ring + 104 }]} onLayout={(e) => setPlate(Math.round(e.nativeEvent.layout.width))}>
                            {/* Un mur d'acier clair, la minuterie en relief : à chaque soixantième du temps, un index rentre dans le mur. */}
                            {plate && matterAvailable() ? (
                                <Matiere form="wall" tint={STEEL} width={plate} height={ring + 104} cx={plate / 2} cy={space.lg + ring / 2} radius={ring / 2} ticks={ticks} drawn={marks} duration={240} pane={0} glow={palette.light.ink} glowing={0.92} grain={0.018} />
                            ) : null}
                            <View style={{ width: ring, height: ring, alignItems: 'center', justifyContent: 'center' }}>
                                {matterAvailable() ? null : <View style={StyleSheet.absoluteFill}><Minuterie seal={seal} size={ring} tone={palette.light.ink} faint={palette.light.hairline} left={marks} /></View>}
                                {/* Encre sur clair, de nuit aussi : tous les lecteurs ne lisent pas un QR inversé. */}
                                <View accessible accessibilityRole="image" accessibilityLabel={tr.sheet.qr[kind]} style={styles.plate}>
                                    <QRCode value={qr} size={code} color={palette.light.ink} backgroundColor="transparent" />
                                </View>
                            </View>
                            <Text style={[t.body, t.medium, t.figures, { color: palette.light.ink }]}>{tr.sheet.left(minutes)}</Text>
                        </View>
                    ) : null}
                    {qr ? (
                        <View style={{ gap: space.sm }}>
                            {/* Le lien, lisible et copiable : sur ordinateur, on ne scanne pas son propre écran. */}
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, alignSelf: 'stretch' }}>
                                <Text selectable nativeID="qr-link" numberOfLines={1} style={[t.code, { flex: 1 }]}>{qr}</Text>
                                <CopyButton value={qr} what={tr.sheet.link} />
                            </View>
                            {email.trim() && kind === 'transfer' ? <Text style={t.small}>{tr.sheet.reserved(email.trim())}</Text> : null}
                            {kind === 'transfer' ? <Text style={t.small} accessibilityLiveRegion="polite">{tr.sheet.waiting}</Text> : null}
                        </View>
                    ) : null}

                    {answer === 'accepted' ? (
                        <Settle style={{ gap: space.md }}>
                            <Title level={2} size={typeScale.section} tone={color.verified} live>{tr.sheet.accepted}</Title>
                            <Text style={t.body}>{tr.sheet.acceptedBody}</Text>
                            <Button label={tr.sheet.collection} onPress={() => { onClose(); router.replace('/dashboard'); }} />
                        </Settle>
                    ) : null}

                    {answer === 'declined' ? (
                        <View style={{ gap: space.md }}>
                            <Notice message={tr.sheet.declined} />
                            <Button label={tr.sheet.again} loading={loading} onPress={() => issue('transfer', email.trim() || undefined)} />
                        </View>
                    ) : null}

                    {kind === 'verify' && loading ? (
                        <View style={styles.generating}>
                            <Beat size={28} />
                            <Text style={t.small}>{tr.sheet.generating}</Text>
                        </View>
                    ) : null}

                    {expired ? (
                        <View style={{ gap: space.md }}>
                            <Text style={t.body}>{tr.sheet.expired}</Text>
                            <Button label={tr.sheet.again} loading={loading} onPress={() => issue(kind, email.trim() || undefined)} />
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
    backdrop: { flex: 1, alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.66)' },
    sheet: { ...paper, flexGrow: 0, ...web({ boxShadow: '0 30px 80px rgba(0,0,0,.5)' }) },
    sheetCompact: { width: '100%', maxHeight: '94%' },
    sheetWide: { width: 460, maxHeight: '92%' },
    head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, marginRight: -12, marginTop: -8 },
    // De bord à bord et toujours claire : c'est cette plage que lit le téléphone d'en face.
    code: { alignItems: 'center', gap: space.md, marginHorizontal: -space.lg, paddingTop: space.lg, backgroundColor: palette.light.card },
    plate: { padding: 12, backgroundColor: palette.light.card, ...web({ boxShadow: '0 1px 0 rgba(255,255,255,.7) inset, 0 6px 16px rgba(18,21,22,.28)' }) },
    generating: { minHeight: 200, alignItems: 'center', justifyContent: 'center', gap: space.md },
});
