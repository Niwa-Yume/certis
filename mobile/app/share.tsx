import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import axios from 'axios';
import { useLocalSearchParams } from 'expo-router';
import api, { explain, stateOf } from '../lib/api';
import { tr } from '../lib/i18n';
import Passport, { type Verification } from '../components/Passport';
import { BROKEN } from '../components/Revers';
import Showcase from '../components/Showcase';
import Verdict from '../components/Verdict';
import { Title, Wordmark, t, useLayout } from '../components/ui';
import { PLAIN } from '../lib/worlds';
import { color } from '../theme/tokens';

/** Ce que voit celui qui a reçu un lien du propriétaire : ce qu'il a choisi de montrer, pas plus. */
export default function ShareScreen() {
    const { t: token } = useLocalSearchParams<{ t: string }>();
    const { wide } = useLayout();
    const [result, setResult] = useState<Verification | { valid: false } | null>(null);
    const [failure, setFailure] = useState<unknown>(null);

    useEffect(() => {
        api.get(`/shares/${encodeURIComponent(token ?? '')}`).then((res) => setResult(res.data), setFailure);
    }, [token]);

    if (result?.valid) return <Passport result={result} />;

    const gone = axios.isAxiosError(failure) && failure.response?.status === 410;
    const offline = stateOf(failure) === 'offline';
    const copy = !failure ? tr.state.loading : gone ? { title: tr.share.gone, body: tr.share.goneBody } : offline ? tr.state.offline : { title: tr.state.notFound.title, body: explain(failure, tr.state.notFound.body) };
    return (
        <Showcase
            key={String(Boolean(result))}
            imageUrl={null}
            label="Certis"
            world={PLAIN}
            passport={result ? { state: 'broken', seal: BROKEN, label: tr.verify.ringBroken } : { state: failure ? 'waiting' : 'checking' }}
        >
            <Wordmark />
            {result ? (
                <Verdict tone="alarm" title={tr.verify.notConfirmed} lines={[tr.verify.notConfirmedBody]} />
            ) : (
                <>
                    <Title size={wide ? 38 : 30} live>{copy.title}</Title>
                    <Text style={[t.body, { color: color.slate }]}>{copy.body}</Text>
                </>
            )}
        </Showcase>
    );
}
