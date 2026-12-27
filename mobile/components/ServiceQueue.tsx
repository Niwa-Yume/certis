import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import api, { explain } from '../lib/api';
import { glue, tr } from '../lib/i18n';
import { longDate } from '../lib/format';
import { color, space, typeScale } from '../theme/tokens';
import { Button, Choices, Notice, TextField, Title, t } from './ui';

// Zéro : la maison n'annonce pas de date, et le client n'en lit aucune.
const WEEKS = [0, 4, 8, 12];

type Request = {
    id: string; status: 'REQUESTED' | 'IN_WORKSHOP'; requestedAt: string; receivedAt: string | null; dueBack: string | null; owner: string;
    piece: { id: string; name: string; reference: string };
};

/** Côté maison : la file des révisions, un outil métier. Recevoir en atelier, puis rendre avec une note. */
export default function ServiceQueue() {
    const [requests, setRequests] = useState<Request[] | null>(null);
    const [notes, setNotes] = useState<Record<string, string>>({});
    const [weeks, setWeeks] = useState<Record<string, number>>({});
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(() => {
        api.get('/service-requests').then((res) => setRequests(res.data), () => setRequests([]));
    }, []);
    useEffect(load, [load]);

    const act = async (r: Request) => {
        setBusy(r.id);
        setError(null);
        try {
            if (r.status === 'REQUESTED') await api.post(`/service-requests/${r.id}/receive`, weeks[r.id] ? { dueBack: new Date(Date.now() + weeks[r.id] * 7 * 86_400_000).toISOString() } : {});
            else await api.post(`/service-requests/${r.id}/return`, { note: notes[r.id] ?? '' });
            load();
        } catch (e) {
            setError(explain(e, tr.service.failed));
        } finally {
            setBusy(null);
        }
    };

    if (!requests) return null;
    return (
        <View style={styles.section}>
            <Title level={2} size={typeScale.section}>{tr.service.queue}</Title>
            {requests.length === 0 ? <Text style={[t.body, { color: color.slate }]}>{tr.service.empty}</Text> : null}
            {error ? <Notice message={error} /> : null}
            {requests.map((r) => (
                <View key={r.id} style={styles.row}>
                    <View style={{ flex: 1, minWidth: 220, gap: space.xs }}>
                        <Text style={[t.body, t.strong]}>{glue(r.piece.name)}</Text>
                        <Text style={[t.small, t.figures]}>{r.piece.reference}</Text>
                        <Text style={t.small}>{tr.service.client(r.owner)}</Text>
                        <Text style={t.small}>
                            {r.status === 'REQUESTED' ? tr.service.requestedBody(longDate(r.requestedAt)) : tr.service.workshopBody(longDate(r.receivedAt!), r.dueBack ? longDate(r.dueBack) : null)}
                        </Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 220, gap: space.sm }}>
                        {r.status === 'IN_WORKSHOP' ? (
                            <TextField
                                label={tr.service.note}
                                hint={tr.service.noteHint}
                                value={notes[r.id] ?? ''}
                                onChangeText={(v) => setNotes((n) => ({ ...n, [r.id]: v }))}
                            />
                        ) : (
                            <View style={{ gap: space.sm }}>
                                <Text style={[t.small, t.medium, { color: color.ink }]}>{tr.service.dueBack}</Text>
                                <Choices label={tr.service.dueBack} options={WEEKS} value={weeks[r.id] ?? 0} onChange={(v) => setWeeks((w) => ({ ...w, [r.id]: v }))} name={tr.service.weeks} />
                            </View>
                        )}
                        <Button
                            label={r.status === 'REQUESTED' ? tr.service.receive : tr.service.giveBack}
                            variant={r.status === 'REQUESTED' ? 'secondary' : 'primary'}
                            loading={busy === r.id}
                            disabled={r.status === 'IN_WORKSHOP' && !(notes[r.id] ?? '').trim()}
                            onPress={() => act(r)}
                        />
                    </View>
                </View>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    section: { gap: space.md, padding: space.lg, marginBottom: space.xl, backgroundColor: color.card, borderRadius: 2 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, paddingVertical: space.md, borderTopWidth: 1, borderColor: color.hairline },
});
