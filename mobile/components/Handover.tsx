import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import api, { explain } from '../lib/api';
import { tr } from '../lib/i18n';
import { type Offer, useOffer } from '../lib/offer';
import { color, space, typeScale } from '../theme/tokens';
import LinkCode from './LinkCode';
import { Section } from './Section';
import { Button, Notice, Settle, TextField, Title, t } from './ui';

/**
 * Écran 2, côté maison ou détaillant : un outil métier, sobre. Inviter le client (QR ou lien), lui
 * remettre la pièce (QR de cession, réservé à son compte s'il en a un), et la carte à imprimer.
 * Celui qui remet voit la réponse du client arriver, puis revient à son stock.
 */
export default function Handover({ assetId, cardId: initialCard, back, onDone }: { assetId: string; cardId: string | null; back: { label: string; onPress: () => void }; onDone: () => void }) {
    const [email, setEmail] = useState('');
    const [invite, setInvite] = useState<string | null>(null);
    const [offer, setOffer] = useState<Offer | null>(null);
    const [cardId, setCardId] = useState(initialCard);
    const [busy, setBusy] = useState<'invite' | 'handover' | null>(null);
    const [error, setError] = useState<string | null>(null);
    const { left, time, answer } = useOffer(assetId, offer);
    useEffect(() => { if (answer === 'accepted') onDone(); }, [answer, onDone]);

    const run = async (kind: 'invite' | 'handover') => {
        setBusy(kind);
        setError(null);
        try {
            if (kind === 'invite') {
                const { data } = await api.post(`/assets/${assetId}/invitations`, { email: email.trim() });
                setInvite(Linking.createURL('/invite', { queryParams: { token: data.token } }));
                setCardId(data.cardId);
                setOffer(null);
            } else {
                const { data } = await api.post(`/assets/${assetId}/transfer-offers`, email.trim() ? { recipientEmail: email.trim() } : {});
                setInvite(null);
                setOffer({ nonce: data.nonce, expiresAt: new Date(data.expiresAt).getTime() });
            }
        } catch (e) {
            setError(explain(e, tr.handover.failed));
        } finally {
            setBusy(null);
        }
    };

    const card = cardId ? Linking.createURL('/card', { queryParams: { c: cardId } }) : null;
    const printed = card ? (
        <View nativeID="piece-card" style={{ gap: space.md }}>
            <Text style={[t.body, t.strong]}>{tr.handover.card}</Text>
            <LinkCode value={card} hint={tr.handover.cardHint} label={tr.handover.card} />
            {Platform.OS === 'web' ? <Button label={tr.handover.print} variant="secondary" onPress={() => window.print()} /> : null}
        </View>
    ) : null;

    if (answer === 'accepted') {
        return (
            <Section title={tr.handover.section}>
                <Settle style={{ gap: space.md }}>
                    <Title level={3} size={typeScale.section} tone={color.verified} live>{tr.handover.done}</Title>
                    <Text style={t.body}>{tr.handover.doneBody}</Text>
                    <Button label={back.label} onPress={back.onPress} style={{ alignSelf: 'flex-start' }} />
                </Settle>
                {/* La carte part avec la pièce : elle s'imprime encore après la remise. */}
                {printed}
            </Section>
        );
    }
    return (
        <Section title={tr.handover.section}>
            <TextField
                label={tr.handover.clientEmail}
                hint={tr.handover.clientEmailHint}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="off"
            />
            {error ? <Notice message={error} /> : null}
            <View style={styles.buttons}>
                <Button label={tr.handover.invite} variant="secondary" loading={busy === 'invite'} disabled={!email.trim()} onPress={() => run('invite')} />
                <Button label={tr.handover.handover} loading={busy === 'handover'} onPress={() => run('handover')} />
            </View>
            {invite ? <LinkCode value={invite} hint={tr.handover.inviteHint} copy={tr.handover.link} label={tr.handover.invite} /> : null}
            {answer === 'declined' ? (
                <Notice message={tr.handover.declined} />
            ) : offer && left > 0 ? (
                <>
                    <LinkCode
                        value={Linking.createURL('/claim', { queryParams: { id: assetId, nonce: offer.nonce } })}
                        hint={tr.handover.handoverHint}
                        label={tr.handover.handover}
                    />
                    <Text style={[t.body, t.medium, t.figures]}>{tr.sheet.left(time)}</Text>
                </>
            ) : offer ? (
                <Notice tone="info" message={tr.sheet.expired} />
            ) : null}
            {/* Un seul QR à tendre : pendant la remise, la carte s'efface pour que le client ne scanne pas l'autre. */}
            {offer && left > 0 && answer === 'pending' ? null : printed}
        </Section>
    );
}

const styles = StyleSheet.create({
    buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
