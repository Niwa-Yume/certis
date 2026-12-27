import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import api, { stateOf } from '../lib/api';
import { tr } from '../lib/i18n';
import { longDate } from '../lib/format';
import type { Piece } from '../lib/registry';
import { tileOf, worldOf } from '../lib/worlds';
import type { ReversState } from '../components/Revers';
import Showcase from '../components/Showcase';
import Verdict from '../components/Verdict';
import { Identity, State, Title, Wordmark, t, paper } from '../components/ui';
import { color, space, typeScale } from '../theme/tokens';

type Card = { state: 'pending' | 'verified' | 'unconfirmed' | 'stolen'; house: string; stolenAt?: string; piece: Piece };

const REVERS: Record<Card['state'], ReversState> = { pending: 'waiting', verified: 'verified', unconfirmed: 'broken', stolen: 'stolen' };

/**
 * La carte remise avec la pièce. Son QR est permanent et public : il ne dit que l'état du
 * passeport (principe « discret par défaut »). L'histoire, le propriétaire la partage s'il le veut.
 */
export default function CardScreen() {
    const { c } = useLocalSearchParams<{ c: string }>();
    const [card, setCard] = useState<Card | null>(null);
    const [failure, setFailure] = useState<unknown>(null);

    useEffect(() => {
        api.get(`/cards/${encodeURIComponent(c ?? '')}`).then((res) => setCard(res.data), setFailure);
    }, [c]);

    if (!card) {
        return (
            <View style={styles.center}>
                {failure ? <State kind={stateOf(failure)} /> : <State kind="loading" />}
            </View>
        );
    }

    const { piece, state, house } = card;
    const verdict = {
        verified: { tone: 'verified', title: tr.card.verified, body: tr.card.issuedBy(house) },
        pending: { tone: 'neutral', title: tr.card.pending, body: tr.card.pendingBody },
        stolen: { tone: 'alarm', title: tr.card.stolen(card.stolenAt ? longDate(card.stolenAt) : ''), body: tr.card.stolenBody },
        unconfirmed: { tone: 'alarm', title: tr.card.unconfirmed, body: tr.card.unconfirmedBody },
    } as const;

    return (
        <Showcase
            imageUrl={piece.imageUrl}
            cutout={piece.imageCutout}
            label={`${piece.brand} ${piece.name}`}
            world={worldOf(piece.specs)}
            tile={tileOf(piece.specs)}
            passport={{ seal: piece.seal, house, reference: piece.reference, name: piece.name, state: REVERS[state], draw: state === 'verified', label: state === 'unconfirmed' ? tr.verify.ringBroken : undefined }}
            // Signature rompue : la figure brisée d'abord, la photo ne prouve plus rien.
            turned={state === 'unconfirmed'}
            band={state === 'stolen' ? tr.verify.stolenTitle : undefined}
        >
            <Wordmark />
            <Verdict tone={verdict[state].tone} title={verdict[state].title} lines={[verdict[state].body]} />
            <View style={{ gap: space.xs }}>
                <Title level={2} size={typeScale.section}>{piece.name}</Title>
                <Identity brand={piece.brand} reference={piece.reference} />
            </View>
            {state === 'verified' ? <Text style={[t.body, { color: color.slate }]}>{tr.card.more}</Text> : null}
        </Showcase>
    );
}

const styles = StyleSheet.create({
    center: { flex: 1, justifyContent: 'center', ...paper },
});
