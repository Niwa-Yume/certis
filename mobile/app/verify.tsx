import { useCallback, useEffect, useState } from 'react';
import { Text } from 'react-native';
import axios from 'axios';
import { useLocalSearchParams } from 'expo-router';
import api from '../lib/api';
import { tr } from '../lib/i18n';
import Passport, { type Verification } from '../components/Passport';
import { BROKEN } from '../components/Revers';
import HelpLink from '../components/HelpLink';
import Showcase from '../components/Showcase';
import Verdict from '../components/Verdict';
import { Button, Title, Wordmark, t, useLayout } from '../components/ui';
import { PLAIN } from '../lib/worlds';
import { color } from '../theme/tokens';

// Issues distinctes : une erreur technique ne doit jamais se lire « non confirmé » (AUDIT N2),
// et un passeport en règle d'une pièce volée ne doit jamais se lire « vous pouvez acheter ».
type Outcome =
    | { state: 'loading' }
    | { state: 'verified'; result: Verification }
    | { state: 'not-confirmed' }
    | { state: 'unverifiable'; reason: string; retry: boolean };

function unverifiable(error: unknown): Outcome {
    if (axios.isAxiosError(error)) {
        if (!error.response) return { state: 'unverifiable', reason: tr.unreachable, retry: true };
        const { status } = error.response;
        if (status === 410) return { state: 'unverifiable', reason: tr.verify.expired, retry: false };
        if (status === 400 || status === 403 || status === 404) return { state: 'unverifiable', reason: tr.verify.wrongQr, retry: false };
        if (status === 429) return { state: 'unverifiable', reason: tr.verify.tooMany, retry: true };
    }
    return { state: 'unverifiable', reason: tr.verify.unexpected, retry: true };
}

/** Écran 7 : ce que voit l'acheteur qui scanne le QR du propriétaire. Aucun compte n'est nécessaire. */
export default function VerifyScreen() {
    const { id, nonce } = useLocalSearchParams<{ id: string; nonce: string }>();
    const { wide } = useLayout();
    const [outcome, setOutcome] = useState<Outcome>({ state: 'loading' });

    const run = useCallback(() => {
        if (!id || !nonce) return setOutcome({ state: 'unverifiable', reason: tr.verify.incomplete, retry: false });
        setOutcome({ state: 'loading' });
        api.post(`/assets/${encodeURIComponent(id)}/authenticate`, { nonce })
            .then((res) => setOutcome(res.data.valid ? { state: 'verified', result: res.data } : { state: 'not-confirmed' }))
            .catch((error) => setOutcome(unverifiable(error)));
    }, [id, nonce]);

    useEffect(() => { run(); }, [run]);

    if (outcome.state === 'verified') return <Passport result={outcome.result} nonce={nonce} />;

    // Le même cadre dans tous les cas : la figure attend, se brise ou reste éteinte, et le texte dit quoi faire.
    const { state } = outcome;
    const broken = state === 'not-confirmed';
    return (
        <Showcase
            key={state}
            imageUrl={null}
            label="Certis"
            world={PLAIN}
            passport={{
                state: state === 'loading' ? 'checking' : broken ? 'broken' : 'waiting',
                seal: broken ? BROKEN : undefined,
                label: state === 'loading' ? tr.verify.checkingLabel : broken ? tr.verify.ringBroken : undefined,
            }}
        >
            <Wordmark />
            {broken ? (
                <Verdict tone="alarm" title={tr.verify.notConfirmed} lines={[tr.verify.notConfirmedBody]} />
            ) : (
                <>
                    <Title size={wide ? 38 : 30} live>{state === 'loading' ? tr.verify.checking : tr.verify.unverifiable}</Title>
                    <Text style={[t.body, { color: color.slate }]}>{state === 'loading' ? tr.verify.checkingBody : outcome.reason}</Text>
                </>
            )}
            {state === 'unverifiable' && outcome.retry ? <Button label={tr.retry} onPress={run} style={{ alignSelf: 'flex-start' }} /> : null}
            {state === 'loading' ? null : <HelpLink />}
        </Showcase>
    );
}
